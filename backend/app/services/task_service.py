from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from ..models import Task
from ..repositories.meeting_repository import get_accessible_meeting
from ..repositories.task_repository import get_accessible_task
from ..schemas.task import TaskCreate, TaskUpdate
from .retrieval.search_index import index_meeting


def create_meeting_task(
    db: Session,
    meeting_id: int,
    payload: TaskCreate,
    *,
    user_id: int,
    workspace_id: int,
) -> Task:
    meeting = get_accessible_meeting(
        db, meeting_id, user_id=user_id, workspace_id=workspace_id
    )
    if meeting is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found.",
        )

    task = Task(
        meeting_id=meeting.id,
        title=payload.title,
        assignee_name=payload.assignee_name,
        due_date=payload.due_date,
        is_completed=False,
        generation_source="manual",
        is_user_modified=False,
    )
    db.add(task)
    db.flush()
    index_meeting(db, meeting.id)
    db.commit()
    db.refresh(task)
    return task


def update_task_by_id(
    db: Session,
    task_id: int,
    payload: TaskUpdate,
    *,
    user_id: int,
    workspace_id: int,
) -> Task:
    task = get_accessible_task(
        db, task_id, user_id=user_id, workspace_id=workspace_id
    )
    if task is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found.",
        )

    data = payload.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(task, key, value)
    task.is_user_modified = True

    db.flush()
    index_meeting(db, task.meeting_id)
    db.commit()
    db.refresh(task)
    return task


def delete_task_by_id(
    db: Session,
    task_id: int,
    *,
    user_id: int,
    workspace_id: int,
) -> None:
    task = get_accessible_task(
        db, task_id, user_id=user_id, workspace_id=workspace_id
    )
    if task is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found.",
        )

    mid = task.meeting_id
    db.delete(task)
    db.flush()
    index_meeting(db, mid)
    db.commit()
