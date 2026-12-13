from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator
from .common import UTCDatetime

ContextType = Literal[
    "global",
    "my",
    "hosted",
    "shared",
    "uploads",
    "meeting",
    "channel",
]


class ChatContext(BaseModel):
    type: ContextType = "global"
    meeting_id: int | None = None
    channel_id: int | None = None


class ChatSessionCreate(BaseModel):
    title: str | None = Field(default=None, max_length=120)
    context: ChatContext = Field(default_factory=ChatContext)


class ChatSessionUpdate(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)

    @field_validator("title")
    @classmethod
    def clean_title(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Chat title cannot be empty.")
        return cleaned


class ChatCitationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int | None = None
    meeting_id: int
    meeting_title: str
    segment_id: int | None = None
    timestamp: int | None = None
    speaker_name: str | None = None
    source_type: str = "transcript"


class ChatMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    role: Literal["user", "assistant"]
    content: str
    citations: list[ChatCitationOut] = Field(default_factory=list)
    suggested_questions: list[str] = Field(default_factory=list)
    created_at: UTCDatetime


class ChatSessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    context_type: str
    meeting_id: int | None = None
    channel_id: int | None = None
    created_at: UTCDatetime
    updated_at: UTCDatetime


class ChatSessionDetailOut(ChatSessionOut):
    messages: list[ChatMessageOut] = Field(default_factory=list)


class ChatMessageCreate(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    context: ChatContext | None = None

    @field_validator("message")
    @classmethod
    def clean_message(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Message cannot be empty.")
        return cleaned
