from dataclasses import dataclass
from fastapi import Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from .database import get_db
from .models import Member, User, Workspace

DEFAULT_USER_ID = 1
DEFAULT_WORKSPACE_ID = 1


@dataclass(frozen=True)
class CurrentUserContext:
    id: int
    name: str
    email: str
    avatar_url: str | None
    role: str
    workspace_id: int
    workspace_name: str


def get_current_user(db: Session = Depends(get_db)) -> CurrentUserContext:
    """Return the simulated logged-in user (User 1 in TechNova Workspace 1)."""
    row = db.execute(
        select(User, Member, Workspace)
        .join(Member, Member.user_id == User.id)
        .join(Workspace, Workspace.id == Member.workspace_id)
        .where(
            User.id == DEFAULT_USER_ID,
            Workspace.id == DEFAULT_WORKSPACE_ID,
        )
    ).first()

    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Default workspace user not found. Ensure the database is initialized.",
        )

    user, member, workspace = row
    return CurrentUserContext(
        id=user.id,
        name=user.name,
        email=user.email,
        avatar_url=user.avatar_url,
        role=member.role,
        workspace_id=workspace.id,
        workspace_name=workspace.name,
    )
