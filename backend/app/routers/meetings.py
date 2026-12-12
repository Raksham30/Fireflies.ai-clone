from datetime import date, datetime, time, timezone
from typing import Literal
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session, sessionmaker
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
from ..schemas.ai import AIRegenerateRequest, AIStatusResponse, EvidenceItem
from ..schemas.meeting import (
    MeetingCreate,
    MeetingListResponse,
    MeetingOut,
    MeetingUpdate,
)
from ..schemas.summary import ChapterOut, SummaryOut
from ..schemas.task import TaskCreate, TaskOut
from ..schemas.transcript import SegmentOut
from ..services.ai import is_meeting_processing, process_meeting_intelligence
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
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> MeetingOut:
    meeting = create_meeting_with_transcript(
        db,
        payload,
        user_id=current_user.id,
        workspace_id=current_user.workspace_id,
    )
    sf = sessionmaker(db.get_bind(), expire_on_commit=False)
    background_tasks.add_task(
        process_meeting_intelligence,
        meeting.id,
        session_factory=sf,
        is_regeneration=False,
        extract_action_items=True,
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


_ERROR_MESSAGES = {
    "missing_api_key": "AI service is not configured; using automated extraction.",
    "invalid_api_key": "AI credentials could not be verified; using automated extraction.",
    "rate_limited": "AI service is temporarily busy; please try regenerating shortly.",
    "timeout": "AI request timed out; please try regenerating shortly.",
    "connection_error": "Could not reach AI service; using automated extraction.",
    "transcript_too_long": "Transcript exceeded AI token budget; using automated extraction.",
    "ai_disabled": "AI processing is disabled; using automated extraction.",
    "regeneration_failed": "Could not refresh AI notes right now; previous notes were kept.",
}


def _to_evidence_list(raw: list[dict] | None) -> list[EvidenceItem]:
    if not raw:
        return []
    return [EvidenceItem.model_validate(item) for item in raw]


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
    gen_source = getattr(summary, "generation_source", "deterministic")
    is_ai = gen_source == "groq"
    return SummaryOut(
        id=summary.id,
        meeting_id=summary.meeting_id,
        overview=summary.overview,
        summary=summary.summary,
        key_points=summary.key_points,
        decisions=summary.decisions,
        is_ai_generated=is_ai,
        generation_source=gen_source,
        key_points_evidence=_to_evidence_list(summary.key_points_evidence),
        decisions_evidence=_to_evidence_list(summary.decisions_evidence),
        topics=summary.topics or [],
        open_questions=_to_evidence_list(summary.open_questions),
    )


@router.get("/{meeting_id}/ai/status", response_model=AIStatusResponse)
def get_ai_status(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> AIStatusResponse:
    meeting = _require_meeting(db, meeting_id, current_user)
    is_host = meeting.host_id == current_user.id
    active = is_meeting_processing(meeting.id) or meeting.ai_status in (
        "pending",
        "processing",
    )
    err_msg = (
        _ERROR_MESSAGES.get(meeting.ai_error_code, "AI processing fell back to automated notes.")
        if meeting.ai_error_code
        else None
    )
    return AIStatusResponse(
        meeting_id=meeting.id,
        status=meeting.ai_status,
        provider=meeting.ai_provider,
        model=meeting.ai_model,
        processed_at=meeting.ai_processed_at,
        can_regenerate=is_host and not active,
        error_message=err_msg,
    )


@router.post("/{meeting_id}/ai/regenerate", response_model=AIStatusResponse)
def regenerate_ai_notes(
    meeting_id: int,
    payload: AIRegenerateRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> AIStatusResponse:
    meeting = _require_meeting(db, meeting_id, current_user)
    if meeting.host_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the meeting host can regenerate AI notes.",
        )
    if is_meeting_processing(meeting.id) or meeting.ai_status == "processing":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="AI notes are already being generated for this meeting.",
        )

    meeting.ai_status = "processing"
    meeting.ai_error_code = None
    db.commit()

    sf = sessionmaker(db.get_bind(), expire_on_commit=False)
    background_tasks.add_task(
        process_meeting_intelligence,
        meeting.id,
        session_factory=sf,
        is_regeneration=True,
        extract_action_items=payload.extract_action_items,
    )
    return AIStatusResponse(
        meeting_id=meeting.id,
        status="processing",
        provider=meeting.ai_provider,
        model=meeting.ai_model,
        processed_at=meeting.ai_processed_at,
        can_regenerate=False,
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
