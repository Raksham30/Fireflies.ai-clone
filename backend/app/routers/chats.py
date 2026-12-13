from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..database import get_db
from ..dependencies import CurrentUserContext, get_current_user
from ..models import ChatCitation, ChatMessage, ChatSession, utcnow
from ..schemas.chat import (
    ChatCitationOut,
    ChatContext,
    ChatMessageCreate,
    ChatMessageOut,
    ChatSessionCreate,
    ChatSessionDetailOut,
    ChatSessionOut,
    ChatSessionUpdate,
)
from ..services.retrieval.ask_fred_service import HISTORY_WINDOW, answer_question
from ..services.retrieval.citation_validator import strip_internal_citation_tokens
from ..services.retrieval.query_processor import resolve_scoped_meeting_ids

router = APIRouter(prefix="/chats", tags=["chats"])


def _get_owned_session(
    db: Session, chat_id: int, user: CurrentUserContext
) -> ChatSession:
    session = db.scalar(
        select(ChatSession).where(
            ChatSession.id == chat_id,
            ChatSession.user_id == user.id,
            ChatSession.workspace_id == user.workspace_id,
        )
    )
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chat session not found.",
        )
    return session


def _load_messages_with_citations(
    db: Session, session_id: int, user: CurrentUserContext
) -> list[ChatMessageOut]:
    messages = list(
        db.scalars(
            select(ChatMessage)
            .where(ChatMessage.session_id == session_id)
            .order_by(ChatMessage.id.asc())
        )
    )
    if not messages:
        return []

    msg_ids = [m.id for m in messages]
    accessible_ids = set(
        resolve_scoped_meeting_ids(
            db,
            user_id=user.id,
            workspace_id=user.workspace_id,
            context=ChatContext(type="global"),
        )
    )
    citations_by_msg: dict[int, list[ChatCitationOut]] = {mid: [] for mid in msg_ids}
    for cit in db.scalars(
        select(ChatCitation).where(ChatCitation.message_id.in_(msg_ids))
    ):
        if cit.meeting_id in accessible_ids:
            citations_by_msg[cit.message_id].append(ChatCitationOut.model_validate(cit))

    return [
        ChatMessageOut(
            id=m.id,
            role=m.role,
            content=strip_internal_citation_tokens(m.content) if m.role == "assistant" else m.content,
            citations=citations_by_msg.get(m.id, []),
            suggested_questions=m.suggested_questions or [],
            created_at=m.created_at,
        )
        for m in messages
    ]


@router.get("", response_model=list[ChatSessionOut])
def list_chats(
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> list[ChatSessionOut]:
    rows = list(
        db.scalars(
            select(ChatSession)
            .where(
                ChatSession.user_id == current_user.id,
                ChatSession.workspace_id == current_user.workspace_id,
            )
            .order_by(ChatSession.updated_at.desc(), ChatSession.id.desc())
            .limit(50)
        )
    )
    return [ChatSessionOut.model_validate(r) for r in rows]


@router.post("", response_model=ChatSessionOut, status_code=status.HTTP_201_CREATED)
def create_chat(
    payload: ChatSessionCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> ChatSessionOut:
    # Verify meeting/channel access if scoped
    if payload.context.type in ("meeting", "channel"):
        scoped = resolve_scoped_meeting_ids(
            db,
            user_id=current_user.id,
            workspace_id=current_user.workspace_id,
            context=payload.context,
        )
        if payload.context.type == "meeting" and not scoped:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Meeting not found.",
            )

    session = ChatSession(
        user_id=current_user.id,
        workspace_id=current_user.workspace_id,
        title=(payload.title or "New Chat").strip() or "New Chat",
        context_type=payload.context.type,
        meeting_id=payload.context.meeting_id,
        channel_id=payload.context.channel_id,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return ChatSessionOut.model_validate(session)


@router.get("/{chat_id}", response_model=ChatSessionDetailOut)
def get_chat(
    chat_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> ChatSessionDetailOut:
    session = _get_owned_session(db, chat_id, current_user)
    messages = _load_messages_with_citations(db, session.id, current_user)
    return ChatSessionDetailOut(
        id=session.id,
        title=session.title,
        context_type=session.context_type,
        meeting_id=session.meeting_id,
        channel_id=session.channel_id,
        created_at=session.created_at,
        updated_at=session.updated_at,
        messages=messages,
    )


@router.patch("/{chat_id}", response_model=ChatSessionOut)
def rename_chat(
    chat_id: int,
    payload: ChatSessionUpdate,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> ChatSessionOut:
    session = _get_owned_session(db, chat_id, current_user)
    session.title = payload.title
    db.commit()
    db.refresh(session)
    return ChatSessionOut.model_validate(session)


@router.delete("/{chat_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_chat(
    chat_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> Response:
    session = _get_owned_session(db, chat_id, current_user)
    db.delete(session)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{chat_id}/messages", response_model=list[ChatMessageOut])
def get_messages(
    chat_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> list[ChatMessageOut]:
    _get_owned_session(db, chat_id, current_user)
    return _load_messages_with_citations(db, chat_id, current_user)


@router.post("/{chat_id}/messages", response_model=ChatMessageOut)
def send_message(
    chat_id: int,
    payload: ChatMessageCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> ChatMessageOut:
    session = _get_owned_session(db, chat_id, current_user)

    effective_context = payload.context or ChatContext(
        type=session.context_type,  # type: ignore[arg-type]
        meeting_id=session.meeting_id,
        channel_id=session.channel_id,
    )

    if effective_context.type == "meeting":
        scoped = resolve_scoped_meeting_ids(
            db,
            user_id=current_user.id,
            workspace_id=current_user.workspace_id,
            context=effective_context,
        )
        if not scoped:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Meeting not found.",
            )

    # Save user message & auto-title session if still default
    user_msg = ChatMessage(
        session_id=session.id,
        role="user",
        content=payload.message,
    )
    db.add(user_msg)
    if session.title == "New Chat":
        words = payload.message.split()
        session.title = " ".join(words[:6])[:60] + ("..." if len(words) > 6 else "")
    session.updated_at = utcnow()
    db.commit()

    prior_rows = list(
        db.scalars(
            select(ChatMessage)
            .where(ChatMessage.session_id == session.id, ChatMessage.id < user_msg.id)
            .order_by(ChatMessage.id.desc())
            .limit(HISTORY_WINDOW)
        )
    )
    history = [(m.role, m.content) for m in reversed(prior_rows)]

    result = answer_question(
        db,
        question=payload.message,
        user_id=current_user.id,
        user_name=current_user.name,
        workspace_id=current_user.workspace_id,
        context=effective_context,
        history=history,
    )

    assistant_msg = ChatMessage(
        session_id=session.id,
        role="assistant",
        content=result.answer,
        suggested_questions=result.suggested_questions,
    )
    db.add(assistant_msg)
    db.flush()

    saved_citations: list[ChatCitationOut] = []
    for cit in result.citations:
        row = ChatCitation(
            message_id=assistant_msg.id,
            meeting_id=cit.meeting_id,
            meeting_title=cit.meeting_title,
            segment_id=cit.segment_id,
            timestamp=cit.timestamp,
            speaker_name=cit.speaker_name,
            source_type=cit.source_type,
        )
        db.add(row)
        db.flush()
        saved_citations.append(ChatCitationOut.model_validate(row))

    session.updated_at = utcnow()
    db.commit()
    db.refresh(assistant_msg)

    return ChatMessageOut(
        id=assistant_msg.id,
        role="assistant",
        content=assistant_msg.content,
        citations=saved_citations,
        suggested_questions=assistant_msg.suggested_questions or [],
        created_at=assistant_msg.created_at,
    )
