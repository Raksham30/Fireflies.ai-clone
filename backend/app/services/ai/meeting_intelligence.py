"""Meeting intelligence orchestrator with Groq AI, chunking, validation, and deterministic fallback."""

import threading
from datetime import datetime, timezone
from pydantic import ValidationError
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, selectinload, sessionmaker
from ...database import SessionLocal
from ...models import Chapter, Meeting, Segment, Summary, Task, utcnow
from ...schemas.ai import AIMeetingIntelligenceOutput
from ..summary_service import default_summary_service
from ..transcript_parser import ParsedSegment
from ..retrieval.search_index import index_meeting
from .groq_client import GroqClient, GroqClientError
from .prompt_templates import (
    MERGE_SYSTEM_PROMPT,
    SYSTEM_PROMPT,
    build_meeting_user_prompt,
)
from .transcript_chunker import MAX_CHUNKS_ALLOWED, chunk_segments
from .response_validator import ValidatedMeetingIntelligence, validate_ai_output

_active_lock = threading.Lock()
_active_meeting_ids: set[int] = set()


def is_meeting_processing(meeting_id: int) -> bool:
    with _active_lock:
        return meeting_id in _active_meeting_ids


def _acquire_meeting(meeting_id: int) -> bool:
    with _active_lock:
        if meeting_id in _active_meeting_ids:
            return False
        _active_meeting_ids.add(meeting_id)
        return True


def _release_meeting(meeting_id: int) -> None:
    with _active_lock:
        _active_meeting_ids.discard(meeting_id)


def _run_groq_pipeline(
    *,
    client: GroqClient,
    title: str,
    meeting_date,
    duration_seconds: int,
    participant_names: list[str],
    segments: list[Segment],
) -> ValidatedMeetingIntelligence:
    chunks = chunk_segments(segments)
    if len(chunks) > MAX_CHUNKS_ALLOWED:
        raise GroqClientError(
            "transcript_too_long",
            "Transcript exceeds the configured AI processing budget.",
        )

    if len(chunks) == 1:
        user_prompt = build_meeting_user_prompt(
            title=title,
            meeting_date=meeting_date,
            duration_seconds=duration_seconds,
            participants=participant_names,
            segments=chunks[0],
        )
        raw_json = client.complete_json(
            system_prompt=SYSTEM_PROMPT,
            user_prompt=user_prompt,
            max_completion_tokens=2800,
        )
        parsed = AIMeetingIntelligenceOutput.model_validate(raw_json)
        return validate_ai_output(
            parsed,
            segments=segments,
            participant_names=participant_names,
            duration_seconds=duration_seconds,
        )

    # Multi-chunk processing for long transcripts
    partial_results: list[dict] = []
    for idx, chunk in enumerate(chunks, 1):
        user_prompt = build_meeting_user_prompt(
            title=title,
            meeting_date=meeting_date,
            duration_seconds=duration_seconds,
            participants=participant_names,
            segments=chunk,
            chunk_label=f"Part {idx} of {len(chunks)}",
        )
        chunk_json = client.complete_json(
            system_prompt=SYSTEM_PROMPT,
            user_prompt=user_prompt,
            max_completion_tokens=2000,
        )
        partial_results.append(chunk_json)

    import json

    merge_prompt = (
        f"Meeting Title: {title}\n"
        f"Participants: {', '.join(participant_names)}\n\n"
        f"PARTIAL ANALYSES:\n{json.dumps(partial_results)}"
    )
    merged_json = client.complete_json(
        system_prompt=MERGE_SYSTEM_PROMPT,
        user_prompt=merge_prompt,
        max_completion_tokens=2800,
    )
    parsed = AIMeetingIntelligenceOutput.model_validate(merged_json)
    return validate_ai_output(
        parsed,
        segments=segments,
        participant_names=participant_names,
        duration_seconds=duration_seconds,
    )


def _persist_deterministic_fallback(
    db: Session,
    *,
    meeting: Meeting,
    segments: list[Segment],
    error_code: str | None,
) -> None:
    parsed_segments = [
        ParsedSegment(
            speaker_name=s.speaker_name,
            start_time=s.start_time,
            end_time=s.end_time,
            text=s.text,
        )
        for s in segments
    ]
    notes = default_summary_service.generate(meeting.title, parsed_segments)

    existing_summary = db.scalar(
        select(Summary).where(Summary.meeting_id == meeting.id)
    )
    if existing_summary is None:
        existing_summary = Summary(
            meeting_id=meeting.id,
            overview=notes.overview,
            summary=notes.summary,
            key_points=notes.key_points,
            decisions=notes.decisions,
            generation_source="deterministic",
        )
        db.add(existing_summary)
    else:
        existing_summary.overview = notes.overview
        existing_summary.summary = notes.summary
        existing_summary.key_points = notes.key_points
        existing_summary.decisions = notes.decisions
        existing_summary.generation_source = "deterministic"
        existing_summary.key_points_evidence = None
        existing_summary.decisions_evidence = None
        existing_summary.topics = None
        existing_summary.open_questions = None

    db.execute(delete(Chapter).where(Chapter.meeting_id == meeting.id))
    for ch in notes.chapters:
        db.add(
            Chapter(
                meeting_id=meeting.id,
                title=ch.title,
                description=ch.description,
                start_time=ch.start_time,
                end_time=ch.end_time,
            )
        )

    existing_titles = {
        t.lower()
        for t in db.scalars(select(Task.title).where(Task.meeting_id == meeting.id))
    }
    for item in notes.action_items:
        if item.title.lower() not in existing_titles:
            db.add(
                Task(
                    meeting_id=meeting.id,
                    title=item.title,
                    assignee_name=item.assignee_name,
                    is_completed=False,
                    generation_source="deterministic",
                    is_user_modified=False,
                )
            )
            existing_titles.add(item.title.lower())

    meeting.ai_status = "fallback"
    meeting.ai_provider = "deterministic"
    meeting.ai_model = None
    meeting.ai_processed_at = utcnow()
    meeting.ai_error_code = error_code


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def process_meeting_intelligence(
    meeting_id: int,
    *,
    session_factory: sessionmaker | None = None,
    client: GroqClient | None = None,
    is_regeneration: bool = False,
    extract_action_items: bool = True,
) -> None:
    """Run AI intelligence with short DB transactions and safe deterministic fallback."""
    if not _acquire_meeting(meeting_id):
        return

    sf = session_factory or SessionLocal
    groq_client = client or GroqClient()
    prev_status = "completed"
    job_started_at = utcnow()

    try:
        # Step 1: Read meeting snapshot & mark processing in a short transaction
        with sf() as db, db.begin():
            meeting = db.scalar(
                select(Meeting)
                .where(Meeting.id == meeting_id)
                .options(selectinload(Meeting.participants))
            )
            if meeting is None:
                return
            prev_status = (
                meeting.ai_status
                if meeting.ai_status in ("completed", "fallback")
                else "completed"
            )
            meeting.ai_status = "processing"
            meeting.ai_error_code = None

            segments = list(
                db.scalars(
                    select(Segment)
                    .where(Segment.meeting_id == meeting_id)
                    .order_by(Segment.start_time.asc())
                )
            )
            title = meeting.title
            meeting_date = meeting.meeting_date
            duration_seconds = meeting.duration_seconds
            participant_names = [p.name for p in meeting.participants]

        if not segments:
            with sf() as db, db.begin():
                m = db.get(Meeting, meeting_id)
                if m:
                    m.ai_status = prev_status if is_regeneration else "fallback"
            return

        # Step 2: External LLM call outside any DB transaction
        validated: ValidatedMeetingIntelligence | None = None
        error_code: str | None = None
        try:
            validated = _run_groq_pipeline(
                client=groq_client,
                title=title,
                meeting_date=meeting_date,
                duration_seconds=duration_seconds,
                participant_names=participant_names,
                segments=segments,
            )
        except GroqClientError as exc:
            error_code = exc.code
        except ValidationError:
            error_code = "invalid_schema"
        except Exception:
            error_code = "unexpected_ai_error"

        # Step 3: Persist validated results or handle fallback in a fresh short transaction
        with sf() as db, db.begin():
            meeting = db.get(Meeting, meeting_id)
            if meeting is None:
                return

            if validated is not None:
                existing_summary = db.scalar(
                    select(Summary).where(Summary.meeting_id == meeting_id)
                )
                transcript_changed_during_job = (
                    meeting.transcript_updated_at is not None
                    and _as_utc(meeting.transcript_updated_at) > _as_utc(job_started_at)
                )
                summary_edited_during_job = (
                    existing_summary is not None
                    and existing_summary.edited_at is not None
                    and _as_utc(existing_summary.edited_at) > _as_utc(job_started_at)
                )
                if transcript_changed_during_job or summary_edited_during_job:
                    meeting.ai_status = prev_status
                    return

                if existing_summary is None:
                    existing_summary = Summary(
                        meeting_id=meeting_id,
                        overview=validated.overview,
                        summary=validated.summary,
                        key_points=validated.key_points,
                        decisions=validated.decisions,
                        generation_source="groq",
                        key_points_evidence=validated.key_points_evidence,
                        decisions_evidence=validated.decisions_evidence,
                        topics=validated.topics,
                        open_questions=validated.open_questions,
                        is_manually_edited=False,
                        edited_at=None,
                        edited_by=None,
                    )
                    db.add(existing_summary)
                else:
                    existing_summary.overview = validated.overview
                    existing_summary.summary = validated.summary
                    existing_summary.key_points = validated.key_points
                    existing_summary.decisions = validated.decisions
                    existing_summary.generation_source = "groq"
                    existing_summary.key_points_evidence = validated.key_points_evidence
                    existing_summary.decisions_evidence = validated.decisions_evidence
                    existing_summary.topics = validated.topics
                    existing_summary.open_questions = validated.open_questions
                    existing_summary.is_manually_edited = False
                    existing_summary.edited_at = None
                    existing_summary.edited_by = None

                db.execute(delete(Chapter).where(Chapter.meeting_id == meeting_id))
                for ch in validated.chapters:
                    db.add(
                        Chapter(
                            meeting_id=meeting_id,
                            title=ch.title,
                            description=ch.description,
                            start_time=ch.start_time,
                            end_time=ch.end_time,
                        )
                    )

                if extract_action_items:
                    existing_tasks = list(
                        db.scalars(
                            select(Task).where(Task.meeting_id == meeting_id)
                        )
                    )
                    if is_regeneration:
                        # Remove only unmodified AI-generated incomplete tasks; preserve manual, edited, and completed tasks
                        for task in existing_tasks:
                            if (
                                task.generation_source != "manual"
                                and not task.is_user_modified
                                and not task.is_completed
                            ):
                                db.delete(task)
                        db.flush()

                    remaining_titles = {
                        t.lower()
                        for t in db.scalars(
                            select(Task.title).where(Task.meeting_id == meeting_id)
                        )
                    }
                    for item in validated.action_items:
                        if item.title.lower() not in remaining_titles:
                            db.add(
                                Task(
                                    meeting_id=meeting_id,
                                    title=item.title,
                                    assignee_name=item.assignee_name,
                                    due_date=item.due_date,
                                    is_completed=False,
                                    generation_source="groq",
                                    source_segment_id=item.source_segment_id,
                                    is_user_modified=False,
                                )
                            )
                            remaining_titles.add(item.title.lower())

                meeting.ai_status = "completed"
                meeting.ai_provider = "groq"
                meeting.ai_model = groq_client.config.model
                meeting.ai_processed_at = utcnow()
                meeting.ai_error_code = None
                meeting.ai_notes_outdated = False
            else:
                if is_regeneration:
                    # Preserve previous successful notes & tasks on regeneration failure
                    meeting.ai_status = prev_status
                    meeting.ai_error_code = error_code or "regeneration_failed"
                else:
                    _persist_deterministic_fallback(
                        db,
                        meeting=meeting,
                        segments=segments,
                        error_code=error_code,
                    )
            index_meeting(db, meeting_id)
    finally:
        _release_meeting(meeting_id)
