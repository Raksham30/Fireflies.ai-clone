from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session
from ..database import get_db
from ..dependencies import CurrentUserContext, get_current_user
from ..repositories.meeting_repository import (
    get_accessible_meeting,
    get_meeting_chapters,
    get_meeting_segments,
    get_meeting_summary,
)
from ..repositories.task_repository import list_accessible_tasks
from ..services.export_service import (
    build_markdown_export,
    build_pdf_export,
    build_txt_export,
    sanitize_filename,
)

router = APIRouter(prefix="/meetings", tags=["exports"])


def _get_meeting_or_404(db: Session, meeting_id: int, user: CurrentUserContext):
    meeting = get_accessible_meeting(
        db, meeting_id, user_id=user.id, workspace_id=user.workspace_id
    )
    if meeting is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found.",
        )
    return meeting


@router.get("/{meeting_id}/export/txt")
def export_txt(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> Response:
    meeting = _get_meeting_or_404(db, meeting_id, current_user)
    segments = get_meeting_segments(db, meeting_id)
    content = build_txt_export(meeting, segments)
    filename = sanitize_filename(meeting.title, "txt")
    return Response(
        content=content.encode("utf-8"),
        media_type="text/plain; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{meeting_id}/export/markdown")
def export_markdown(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> Response:
    meeting = _get_meeting_or_404(db, meeting_id, current_user)
    summary = get_meeting_summary(db, meeting_id)
    chapters = get_meeting_chapters(db, meeting_id)
    tasks = [
        t
        for t, _ in list_accessible_tasks(
            db,
            user_id=current_user.id,
            workspace_id=current_user.workspace_id,
            meeting_id=meeting_id,
        )
    ]
    content = build_markdown_export(meeting, summary, chapters, tasks)
    filename = sanitize_filename(meeting.title, "md")
    return Response(
        content=content.encode("utf-8"),
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{meeting_id}/export/pdf")
def export_pdf(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> Response:
    meeting = _get_meeting_or_404(db, meeting_id, current_user)
    summary = get_meeting_summary(db, meeting_id)
    chapters = get_meeting_chapters(db, meeting_id)
    tasks = [
        t
        for t, _ in list_accessible_tasks(
            db,
            user_id=current_user.id,
            workspace_id=current_user.workspace_id,
            meeting_id=meeting_id,
        )
    ]
    segments = get_meeting_segments(db, meeting_id)
    pdf_bytes = build_pdf_export(meeting, summary, chapters, tasks, segments)
    filename = sanitize_filename(meeting.title, "pdf")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
