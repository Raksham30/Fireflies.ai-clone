"""Scoped access resolution and deterministic SQL handling for factual questions."""

from dataclasses import dataclass
from datetime import timedelta
import re
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload
from ...library import visible_meetings
from ...models import (
    Channel,
    Meeting,
    MeetingChannel,
    Summary,
    Task,
    utcnow,
)
from ...schemas.chat import ChatContext
from ..ai.groq_client import GroqClient, GroqClientError


@dataclass(frozen=True)
class StructuredFacts:
    facts_text: str
    meeting_ids: list[int]


@dataclass(frozen=True)
class ResolvedQuery:
    original_question: str
    standalone_question: str
    referenced_person: str | None = None
    referenced_task: str | None = None
    is_follow_up: bool = False
    requires_clarification: bool = False
    refers_to_current_user: bool = False


_PRONOUN_RE = re.compile(
    r"\b(he|she|his|her|him|they|their|them|it|its|that|this|those|these)\b",
    re.IGNORECASE,
)
_FOLLOW_UP_PHRASE_RE = re.compile(
    r"(the previous one|the other person|what about|when is it due|what is the deadline|"
    r"who is responsible|tell me more|why did we choose|why was it|which platform|"
    r"what else|elaborate)",
    re.IGNORECASE,
)
_FIRST_PERSON_RE = re.compile(r"\b(my|me|i|mine|myself)\b", re.IGNORECASE)

_QUERY_REWRITE_SYSTEM_PROMPT = """You are a conversational query rewriter for a meeting assistant.
Given recent conversation history and the user's latest message, rewrite the latest message into a standalone search/retrieval question.

RULES:
1. Resolve pronouns (he, she, his, her, him, they, their, it, that, this, those) and follow-up phrases ("what about...", "when is it due", "what is the deadline") using ONLY the recent conversation history.
2. NEVER assume a third-person pronoun (he/she/his/her/him/they/it) refers to the currently logged-in user.
3. If the reference is genuinely ambiguous (e.g., multiple people or tasks could match, or no antecedent exists in history), set "requires_clarification": true.
4. Keep standalone_question concise and preserve names, tasks, platforms, and dates from the context.
5. Return ONLY a valid JSON object matching this schema:
{
  "standalone_question": "Rewritten standalone question",
  "referenced_person": "Person name or null",
  "referenced_task": "Task or topic name or null",
  "is_follow_up": true,
  "requires_clarification": false
}"""


def explicitly_refers_to_current_user(question: str, user_name: str) -> bool:
    """Return True ONLY when the question explicitly refers to the logged-in user."""
    if _FIRST_PERSON_RE.search(question):
        return True
    q_lower = question.lower()
    if user_name and user_name.lower() in q_lower:
        return True
    first_name = user_name.split()[0].lower() if user_name.split() else ""
    if first_name and re.search(rf"\b{re.escape(first_name)}\b", q_lower):
        return True
    return False


def detect_follow_up(question: str) -> bool:
    """Return True when the question contains pronouns or elliptical follow-up cues."""
    return bool(_PRONOUN_RE.search(question) or _FOLLOW_UP_PHRASE_RE.search(question))


def rewrite_question_with_history(
    *,
    question: str,
    user_name: str,
    history: list[tuple[str, str]] | None,
    client: GroqClient | None = None,
) -> ResolvedQuery:
    """Rewrite a follow-up question into a standalone query before SQL/FTS5 retrieval."""
    cleaned = question.strip()
    user_scoped = explicitly_refers_to_current_user(cleaned, user_name)

    if not history:
        # Brand new conversation: check for dangling third-person pronouns without an antecedent
        has_person_pronoun = bool(
            re.search(r"\b(he|she|his|her|him|they|their|them)\b", cleaned, re.IGNORECASE)
        )
        has_named_entity = bool(re.search(r"\b[A-Z][a-z]{2,}\b", cleaned[1:]))
        if has_person_pronoun and not has_named_entity:
            return ResolvedQuery(
                original_question=cleaned,
                standalone_question=cleaned,
                is_follow_up=False,
                requires_clarification=True,
                refers_to_current_user=False,
            )
        return ResolvedQuery(
            original_question=cleaned,
            standalone_question=cleaned,
            is_follow_up=False,
            requires_clarification=False,
            refers_to_current_user=user_scoped,
        )

    if not detect_follow_up(cleaned):
        # Already self-contained — avoid an unnecessary extra LLM call
        return ResolvedQuery(
            original_question=cleaned,
            standalone_question=cleaned,
            is_follow_up=False,
            requires_clarification=False,
            refers_to_current_user=user_scoped,
        )

    recent_lines = [
        f"{role.upper()}: {content[:400]}" for role, content in history[-8:]
    ]
    rewrite_prompt = (
        f"RECENT CONVERSATION:\n"
        + "\n".join(recent_lines)
        + f"\n\nLATEST USER MESSAGE:\n{cleaned}"
    )

    if client is not None:
        try:
            raw = client.complete_json(
                system_prompt=_QUERY_REWRITE_SYSTEM_PROMPT,
                user_prompt=rewrite_prompt,
                max_completion_tokens=220,
            )
            standalone = str(raw.get("standalone_question") or "").strip() or cleaned
            ref_person_raw = raw.get("referenced_person")
            ref_person = (
                str(ref_person_raw).strip()
                if isinstance(ref_person_raw, str) and ref_person_raw.strip().lower() not in ("", "null", "none")
                else None
            )
            ref_task_raw = raw.get("referenced_task")
            ref_task = (
                str(ref_task_raw).strip()
                if isinstance(ref_task_raw, str) and ref_task_raw.strip().lower() not in ("", "null", "none")
                else None
            )
            is_follow_up = bool(raw.get("is_follow_up", True))
            requires_clarification = bool(raw.get("requires_clarification", False))
            # If the rewritten question refers to someone else, never treat it as current-user scoped
            final_user_scoped = user_scoped or (
                not ref_person and explicitly_refers_to_current_user(standalone, user_name)
            )
            return ResolvedQuery(
                original_question=cleaned,
                standalone_question=standalone,
                referenced_person=ref_person,
                referenced_task=ref_task,
                is_follow_up=is_follow_up,
                requires_clarification=requires_clarification,
                refers_to_current_user=final_user_scoped,
            )
        except GroqClientError:
            pass

    # Safe deterministic fallback: combine the latest context snippet with the follow-up question
    # without ever defaulting a third-person pronoun to the logged-in user.
    last_assistant = next(
        (content for role, content in reversed(history) if role == "assistant"),
        "",
    )
    person_match = re.search(r"\b([A-Z][a-z]+ [A-Z][a-z]+)\b", last_assistant)
    ref_person = person_match.group(1) if person_match else None
    standalone = f"{cleaned} (Context: {last_assistant[:160]})" if last_assistant else cleaned
    return ResolvedQuery(
        original_question=cleaned,
        standalone_question=standalone,
        referenced_person=ref_person,
        is_follow_up=True,
        requires_clarification=False,
        refers_to_current_user=user_scoped,
    )


def resolve_scoped_meeting_ids(
    db: Session,
    *,
    user_id: int,
    workspace_id: int,
    context: ChatContext,
) -> list[int]:
    """Resolve accessible meeting IDs strictly enforcing workspace and visibility rules."""
    if context.type == "meeting":
        if context.meeting_id is None:
            return []
        row = db.scalar(
            visible_meetings("all", user_id=user_id, workspace_id=workspace_id)
            .where(Meeting.id == context.meeting_id)
            .with_only_columns(Meeting.id)
        )
        return [row] if row is not None else []

    if context.type == "channel":
        if context.channel_id is None:
            return []
        ch = db.scalar(
            select(Channel.id).where(
                Channel.id == context.channel_id,
                Channel.workspace_id == workspace_id,
            )
        )
        if ch is None:
            return []
        return list(
            db.scalars(
                visible_meetings("all", user_id=user_id, workspace_id=workspace_id)
                .join(MeetingChannel, MeetingChannel.meeting_id == Meeting.id)
                .where(MeetingChannel.channel_id == context.channel_id)
                .with_only_columns(Meeting.id)
            )
        )

    scope_map = {
        "global": "all",
        "my": "my",
        "hosted": "hosted",
        "shared": "shared",
        "uploads": "all",
    }
    scope = scope_map.get(context.type, "all")
    query = visible_meetings(scope, user_id=user_id, workspace_id=workspace_id)
    if context.type == "uploads":
        query = query.where(func.lower(Meeting.source) == "upload")
    return list(db.scalars(query.with_only_columns(Meeting.id)))


def gather_structured_facts(
    db: Session,
    *,
    question: str,
    user_name: str,
    scoped_meeting_ids: list[int],
    resolved: ResolvedQuery | None = None,
) -> StructuredFacts:
    """Compute exact SQL facts (counts, tasks, dates, participants) to prevent LLM guessing."""
    if not scoped_meeting_ids:
        return StructuredFacts(facts_text="No accessible meetings in this context.", meeting_ids=[])

    effective_question = resolved.standalone_question if resolved else question
    user_scoped = (
        resolved.refers_to_current_user
        if resolved is not None
        else explicitly_refers_to_current_user(effective_question, user_name)
    )
    referenced_person = resolved.referenced_person if resolved else None
    referenced_task = resolved.referenced_task if resolved else None

    q_lower = effective_question.lower()
    now = utcnow()
    lines: list[str] = []

    meetings = list(
        db.scalars(
            select(Meeting)
            .where(Meeting.id.in_(scoped_meeting_ids))
            .options(selectinload(Meeting.participants))
            .order_by(Meeting.meeting_date.desc())
        )
    )
    lines.append(f"Total accessible meetings in this scope: {len(meetings)}")

    # Date expression filtering
    date_filtered = meetings
    if "yesterday" in q_lower:
        y_start = (now - timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
        y_end = y_start + timedelta(days=1)
        date_filtered = [m for m in meetings if y_start <= m.meeting_date < y_end]
        lines.append(
            f"Meetings from yesterday: {len(date_filtered)} ("
            + (", ".join(m.title for m in date_filtered) or "none")
            + ")"
        )
    elif "today" in q_lower:
        t_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        date_filtered = [m for m in meetings if m.meeting_date >= t_start]
        lines.append(
            f"Meetings from today: {len(date_filtered)} ("
            + (", ".join(m.title for m in date_filtered) or "none")
            + ")"
        )
    elif "last 7 days" in q_lower or "this week" in q_lower or "last week" in q_lower:
        cutoff = now - timedelta(days=7)
        date_filtered = [m for m in meetings if m.meeting_date >= cutoff]
        lines.append(
            f"Meetings in the last 7 days: {len(date_filtered)} ("
            + (", ".join(m.title for m in date_filtered[:6]) or "none")
            + ")"
        )

    # Latest / recent meetings + summaries
    if any(
        kw in q_lower
        for kw in ("latest", "last", "recent", "summarize", "summary", "how many", "compare")
    ):
        top_meetings = date_filtered[:5]
        summaries_by_mid = {
            s.meeting_id: s
            for s in db.scalars(
                select(Summary).where(Summary.meeting_id.in_([m.id for m in top_meetings]))
            )
        }
        lines.append("Recent meetings in scope:")
        for m in top_meetings:
            p_names = ", ".join(p.name for p in m.participants)
            lines.append(
                f"- [Meeting ID: {m.id}] {m.title} ({m.meeting_date.strftime('%Y-%m-%d %H:%M UTC')}, {m.duration_seconds}s, participants: {p_names})"
            )
            sm = summaries_by_mid.get(m.id)
            if sm:
                lines.append(f"  Overview: {sm.overview}")

    # Tasks / action items / deadlines / overdue
    if any(
        kw in q_lower
        for kw in (
            "task",
            "action item",
            "todo",
            "deadline",
            "due",
            "overdue",
            "assigned",
            "pending",
            "responsible",
        )
    ):
        tasks = list(
            db.execute(
                select(Task, Meeting.title)
                .join(Meeting, Meeting.id == Task.meeting_id)
                .where(Task.meeting_id.in_(scoped_meeting_ids))
                .order_by(Task.is_completed.asc(), Task.due_date.asc())
                .limit(25)
            ).all()
        )
        overdue = [
            (t, mt)
            for t, mt in tasks
            if not t.is_completed and t.due_date is not None and t.due_date < now.date()
        ]

        if user_scoped:
            first_name = user_name.split()[0].lower()
            my_pending = [
                (t, mt)
                for t, mt in tasks
                if not t.is_completed
                and t.assignee_name
                and (
                    user_name.lower() in t.assignee_name.lower()
                    or first_name in t.assignee_name.lower()
                )
            ]
            lines.append(
                f"Total tasks in scope: {len(tasks)} | Pending assigned to {user_name}: {len(my_pending)} | Overdue: {len(overdue)}"
            )
            if my_pending:
                lines.append(f"Pending tasks explicitly assigned to {user_name}:")
                for t, mt in my_pending[:10]:
                    due_lbl = f", due {t.due_date}" if t.due_date else ""
                    lines.append(f"  * [Pending] {t.title} — {t.assignee_name}{due_lbl} (Meeting: {mt}, ID: {t.meeting_id})")
        else:
            lines.append(
                f"Total tasks in scope: {len(tasks)} | Overdue: {len(overdue)}"
            )

        if referenced_person:
            rp_lower = referenced_person.lower()
            rp_first = rp_lower.split()[0]
            person_tasks = [
                (t, mt)
                for t, mt in tasks
                if t.assignee_name
                and (rp_lower in t.assignee_name.lower() or rp_first in t.assignee_name.lower())
            ]
            if person_tasks:
                lines.append(f"Tasks matching referenced person '{referenced_person}':")
                for t, mt in person_tasks[:10]:
                    status_lbl = "Completed" if t.is_completed else "Pending"
                    due_lbl = f", due {t.due_date}" if t.due_date else ", no due date"
                    lines.append(
                        f"  * [{status_lbl}] {t.title} — {t.assignee_name}{due_lbl} (Meeting: {mt}, ID: {t.meeting_id})"
                    )
                distinct_dues = {
                    t.due_date for t, _ in person_tasks if not t.is_completed and t.due_date is not None
                }
                if len(distinct_dues) > 1 and not referenced_task:
                    lines.append(
                        "  Note: Multiple pending tasks with different deadlines match this person. List each task with its deadline or ask for clarification."
                    )

        lines.append("All scoped tasks:")
        for t, mt in tasks[:15]:
            status_lbl = "Completed" if t.is_completed else "Pending"
            due_lbl = f", due {t.due_date}" if t.due_date else ""
            who = t.assignee_name or "Unassigned"
            lines.append(f"  * [{status_lbl}] {t.title} — {who}{due_lbl} (Meeting: {mt}, ID: {t.meeting_id})")

    # Participant mentions (check referenced_person first, then capitalized tokens in resolved query)
    candidate_tokens: list[str] = []
    if referenced_person:
        candidate_tokens.append(referenced_person.split()[0])
    for tok in re.findall(r"\b[A-Z][a-z]{2,}\b", effective_question):
        if tok not in candidate_tokens:
            candidate_tokens.append(tok)
    if candidate_tokens:
        for token in candidate_tokens[:3]:
            matched_meetings = [
                m.title
                for m in meetings
                if any(token.lower() in p.name.lower() for p in m.participants)
            ]
            if matched_meetings:
                lines.append(
                    f"Meetings with participant matching '{token}': " + ", ".join(matched_meetings[:6])
                )

    return StructuredFacts(
        facts_text="\n".join(lines),
        meeting_ids=[m.id for m in date_filtered[:5]],
    )
