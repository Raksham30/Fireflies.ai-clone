"""All timestamps are UTC. Transcript and chapter intervals are [start, end) seconds."""

from datetime import datetime, timezone, date
from sqlalchemy import (
    ForeignKey,
    CheckConstraint,
    Index,
    JSON,
    UniqueConstraint,
    ForeignKeyConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]
    email: Mapped[str] = mapped_column(unique=True)
    avatar_url: Mapped[str | None]


class Workspace(Base):
    __tablename__ = "workspaces"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]


class Member(Base):
    __tablename__ = "workspace_members"
    workspace_id: Mapped[int] = mapped_column(
        ForeignKey("workspaces.id"), primary_key=True
    )
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    role: Mapped[str] = mapped_column(default="member")
    __table_args__ = (CheckConstraint("role IN ('admin','member')"),)


class Participant(Base):
    __tablename__ = "participants"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), unique=True)
    name: Mapped[str]
    email: Mapped[str | None]
    avatar_url: Mapped[str | None]


class Meeting(Base):
    __tablename__ = "meetings"
    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str]
    workspace_id: Mapped[int]
    host_id: Mapped[int]
    meeting_date: Mapped[datetime]
    duration_seconds: Mapped[int]
    visibility: Mapped[str] = mapped_column(default="private")
    source: Mapped[str] = mapped_column(default="upload")
    ai_status: Mapped[str] = mapped_column(default="completed")
    ai_provider: Mapped[str | None] = mapped_column(default=None)
    ai_model: Mapped[str | None] = mapped_column(default=None)
    ai_processed_at: Mapped[datetime | None] = mapped_column(default=None)
    ai_error_code: Mapped[str | None] = mapped_column(default=None)
    ai_notes_outdated: Mapped[bool] = mapped_column(default=False)
    transcript_updated_at: Mapped[datetime | None] = mapped_column(default=None)
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(default=utcnow, onupdate=utcnow)
    participants: Mapped[list[Participant]] = relationship(
        secondary="meeting_participants", passive_deletes=True
    )
    __table_args__ = (
        ForeignKeyConstraint(
            ["workspace_id", "host_id"],
            ["workspace_members.workspace_id", "workspace_members.user_id"],
        ),
        CheckConstraint("visibility IN ('private','workspace')"),
        CheckConstraint("length(trim(title))>0 AND duration_seconds>0"),
        Index("recent_meetings", "workspace_id", "meeting_date"),
        {"sqlite_autoincrement": True},
    )


def parent_key(primary=False):
    return mapped_column(
        ForeignKey("meetings.id", ondelete="CASCADE"), primary_key=primary
    )


class Attendance(Base):
    __tablename__ = "meeting_participants"
    meeting_id: Mapped[int] = parent_key(True)
    participant_id: Mapped[int] = mapped_column(
        ForeignKey("participants.id"), primary_key=True
    )


class Access(Base):
    __tablename__ = "meeting_access"
    meeting_id: Mapped[int] = parent_key(True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)


class TimedRow:
    id: Mapped[int] = mapped_column(primary_key=True)
    meeting_id: Mapped[int] = parent_key()
    start_time: Mapped[int]
    end_time: Mapped[int]


def timing_rules():
    return UniqueConstraint("meeting_id", "start_time"), CheckConstraint(
        "start_time>=0 AND end_time>start_time"
    )


class Segment(TimedRow, Base):
    __tablename__ = "transcript_segments"
    speaker_name: Mapped[str]
    text: Mapped[str]
    is_edited: Mapped[bool] = mapped_column(default=False)
    edited_at: Mapped[datetime | None] = mapped_column(default=None)
    edited_by: Mapped[int | None] = mapped_column(default=None)
    __table_args__ = timing_rules()


class Chapter(TimedRow, Base):
    __tablename__ = "chapters"
    title: Mapped[str]
    description: Mapped[str]
    __table_args__ = timing_rules()


class Summary(Base):
    __tablename__ = "summaries"
    id: Mapped[int] = mapped_column(primary_key=True)
    meeting_id: Mapped[int] = mapped_column(
        ForeignKey("meetings.id", ondelete="CASCADE"), unique=True
    )
    overview: Mapped[str]
    summary: Mapped[str]
    key_points: Mapped[list[str]] = mapped_column(JSON)
    decisions: Mapped[list[str]] = mapped_column(JSON)
    generation_source: Mapped[str] = mapped_column(default="deterministic")
    key_points_evidence: Mapped[list[dict] | None] = mapped_column(JSON, default=None)
    decisions_evidence: Mapped[list[dict] | None] = mapped_column(JSON, default=None)
    topics: Mapped[list[str] | None] = mapped_column(JSON, default=None)
    open_questions: Mapped[list[dict] | None] = mapped_column(JSON, default=None)
    is_manually_edited: Mapped[bool] = mapped_column(default=False)
    edited_at: Mapped[datetime | None] = mapped_column(default=None)
    edited_by: Mapped[int | None] = mapped_column(default=None)


class Task(Base):
    __tablename__ = "action_items"
    id: Mapped[int] = mapped_column(primary_key=True)
    meeting_id: Mapped[int] = parent_key()
    title: Mapped[str]
    assignee_name: Mapped[str | None]
    due_date: Mapped[date | None]
    is_completed: Mapped[bool] = mapped_column(default=False)
    generation_source: Mapped[str] = mapped_column(default="manual")
    source_segment_id: Mapped[int | None] = mapped_column(default=None)
    is_user_modified: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    __table_args__ = (
        Index("meeting_tasks", "meeting_id", "is_completed"),
        CheckConstraint("length(trim(title))>0"),
    )


class Channel(Base):
    __tablename__ = "channels"
    id: Mapped[int] = mapped_column(primary_key=True)
    workspace_id: Mapped[int] = mapped_column(ForeignKey("workspaces.id"))
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    name: Mapped[str]
    description: Mapped[str] = mapped_column(default="")
    color: Mapped[str] = mapped_column(default="#713BEB")
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(default=utcnow, onupdate=utcnow)
    __table_args__ = (
        UniqueConstraint("workspace_id", "name"),
        CheckConstraint("length(trim(name))>0"),
    )


class MeetingChannel(Base):
    __tablename__ = "meeting_channels"
    meeting_id: Mapped[int] = parent_key(True)
    channel_id: Mapped[int] = mapped_column(
        ForeignKey("channels.id", ondelete="CASCADE"), primary_key=True
    )


class UserFavorite(Base):
    __tablename__ = "user_favorites"
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    meeting_id: Mapped[int] = parent_key(True)
    created_at: Mapped[datetime] = mapped_column(default=utcnow)


class Tag(Base):
    __tablename__ = "tags"
    id: Mapped[int] = mapped_column(primary_key=True)
    workspace_id: Mapped[int] = mapped_column(ForeignKey("workspaces.id"))
    name: Mapped[str]
    name_lower: Mapped[str]
    __table_args__ = (
        UniqueConstraint("workspace_id", "name_lower"),
        CheckConstraint("length(trim(name))>0"),
    )


class MeetingTag(Base):
    __tablename__ = "meeting_tags"
    meeting_id: Mapped[int] = parent_key(True)
    tag_id: Mapped[int] = mapped_column(
        ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True
    )


class TranscriptHighlight(Base):
    __tablename__ = "transcript_highlights"
    id: Mapped[int] = mapped_column(primary_key=True)
    meeting_id: Mapped[int] = parent_key()
    segment_id: Mapped[int] = mapped_column(
        ForeignKey("transcript_segments.id", ondelete="CASCADE")
    )
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    color: Mapped[str] = mapped_column(default="yellow")
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    __table_args__ = (
        UniqueConstraint("segment_id", "user_id"),
        Index("meeting_highlights_idx", "meeting_id", "user_id"),
    )


class TranscriptComment(Base):
    __tablename__ = "transcript_comments"
    id: Mapped[int] = mapped_column(primary_key=True)
    meeting_id: Mapped[int] = parent_key()
    segment_id: Mapped[int] = mapped_column(
        ForeignKey("transcript_segments.id", ondelete="CASCADE")
    )
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    content: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(default=utcnow, onupdate=utcnow)
    __table_args__ = (
        Index("meeting_comments_idx", "meeting_id", "segment_id"),
        CheckConstraint("length(trim(content))>0"),
    )


class ChatSession(Base):
    __tablename__ = "chat_sessions"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    workspace_id: Mapped[int] = mapped_column(ForeignKey("workspaces.id"))
    title: Mapped[str] = mapped_column(default="New Chat")
    context_type: Mapped[str] = mapped_column(default="global")
    meeting_id: Mapped[int | None] = mapped_column(
        ForeignKey("meetings.id", ondelete="SET NULL"), default=None
    )
    channel_id: Mapped[int | None] = mapped_column(
        ForeignKey("channels.id", ondelete="SET NULL"), default=None
    )
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(default=utcnow, onupdate=utcnow)
    __table_args__ = (
        Index("user_chats_idx", "user_id", "workspace_id", "updated_at"),
    )


class ChatMessage(Base):
    __tablename__ = "chat_messages"
    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(
        ForeignKey("chat_sessions.id", ondelete="CASCADE")
    )
    role: Mapped[str]
    content: Mapped[str]
    suggested_questions: Mapped[list[str] | None] = mapped_column(JSON, default=None)
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    __table_args__ = (
        CheckConstraint("role IN ('user','assistant')"),
        Index("session_messages_idx", "session_id", "id"),
    )


class ChatCitation(Base):
    __tablename__ = "chat_citations"
    id: Mapped[int] = mapped_column(primary_key=True)
    message_id: Mapped[int] = mapped_column(
        ForeignKey("chat_messages.id", ondelete="CASCADE")
    )
    meeting_id: Mapped[int] = parent_key()
    meeting_title: Mapped[str]
    segment_id: Mapped[int | None] = mapped_column(default=None)
    timestamp: Mapped[int | None] = mapped_column(default=None)
    speaker_name: Mapped[str | None] = mapped_column(default=None)
    source_type: Mapped[str] = mapped_column(default="transcript")
