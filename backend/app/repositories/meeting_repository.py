from datetime import datetime
from sqlalchemy import exists, func, or_, select
from sqlalchemy.orm import Session, selectinload
from ..library import visible_meetings
from ..models import Attendance, Chapter, Meeting, Participant, Segment, Summary


def list_accessible_meetings(
    db: Session,
    *,
    user_id: int,
    workspace_id: int,
    scope: str = "all",
    source: str | None = None,
    search: str | None = None,
    participant: str | None = None,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    sort: str = "newest",
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Meeting], int]:
    """Query visible meetings with combined database-level filtering and pagination."""
    query = visible_meetings(scope=scope, user_id=user_id, workspace_id=workspace_id)

    if source:
        query = query.where(func.lower(Meeting.source) == source.strip().lower())

    if search and search.strip():
        term = f"%{search.strip()}%"
        participant_match = exists(
            select(Attendance.participant_id)
            .join(Participant, Participant.id == Attendance.participant_id)
            .where(
                Attendance.meeting_id == Meeting.id,
                Participant.name.ilike(term),
            )
        )
        transcript_match = exists(
            select(Segment.id).where(
                Segment.meeting_id == Meeting.id,
                or_(
                    Segment.text.ilike(term),
                    Segment.speaker_name.ilike(term),
                ),
            )
        )
        query = query.where(
            or_(
                Meeting.title.ilike(term),
                participant_match,
                transcript_match,
            )
        )

    if participant and participant.strip():
        p_term = f"%{participant.strip()}%"
        query = query.where(
            exists(
                select(Attendance.participant_id)
                .join(Participant, Participant.id == Attendance.participant_id)
                .where(
                    Attendance.meeting_id == Meeting.id,
                    Participant.name.ilike(p_term),
                )
            )
        )

    if start_date is not None:
        query = query.where(Meeting.meeting_date >= start_date)

    if end_date is not None:
        query = query.where(Meeting.meeting_date <= end_date)

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0

    order_cols = (
        (Meeting.meeting_date.asc(), Meeting.id.asc())
        if sort == "oldest"
        else (Meeting.meeting_date.desc(), Meeting.id.desc())
    )
    items = list(
        db.scalars(
            query.options(selectinload(Meeting.participants))
            .order_by(*order_cols)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    )
    return items, total


def get_accessible_meeting(
    db: Session,
    meeting_id: int,
    *,
    user_id: int,
    workspace_id: int,
) -> Meeting | None:
    """Fetch a single meeting only if visible to the current user."""
    query = (
        visible_meetings(scope="all", user_id=user_id, workspace_id=workspace_id)
        .where(Meeting.id == meeting_id)
        .options(selectinload(Meeting.participants))
    )
    return db.scalar(query)


def get_meeting_segments(db: Session, meeting_id: int) -> list[Segment]:
    return list(
        db.scalars(
            select(Segment)
            .where(Segment.meeting_id == meeting_id)
            .order_by(Segment.start_time.asc())
        )
    )


def get_meeting_summary(db: Session, meeting_id: int) -> Summary | None:
    return db.scalar(select(Summary).where(Summary.meeting_id == meeting_id))


def get_meeting_chapters(db: Session, meeting_id: int) -> list[Chapter]:
    return list(
        db.scalars(
            select(Chapter)
            .where(Chapter.meeting_id == meeting_id)
            .order_by(Chapter.start_time.asc())
        )
    )
