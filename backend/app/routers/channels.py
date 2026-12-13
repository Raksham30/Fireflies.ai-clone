from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, selectinload
from ..database import get_db
from ..dependencies import CurrentUserContext, get_current_user
from ..library import visible_meetings
from ..models import Channel, Meeting, MeetingChannel
from ..repositories.meeting_repository import get_accessible_meeting
from ..schemas.meeting import MeetingListResponse, MeetingOut
from ..schemas.organization import (
    ChannelCreate,
    ChannelMeetingAdd,
    ChannelOut,
    ChannelUpdate,
)
from ..services.retrieval.search_index import index_meeting

router = APIRouter(prefix="/channels", tags=["channels"])


def _get_workspace_channel(
    db: Session, channel_id: int, workspace_id: int
) -> Channel:
    ch = db.scalar(
        select(Channel).where(
            Channel.id == channel_id,
            Channel.workspace_id == workspace_id,
        )
    )
    if ch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Channel not found.",
        )
    return ch


def _accessible_meeting_counts(
    db: Session, *, user_id: int, workspace_id: int
) -> dict[int, int]:
    accessible_ids = visible_meetings(
        "all", user_id=user_id, workspace_id=workspace_id
    ).with_only_columns(Meeting.id)
    rows = db.execute(
        select(MeetingChannel.channel_id, func.count(MeetingChannel.meeting_id))
        .where(MeetingChannel.meeting_id.in_(accessible_ids))
        .group_by(MeetingChannel.channel_id)
    ).all()
    return {cid: count for cid, count in rows}


@router.get("", response_model=list[ChannelOut])
def list_channels(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> list[ChannelOut]:
    query = select(Channel).where(Channel.workspace_id == current_user.workspace_id)
    if search and search.strip():
        query = query.where(Channel.name.ilike(f"%{search.strip()}%"))
    channels = list(db.scalars(query.order_by(Channel.name.asc())))
    counts = _accessible_meeting_counts(
        db, user_id=current_user.id, workspace_id=current_user.workspace_id
    )
    return [
        ChannelOut(
            id=ch.id,
            name=ch.name,
            description=ch.description,
            color=ch.color,
            meeting_count=counts.get(ch.id, 0),
            created_at=ch.created_at,
            updated_at=ch.updated_at,
        )
        for ch in channels
    ]


@router.post("", response_model=ChannelOut, status_code=status.HTTP_201_CREATED)
def create_channel(
    payload: ChannelCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> ChannelOut:
    existing = db.scalar(
        select(Channel).where(
            Channel.workspace_id == current_user.workspace_id,
            func.lower(Channel.name) == payload.name.lower(),
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="A channel with this name already exists.",
        )

    ch = Channel(
        workspace_id=current_user.workspace_id,
        created_by=current_user.id,
        name=payload.name,
        description=payload.description,
        color=payload.color,
    )
    db.add(ch)
    db.commit()
    db.refresh(ch)
    return ChannelOut(
        id=ch.id,
        name=ch.name,
        description=ch.description,
        color=ch.color,
        meeting_count=0,
        created_at=ch.created_at,
        updated_at=ch.updated_at,
    )


@router.get("/{channel_id}", response_model=ChannelOut)
def get_channel(
    channel_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> ChannelOut:
    ch = _get_workspace_channel(db, channel_id, current_user.workspace_id)
    counts = _accessible_meeting_counts(
        db, user_id=current_user.id, workspace_id=current_user.workspace_id
    )
    return ChannelOut(
        id=ch.id,
        name=ch.name,
        description=ch.description,
        color=ch.color,
        meeting_count=counts.get(ch.id, 0),
        created_at=ch.created_at,
        updated_at=ch.updated_at,
    )


@router.patch("/{channel_id}", response_model=ChannelOut)
def update_channel(
    channel_id: int,
    payload: ChannelUpdate,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> ChannelOut:
    ch = _get_workspace_channel(db, channel_id, current_user.workspace_id)
    if payload.name is not None:
        dup = db.scalar(
            select(Channel).where(
                Channel.workspace_id == current_user.workspace_id,
                func.lower(Channel.name) == payload.name.lower(),
                Channel.id != ch.id,
            )
        )
        if dup is not None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="A channel with this name already exists.",
            )
        ch.name = payload.name
    if payload.description is not None:
        ch.description = payload.description
    if payload.color is not None:
        ch.color = payload.color

    db.commit()
    db.refresh(ch)
    counts = _accessible_meeting_counts(
        db, user_id=current_user.id, workspace_id=current_user.workspace_id
    )
    return ChannelOut(
        id=ch.id,
        name=ch.name,
        description=ch.description,
        color=ch.color,
        meeting_count=counts.get(ch.id, 0),
        created_at=ch.created_at,
        updated_at=ch.updated_at,
    )


@router.delete("/{channel_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_channel(
    channel_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> Response:
    ch = _get_workspace_channel(db, channel_id, current_user.workspace_id)
    affected_mids = list(
        db.scalars(
            select(MeetingChannel.meeting_id).where(
                MeetingChannel.channel_id == ch.id
            )
        )
    )
    db.delete(ch)
    db.flush()
    for mid in affected_mids:
        index_meeting(db, mid)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{channel_id}/meetings", response_model=MeetingListResponse)
def list_channel_meetings(
    channel_id: int,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> MeetingListResponse:
    _get_workspace_channel(db, channel_id, current_user.workspace_id)
    query = (
        visible_meetings(
            "all",
            user_id=current_user.id,
            workspace_id=current_user.workspace_id,
        )
        .join(MeetingChannel, MeetingChannel.meeting_id == Meeting.id)
        .where(MeetingChannel.channel_id == channel_id)
    )
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    items = list(
        db.scalars(
            query.options(selectinload(Meeting.participants))
            .order_by(Meeting.meeting_date.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    )
    return MeetingListResponse(
        items=[MeetingOut.model_validate(m) for m in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/{channel_id}/meetings",
    status_code=status.HTTP_201_CREATED,
)
def add_meeting_to_channel(
    channel_id: int,
    payload: ChannelMeetingAdd,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> dict[str, int]:
    _get_workspace_channel(db, channel_id, current_user.workspace_id)
    meeting = get_accessible_meeting(
        db,
        payload.meeting_id,
        user_id=current_user.id,
        workspace_id=current_user.workspace_id,
    )
    if meeting is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found.",
        )

    existing = db.scalar(
        select(MeetingChannel).where(
            MeetingChannel.channel_id == channel_id,
            MeetingChannel.meeting_id == meeting.id,
        )
    )
    if existing is None:
        db.add(MeetingChannel(channel_id=channel_id, meeting_id=meeting.id))
        db.flush()
        index_meeting(db, meeting.id)
        db.commit()
    return {"channel_id": channel_id, "meeting_id": meeting.id}


@router.delete(
    "/{channel_id}/meetings/{meeting_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def remove_meeting_from_channel(
    channel_id: int,
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> Response:
    _get_workspace_channel(db, channel_id, current_user.workspace_id)
    meeting = get_accessible_meeting(
        db,
        meeting_id,
        user_id=current_user.id,
        workspace_id=current_user.workspace_id,
    )
    if meeting is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found.",
        )
    db.execute(
        delete(MeetingChannel).where(
            MeetingChannel.channel_id == channel_id,
            MeetingChannel.meeting_id == meeting_id,
        )
    )
    db.flush()
    index_meeting(db, meeting_id)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
