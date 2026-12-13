from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session
from ..database import get_db
from ..dependencies import CurrentUserContext, get_current_user
from ..models import (
    MeetingTag,
    Segment,
    Tag,
    TranscriptComment,
    TranscriptHighlight,
    User,
    UserFavorite,
)
from ..repositories.meeting_repository import get_accessible_meeting
from ..schemas.organization import (
    CommentCreate,
    CommentOut,
    CommentUpdate,
    HighlightCreate,
    HighlightOut,
    TagCreate,
)
from ..services.retrieval.search_index import index_meeting

router = APIRouter(tags=["annotations"])


def _require_accessible_meeting(
    db: Session, meeting_id: int, user: CurrentUserContext
):
    meeting = get_accessible_meeting(
        db, meeting_id, user_id=user.id, workspace_id=user.workspace_id
    )
    if meeting is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found.",
        )
    return meeting


def _require_segment_in_meeting(
    db: Session, meeting_id: int, segment_id: int
) -> Segment:
    seg = db.scalar(
        select(Segment).where(
            Segment.id == segment_id,
            Segment.meeting_id == meeting_id,
        )
    )
    if seg is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transcript segment not found in this meeting.",
        )
    return seg


# ---------------- FAVORITES ----------------


@router.post("/meetings/{meeting_id}/favorite")
def favorite_meeting(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> dict[str, bool]:
    _require_accessible_meeting(db, meeting_id, current_user)
    existing = db.scalar(
        select(UserFavorite).where(
            UserFavorite.user_id == current_user.id,
            UserFavorite.meeting_id == meeting_id,
        )
    )
    if existing is None:
        db.add(UserFavorite(user_id=current_user.id, meeting_id=meeting_id))
        db.commit()
    return {"is_favorite": True}


@router.delete("/meetings/{meeting_id}/favorite")
def unfavorite_meeting(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> dict[str, bool]:
    _require_accessible_meeting(db, meeting_id, current_user)
    db.execute(
        delete(UserFavorite).where(
            UserFavorite.user_id == current_user.id,
            UserFavorite.meeting_id == meeting_id,
        )
    )
    db.commit()
    return {"is_favorite": False}


# ---------------- TAGS ----------------


@router.get("/tags", response_model=list[str])
def list_workspace_tags(
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> list[str]:
    return list(
        db.scalars(
            select(Tag.name)
            .where(Tag.workspace_id == current_user.workspace_id)
            .order_by(Tag.name.asc())
        )
    )


@router.post("/meetings/{meeting_id}/tags", response_model=list[str])
def add_meeting_tag(
    meeting_id: int,
    payload: TagCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> list[str]:
    _require_accessible_meeting(db, meeting_id, current_user)
    lower = payload.name.lower()
    tag = db.scalar(
        select(Tag).where(
            Tag.workspace_id == current_user.workspace_id,
            Tag.name_lower == lower,
        )
    )
    if tag is None:
        tag = Tag(
            workspace_id=current_user.workspace_id,
            name=payload.name,
            name_lower=lower,
        )
        db.add(tag)
        db.flush()

    link = db.scalar(
        select(MeetingTag).where(
            MeetingTag.meeting_id == meeting_id,
            MeetingTag.tag_id == tag.id,
        )
    )
    if link is None:
        db.add(MeetingTag(meeting_id=meeting_id, tag_id=tag.id))
        db.flush()
        index_meeting(db, meeting_id)
        db.commit()

    return list(
        db.scalars(
            select(Tag.name)
            .join(MeetingTag, MeetingTag.tag_id == Tag.id)
            .where(MeetingTag.meeting_id == meeting_id)
            .order_by(Tag.name.asc())
        )
    )


@router.delete("/meetings/{meeting_id}/tags/{tag_name}", response_model=list[str])
def remove_meeting_tag(
    meeting_id: int,
    tag_name: str,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> list[str]:
    _require_accessible_meeting(db, meeting_id, current_user)
    tag = db.scalar(
        select(Tag).where(
            Tag.workspace_id == current_user.workspace_id,
            Tag.name_lower == tag_name.strip().lower(),
        )
    )
    if tag is not None:
        db.execute(
            delete(MeetingTag).where(
                MeetingTag.meeting_id == meeting_id,
                MeetingTag.tag_id == tag.id,
            )
        )
        db.flush()
        index_meeting(db, meeting_id)
        db.commit()

    return list(
        db.scalars(
            select(Tag.name)
            .join(MeetingTag, MeetingTag.tag_id == Tag.id)
            .where(MeetingTag.meeting_id == meeting_id)
            .order_by(Tag.name.asc())
        )
    )


# ---------------- HIGHLIGHTS ----------------


@router.get("/meetings/{meeting_id}/highlights", response_model=list[HighlightOut])
def list_highlights(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> list[HighlightOut]:
    _require_accessible_meeting(db, meeting_id, current_user)
    rows = list(
        db.scalars(
            select(TranscriptHighlight)
            .where(
                TranscriptHighlight.meeting_id == meeting_id,
                TranscriptHighlight.user_id == current_user.id,
            )
            .order_by(TranscriptHighlight.id.asc())
        )
    )
    return [HighlightOut.model_validate(r) for r in rows]


@router.post("/meetings/{meeting_id}/highlights", response_model=HighlightOut)
def upsert_highlight(
    meeting_id: int,
    payload: HighlightCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> HighlightOut:
    _require_accessible_meeting(db, meeting_id, current_user)
    _require_segment_in_meeting(db, meeting_id, payload.segment_id)

    hl = db.scalar(
        select(TranscriptHighlight).where(
            TranscriptHighlight.segment_id == payload.segment_id,
            TranscriptHighlight.user_id == current_user.id,
        )
    )
    if hl is None:
        hl = TranscriptHighlight(
            meeting_id=meeting_id,
            segment_id=payload.segment_id,
            user_id=current_user.id,
            color=payload.color,
        )
        db.add(hl)
    else:
        hl.color = payload.color

    db.commit()
    db.refresh(hl)
    return HighlightOut.model_validate(hl)


@router.delete(
    "/meetings/{meeting_id}/highlights/{segment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_highlight(
    meeting_id: int,
    segment_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> Response:
    _require_accessible_meeting(db, meeting_id, current_user)
    db.execute(
        delete(TranscriptHighlight).where(
            TranscriptHighlight.meeting_id == meeting_id,
            TranscriptHighlight.segment_id == segment_id,
            TranscriptHighlight.user_id == current_user.id,
        )
    )
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------- COMMENTS ----------------


@router.get("/meetings/{meeting_id}/comments", response_model=list[CommentOut])
def list_comments(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> list[CommentOut]:
    _require_accessible_meeting(db, meeting_id, current_user)
    rows = db.execute(
        select(TranscriptComment, User.name)
        .join(User, User.id == TranscriptComment.user_id)
        .where(TranscriptComment.meeting_id == meeting_id)
        .order_by(TranscriptComment.created_at.asc(), TranscriptComment.id.asc())
    ).all()
    return [
        CommentOut(
            id=c.id,
            meeting_id=c.meeting_id,
            segment_id=c.segment_id,
            user_id=c.user_id,
            author_name=author_name,
            content=c.content,
            created_at=c.created_at,
            updated_at=c.updated_at,
        )
        for c, author_name in rows
    ]


@router.post(
    "/meetings/{meeting_id}/comments",
    response_model=CommentOut,
    status_code=status.HTTP_201_CREATED,
)
def create_comment(
    meeting_id: int,
    payload: CommentCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> CommentOut:
    _require_accessible_meeting(db, meeting_id, current_user)
    _require_segment_in_meeting(db, meeting_id, payload.segment_id)

    comment = TranscriptComment(
        meeting_id=meeting_id,
        segment_id=payload.segment_id,
        user_id=current_user.id,
        content=payload.content,
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return CommentOut(
        id=comment.id,
        meeting_id=comment.meeting_id,
        segment_id=comment.segment_id,
        user_id=comment.user_id,
        author_name=current_user.name,
        content=comment.content,
        created_at=comment.created_at,
        updated_at=comment.updated_at,
    )


@router.patch(
    "/meetings/{meeting_id}/comments/{comment_id}",
    response_model=CommentOut,
)
def update_comment(
    meeting_id: int,
    comment_id: int,
    payload: CommentUpdate,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> CommentOut:
    _require_accessible_meeting(db, meeting_id, current_user)
    comment = db.scalar(
        select(TranscriptComment).where(
            TranscriptComment.id == comment_id,
            TranscriptComment.meeting_id == meeting_id,
        )
    )
    if comment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Comment not found.",
        )
    if comment.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the comment author can edit this comment.",
        )
    comment.content = payload.content
    db.commit()
    db.refresh(comment)
    return CommentOut(
        id=comment.id,
        meeting_id=comment.meeting_id,
        segment_id=comment.segment_id,
        user_id=comment.user_id,
        author_name=current_user.name,
        content=comment.content,
        created_at=comment.created_at,
        updated_at=comment.updated_at,
    )


@router.delete(
    "/meetings/{meeting_id}/comments/{comment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_comment(
    meeting_id: int,
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> Response:
    _require_accessible_meeting(db, meeting_id, current_user)
    comment = db.scalar(
        select(TranscriptComment).where(
            TranscriptComment.id == comment_id,
            TranscriptComment.meeting_id == meeting_id,
        )
    )
    if comment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Comment not found.",
        )
    if comment.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the comment author can delete this comment.",
        )
    db.delete(comment)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
