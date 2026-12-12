from sqlalchemy import select
from sqlalchemy.orm import Session
from ..library import visible_meetings
from ..models import Meeting, Task


def list_accessible_tasks(
    db: Session,
    *,
    user_id: int,
    workspace_id: int,
    status_filter: str = "all",
    meeting_id: int | None = None,
) -> list[tuple[Task, str]]:
    """List tasks across meetings visible to the current user."""
    accessible_ids = visible_meetings(
        scope="all", user_id=user_id, workspace_id=workspace_id
    ).with_only_columns(Meeting.id)

    query = (
        select(Task, Meeting.title)
        .join(Meeting, Meeting.id == Task.meeting_id)
        .where(Task.meeting_id.in_(accessible_ids))
    )

    if meeting_id is not None:
        query = query.where(Task.meeting_id == meeting_id)

    if status_filter == "pending":
        query = query.where(Task.is_completed.is_(False))
    elif status_filter == "completed":
        query = query.where(Task.is_completed.is_(True))

    query = query.order_by(Task.is_completed.asc(), Task.created_at.desc(), Task.id.desc())
    return list(db.execute(query).all())


def get_accessible_task(
    db: Session,
    task_id: int,
    *,
    user_id: int,
    workspace_id: int,
) -> Task | None:
    """Fetch a single task only if its parent meeting is visible to the current user."""
    accessible_ids = visible_meetings(
        scope="all", user_id=user_id, workspace_id=workspace_id
    ).with_only_columns(Meeting.id)

    return db.scalar(
        select(Task).where(Task.id == task_id, Task.meeting_id.in_(accessible_ids))
    )
