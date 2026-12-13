"""Strict validation and normalization of AI meeting intelligence output against DB segments."""

from dataclasses import dataclass
from datetime import date
from ...models import Segment
from ...schemas.ai import AIMeetingIntelligenceOutput, EvidenceItem


@dataclass(frozen=True)
class ValidatedChapter:
    title: str
    description: str
    start_time: int
    end_time: int


@dataclass(frozen=True)
class ValidatedTask:
    title: str
    assignee_name: str | None
    due_date: date | None
    source_segment_id: int | None


@dataclass(frozen=True)
class ValidatedMeetingIntelligence:
    overview: str
    summary: str
    key_points: list[str]
    key_points_evidence: list[dict]
    decisions: list[str]
    decisions_evidence: list[dict]
    action_items: list[ValidatedTask]
    chapters: list[ValidatedChapter]
    topics: list[str]
    open_questions: list[dict]


def _parse_iso_date(raw: str | None) -> date | None:
    if not raw or not isinstance(raw, str):
        return None
    cleaned = raw.strip()
    if not cleaned:
        return None
    try:
        return date.fromisoformat(cleaned[:10])
    except ValueError:
        return None


def _resolve_assignee(raw: str | None, valid_names: list[str]) -> str | None:
    if not raw or not isinstance(raw, str):
        return None
    cleaned = " ".join(raw.split()).strip()
    if not cleaned:
        return None
    lower = cleaned.lower()
    # Exact match
    for name in valid_names:
        if name.lower() == lower:
            return name
    # First-name or prefix match
    for name in valid_names:
        if name.lower().startswith(lower) or lower.startswith(name.split()[0].lower()):
            return name
    return None


def _build_fallback_chapters(segments: list[Segment]) -> list[ValidatedChapter]:
    if not segments:
        return []
    num_chapters = min(3, len(segments))
    chapters: list[ValidatedChapter] = []
    for idx in range(num_chapters):
        a = idx * len(segments) // num_chapters
        b = (idx + 1) * len(segments) // num_chapters
        first = segments[a]
        last = segments[b - 1]
        snippet = " ".join(first.text.split()[:5]).rstrip(".,!?:;")
        title = (
            "Opening & Context"
            if idx == 0
            else ("Wrap-up & Next Steps" if idx == num_chapters - 1 else f"Topic: {snippet}")
        )
        chapters.append(
            ValidatedChapter(
                title=title,
                description=first.text[:180],
                start_time=first.start_time,
                end_time=last.end_time,
            )
        )
    return chapters


def validate_ai_output(
    raw_output: AIMeetingIntelligenceOutput,
    *,
    segments: list[Segment],
    participant_names: list[str],
    duration_seconds: int,
) -> ValidatedMeetingIntelligence:
    """Resolve segment IDs, participants, dates, and chapter boundaries safely."""
    seg_by_id: dict[int, tuple[int, Segment]] = {
        seg.id: (idx, seg) for idx, seg in enumerate(segments)
    }
    valid_names = list(
        dict.fromkeys(
            list(participant_names) + [seg.speaker_name for seg in segments]
        )
    )

    def resolve_evidence(text: str, seg_id: int | None) -> EvidenceItem:
        if seg_id is not None and seg_id in seg_by_id:
            _, seg = seg_by_id[seg_id]
            return EvidenceItem(
                text=text.strip(),
                source_segment_id=seg.id,
                timestamp=seg.start_time,
            )
        return EvidenceItem(text=text.strip(), source_segment_id=None, timestamp=None)

    # Deduplicate key points
    kp_seen: set[str] = set()
    key_points: list[str] = []
    kp_evidence: list[dict] = []
    for item in raw_output.key_points:
        ev = resolve_evidence(item.text, item.source_segment_id)
        key = ev.text.lower()
        if ev.text and key not in kp_seen:
            kp_seen.add(key)
            key_points.append(ev.text)
            kp_evidence.append(ev.model_dump())

    # Deduplicate decisions
    dec_seen: set[str] = set()
    decisions: list[str] = []
    dec_evidence: list[dict] = []
    for item in raw_output.decisions:
        ev = resolve_evidence(item.text, item.source_segment_id)
        key = ev.text.lower()
        if ev.text and key not in dec_seen:
            dec_seen.add(key)
            decisions.append(ev.text)
            dec_evidence.append(ev.model_dump())

    # Deduplicate & validate action items
    task_seen: set[str] = set()
    action_items: list[ValidatedTask] = []
    for item in raw_output.action_items:
        title = " ".join(item.title.split()).strip()
        if not title:
            continue
        key = title.lower()
        if key in task_seen:
            continue
        task_seen.add(key)
        seg_id = item.source_segment_id if item.source_segment_id in seg_by_id else None
        action_items.append(
            ValidatedTask(
                title=title,
                assignee_name=_resolve_assignee(item.assignee_name, valid_names),
                due_date=_parse_iso_date(item.due_date),
                source_segment_id=seg_id,
            )
        )

    # Deduplicate topics & open questions
    topics = list(
        dict.fromkeys(
            " ".join(t.split()).strip()
            for t in raw_output.topics
            if t and t.strip()
        )
    )[:8]

    oq_seen: set[str] = set()
    open_questions: list[dict] = []
    for item in raw_output.open_questions:
        ev = resolve_evidence(item.text, item.source_segment_id)
        key = ev.text.lower()
        if ev.text and key not in oq_seen:
            oq_seen.add(key)
            open_questions.append(ev.model_dump())

    # Validate chapters by transcript segment position (not numeric DB IDs)
    chapters: list[ValidatedChapter] = []
    if segments and raw_output.chapters:
        candidates: list[tuple[int, int, str, str]] = []
        for ch in raw_output.chapters:
            if ch.start_segment_id in seg_by_id and ch.end_segment_id in seg_by_id:
                s_idx, _ = seg_by_id[ch.start_segment_id]
                e_idx, _ = seg_by_id[ch.end_segment_id]
                if s_idx <= e_idx:
                    candidates.append(
                        (s_idx, e_idx, ch.title.strip(), ch.description.strip())
                    )
        candidates.sort(key=lambda c: c[0])

        # Enforce non-overlapping contiguous coverage from first segment to final segment
        if candidates:
            normalized: list[ValidatedChapter] = []
            prev_end_time = -1
            for idx, (s_idx, e_idx, ch_title, ch_desc) in enumerate(candidates):
                start_time = 0 if idx == 0 else max(segments[s_idx].start_time, prev_end_time)
                if idx + 1 < len(candidates):
                    next_s_idx = candidates[idx + 1][0]
                    end_time = max(
                        start_time + 1,
                        min(segments[e_idx].end_time, segments[next_s_idx].start_time),
                    )
                else:
                    end_time = duration_seconds

                if end_time <= start_time or end_time > duration_seconds:
                    continue
                if prev_end_time != -1 and start_time < prev_end_time:
                    continue

                normalized.append(
                    ValidatedChapter(
                        title=ch_title or f"Section {idx + 1}",
                        description=ch_desc or segments[s_idx].text[:180],
                        start_time=start_time,
                        end_time=end_time,
                    )
                )
                prev_end_time = end_time

            if normalized and normalized[0].start_time == 0 and normalized[-1].end_time == duration_seconds:
                chapters = normalized

    if not chapters:
        chapters = _build_fallback_chapters(segments)

    return ValidatedMeetingIntelligence(
        overview=" ".join(raw_output.overview.split()).strip(),
        summary=raw_output.summary.strip(),
        key_points=key_points,
        key_points_evidence=kp_evidence,
        decisions=decisions,
        decisions_evidence=dec_evidence,
        action_items=action_items,
        chapters=chapters,
        topics=topics,
        open_questions=open_questions,
    )
