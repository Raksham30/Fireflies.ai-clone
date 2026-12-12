from datetime import date, datetime, time, timezone
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session
from ..database import get_db
from ..dependencies import CurrentUserContext, get_current_user
from ..repositories.meeting_repository import (
    get_accessible_meeting,
    get_meeting_chapters,
    get_meeting_segments,
    get_meeting_summary,
    list_accessible_meetings,
)
from ..repositories.task_repository import list_accessible_tasks
from ..schemas.meeting import (
    MeetingCreate,
    MeetingListResponse,
    MeetingOut,
    MeetingUpdate,
)
from ..schemas.summary import ChapterOut, SummaryOut
from ..schemas.task import TaskCreate, TaskOut
from ..schemas.transcript import SegmentOut
from ..services.meeting_service import (
    create_meeting_with_transcript,
    delete_meeting_by_id,
    update_meeting_metadata,
)
from ..services.task_service import create_meeting_task

router = APIRouter(prefix="/meetings", tags=["meetings"])


def _parse_filter_date(raw: str | None, *, end_of_day: bool = False) -> datetime | None:
    if raw is None or not raw.strip():
        return None
    text = raw.strip()
    try:
        if len(text) == 10 and text[4] == "-" and text[7] == "-":
            parsed_date = date.fromisoformat(text)
            dt = datetime.combine(
                parsed_date,
                time(23, 59, 59, 999999) if end_of_day else time.min,
            )
            return dt
        dt = datetime.fromisoformat(text.replace("Z", "+00:00"))
        if dt.tzinfo is not None:
            dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
        return dt
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid date format '{raw}'. Use YYYY-MM-DD or ISO-8601.",
        ) from exc


def _require_meeting(db: Session, meeting_id: int, user: CurrentUserContext):
    meeting = get_accessible_meeting(
        db, meeting_id, user_id=user.id, workspace_id=user.workspace_id
    )
    if meeting is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found.",
        )
    return meeting


@router.get("", response_model=MeetingListResponse)
def list_meetings(
    search: str | None = Query(default=None),
    participant: str | None = Query(default=None),
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    sort: Literal["newest", "oldest"] = Query(default="newest"),
    scope: Literal["all", "my", "hosted", "shared"] = Query(default="all"),
    source: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> MeetingListResponse:
    start_dt = _parse_filter_date(start_date, end_of_day=False)
    end_dt = _parse_filter_date(end_date, end_of_day=True)
    if start_dt and end_dt and start_dt > end_dt:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="start_date must be before or equal to end_date.",
        )

    items, total = list_accessible_meetings(
        db,
        user_id=current_user.id,
        workspace_id=current_user.workspace_id,
        scope=scope,
        source=source,
        search=search,
        participant=participant,
        start_date=start_dt,
        end_date=end_dt,
        sort=sort,
        page=page,
        page_size=page_size,
    )
    return MeetingListResponse(
        items=[MeetingOut.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=MeetingOut, status_code=status.HTTP_201_CREATED)
def create_meeting(
    payload: MeetingCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> MeetingOut:
    meeting = create_meeting_with_transcript(
        db,
        payload,
        user_id=current_user.id,
        workspace_id=current_user.workspace_id,
    )
    return MeetingOut.model_validate(meeting)


@router.get("/{meeting_id}", response_model=MeetingOut)
def get_meeting(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> MeetingOut:
    meeting = _require_meeting(db, meeting_id, current_user)
    return MeetingOut.model_validate(meeting)


@router.patch("/{meeting_id}", response_model=MeetingOut)
def update_meeting(
    meeting_id: int,
    payload: MeetingUpdate,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> MeetingOut:
    meeting = update_meeting_metadata(
        db,
        meeting_id,
        payload,
        user_id=current_user.id,
        workspace_id=current_user.workspace_id,
    )
    return MeetingOut.model_validate(meeting)


@router.delete("/{meeting_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_meeting(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> Response:
    delete_meeting_by_id(
        db,
        meeting_id,
        user_id=current_user.id,
        workspace_id=current_user.workspace_id,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{meeting_id}/transcript", response_model=list[SegmentOut])
def get_transcript(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> list[SegmentOut]:
    _require_meeting(db, meeting_id, current_user)
    segments = get_meeting_segments(db, meeting_id)
    return [SegmentOut.model_validate(seg) for seg in segments]


@router.get("/{meeting_id}/summary", response_model=SummaryOut)
def get_summary(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> SummaryOut:
    _require_meeting(db, meeting_id, current_user)
    summary = get_meeting_summary(db, meeting_id)
    if summary is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Summary not found for this meeting.",
        )
    is_ai = not summary.overview.startswith("[Auto-extracted]")
    return SummaryOut(
        id=summary.id,
        meeting_id=summary.meeting_id,
        overview=summary.overview,
        summary=summary.summary,
        key_points=summary.key_points,
        decisions=summary.decisions,
        is_ai_generated=is_ai,
    )


@router.get("/{meeting_id}/chapters", response_model=list[ChapterOut])
def get_chapters(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> list[ChapterOut]:
    _require_meeting(db, meeting_id, current_user)
    chapters = get_meeting_chapters(db, meeting_id)
    return [ChapterOut.model_validate(ch) for ch in chapters]


@router.get("/{meeting_id}/tasks", response_model=list[TaskOut])
def get_meeting_tasks(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> list[TaskOut]:
    _require_meeting(db, meeting_id, current_user)
    rows = list_accessible_tasks(
        db,
        user_id=current_user.id,
        workspace_id=current_user.workspace_id,
        meeting_id=meeting_id,
    )
    return [TaskOut.model_validate(task) for task, _ in rows]


@router.post(
    "/{meeting_id}/tasks",
    response_model=TaskOut,
    status_code=status.HTTP_201_CREATED,
)
def add_meeting_task(
    meeting_id: int,
    payload: TaskCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> TaskOut:
    task = create_meeting_task(
        db,
        meeting_id,
        payload,
        user_id=current_user.id,
        workspace_id=current_user.workspace_id,
    )
    return TaskOut.model_validate(task)
