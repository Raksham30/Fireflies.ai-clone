from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload
from ..models import Chapter, Meeting, Participant, Segment, Summary, Task
from ..repositories.meeting_repository import get_accessible_meeting
from ..schemas.meeting import MeetingCreate, MeetingUpdate
from .summary_service import default_summary_service
from .transcript_parser import TranscriptParseError, parse_transcript


def _resolve_participants(
    db: Session,
    names: list[str],
    fallback_speakers: list[str] | None = None,
) -> list[Participant]:
    """Find existing Participant rows by case-insensitive name or create external participants."""
    combined: list[str] = []
    seen: set[str] = set()
    for raw in list(names) + list(fallback_speakers or []):
        cleaned = " ".join(raw.split()).strip()
        if cleaned and cleaned.lower() not in seen:
            seen.add(cleaned.lower())
            combined.append(cleaned)

    resolved: list[Participant] = []
    for name in combined:
        existing = db.scalar(
            select(Participant).where(func.lower(Participant.name) == name.lower())
        )
        if existing is None:
            existing = Participant(name=name)
            db.add(existing)
            db.flush()
        resolved.append(existing)
    return resolved


def create_meeting_with_transcript(
    db: Session,
    payload: MeetingCreate,
    *,
    user_id: int,
    workspace_id: int,
) -> Meeting:
    """Parse transcript, persist meeting + segments + summary + chapters + tasks in one transaction."""
    try:
        parsed = parse_transcript(payload.raw_transcript)
    except TranscriptParseError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    notes = default_summary_service.generate(payload.title, parsed.segments)

    try:
        participants = _resolve_participants(
            db,
            payload.participants,
            fallback_speakers=parsed.speakers,
        )
        meeting = Meeting(
            title=payload.title,
            workspace_id=workspace_id,
            host_id=user_id,
            meeting_date=payload.meeting_date,
            duration_seconds=parsed.duration_seconds,
            source=payload.source,
            visibility=payload.visibility,
            participants=participants,
        )
        db.add(meeting)
        db.flush()

        for seg in parsed.segments:
            db.add(
                Segment(
                    meeting_id=meeting.id,
                    speaker_name=seg.speaker_name,
                    start_time=seg.start_time,
                    end_time=seg.end_time,
                    text=seg.text,
                )
            )

        db.add(
            Summary(
                meeting_id=meeting.id,
                overview=notes.overview,
                summary=notes.summary,
                key_points=notes.key_points,
                decisions=notes.decisions,
            )
        )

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

        for item in notes.action_items:
            db.add(
                Task(
                    meeting_id=meeting.id,
                    title=item.title,
                    assignee_name=item.assignee_name,
                    is_completed=False,
                )
            )

        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save meeting data.",
        ) from exc

    return db.scalar(
        select(Meeting)
        .where(Meeting.id == meeting.id)
        .options(selectinload(Meeting.participants))
    )


def update_meeting_metadata(
    db: Session,
    meeting_id: int,
    payload: MeetingUpdate,
    *,
    user_id: int,
    workspace_id: int,
) -> Meeting:
    """Update meeting metadata (host-only). Preserves historical transcript speaker labels."""
    meeting = get_accessible_meeting(
        db, meeting_id, user_id=user_id, workspace_id=workspace_id
    )
    if meeting is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found.",
        )
    if meeting.host_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the meeting host can edit meeting metadata.",
        )

    if payload.title is not None:
        meeting.title = payload.title
    if payload.meeting_date is not None:
        meeting.meeting_date = payload.meeting_date
    if payload.participants is not None:
        meeting.participants = _resolve_participants(db, payload.participants)

    db.commit()
    db.refresh(meeting)
    return db.scalar(
        select(Meeting)
        .where(Meeting.id == meeting.id)
        .options(selectinload(Meeting.participants))
    )


def delete_meeting_by_id(
    db: Session,
    meeting_id: int,
    *,
    user_id: int,
    workspace_id: int,
) -> None:
    """Delete a meeting (host-only). Cascades to segments, summary, chapters, tasks, access."""
    meeting = get_accessible_meeting(
        db, meeting_id, user_id=user_id, workspace_id=workspace_id
    )
    if meeting is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found.",
        )
    if meeting.host_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the meeting host can delete this meeting.",
        )

    db.delete(meeting)
    db.commit()
