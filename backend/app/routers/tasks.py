from typing import Literal
from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session
from ..database import get_db
from ..dependencies import CurrentUserContext, get_current_user
from ..repositories.task_repository import list_accessible_tasks
from ..schemas.task import TaskOut, TaskUpdate, TaskWithMeetingOut
from ..services.task_service import delete_task_by_id, update_task_by_id

router = APIRouter(prefix="/tasks", tags=["tasks"])


@router.get("", response_model=list[TaskWithMeetingOut])
def list_tasks(
    status_filter: Literal["all", "pending", "completed"] = Query(
        default="all", alias="status"
    ),
    meeting_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> list[TaskWithMeetingOut]:
    rows = list_accessible_tasks(
        db,
        user_id=current_user.id,
        workspace_id=current_user.workspace_id,
        status_filter=status_filter,
        meeting_id=meeting_id,
    )
    return [
        TaskWithMeetingOut(
            id=task.id,
            meeting_id=task.meeting_id,
            meeting_title=meeting_title,
            title=task.title,
            assignee_name=task.assignee_name,
            due_date=task.due_date,
            is_completed=task.is_completed,
            created_at=task.created_at,
        )
        for task, meeting_title in rows
    ]


@router.patch("/{task_id}", response_model=TaskOut)
def update_task(
    task_id: int,
    payload: TaskUpdate,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> TaskOut:
    task = update_task_by_id(
        db,
        task_id,
        payload,
        user_id=current_user.id,
        workspace_id=current_user.workspace_id,
    )
    return TaskOut.model_validate(task)


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> Response:
    delete_task_by_id(
        db,
        task_id,
        user_id=current_user.id,
        workspace_id=current_user.workspace_id,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
