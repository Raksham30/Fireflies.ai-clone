from datetime import datetime
from sqlalchemy import exists, func, or_, select
from sqlalchemy.orm import Session, selectinload
from ..library import visible_meetings
from ..models import (
    Attendance,
    Chapter,
    Meeting,
    MeetingChannel,
    MeetingTag,
    Participant,
    Segment,
    Summary,
    Tag,
    UserFavorite,
)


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
    favorites_only: bool = False,
    tag: str | None = None,
    channel_id: int | None = None,
    sort: str = "newest",
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Meeting], int]:
    """Query visible meetings with combined database-level filtering and pagination."""
    query = visible_meetings(scope=scope, user_id=user_id, workspace_id=workspace_id)

    if source:
        query = query.where(func.lower(Meeting.source) == source.strip().lower())

    if favorites_only:
        query = query.where(
            exists(
                select(UserFavorite.meeting_id).where(
                    UserFavorite.meeting_id == Meeting.id,
                    UserFavorite.user_id == user_id,
                )
            )
        )

    if tag and tag.strip():
        tag_lower = tag.strip().lower()
        query = query.where(
            exists(
                select(MeetingTag.meeting_id)
                .join(Tag, Tag.id == MeetingTag.tag_id)
                .where(
                    MeetingTag.meeting_id == Meeting.id,
                    Tag.name_lower == tag_lower,
                )
            )
        )

    if channel_id is not None:
        query = query.where(
            exists(
                select(MeetingChannel.meeting_id).where(
                    MeetingChannel.meeting_id == Meeting.id,
                    MeetingChannel.channel_id == channel_id,
                )
            )
        )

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


def get_meetings_metadata_maps(
    db: Session, meeting_ids: list[int], *, user_id: int
) -> tuple[set[int], dict[int, list[str]], dict[int, list[int]]]:
    """Batch-load favorites, tags, and channel IDs without N+1 queries."""
    if not meeting_ids:
        return set(), {}, {}

    favs = set(
        db.scalars(
            select(UserFavorite.meeting_id).where(
                UserFavorite.user_id == user_id,
                UserFavorite.meeting_id.in_(meeting_ids),
            )
        )
    )

    tags_map: dict[int, list[str]] = {mid: [] for mid in meeting_ids}
    for mid, tname in db.execute(
        select(MeetingTag.meeting_id, Tag.name)
        .join(Tag, Tag.id == MeetingTag.tag_id)
        .where(MeetingTag.meeting_id.in_(meeting_ids))
        .order_by(Tag.name.asc())
    ).all():
        tags_map[mid].append(tname)

    channels_map: dict[int, list[int]] = {mid: [] for mid in meeting_ids}
    for mid, cid in db.execute(
        select(MeetingChannel.meeting_id, MeetingChannel.channel_id).where(
            MeetingChannel.meeting_id.in_(meeting_ids)
        )
    ).all():
        channels_map[mid].append(cid)

    return favs, tags_map, channels_map
