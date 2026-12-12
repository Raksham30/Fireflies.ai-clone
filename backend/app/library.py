from sqlalchemy import select, or_
from .models import Access, Meeting, Member


def visible_meetings(scope="all", user_id=1, workspace_id=1):
    member = (
        select(Member.user_id)
        .where(Member.workspace_id == workspace_id, Member.user_id == user_id)
        .exists()
    )
    hosted = Meeting.host_id == user_id
    shared = (
        select(Access.user_id)
        .where(Access.meeting_id == Meeting.id, Access.user_id == user_id)
        .exists()
    )
    mine = or_(hosted, shared)
    scopes = {
        "all": or_(mine, Meeting.visibility == "workspace"),
        "my": mine,
        "hosted": hosted,
        "shared": shared,
    }
    return select(Meeting).where(
        member, Meeting.workspace_id == workspace_id, scopes[scope]
    )
