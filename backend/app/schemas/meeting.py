from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator
from .common import UTCDatetime


class ParticipantOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str | None = None
    avatar_url: str | None = None


class MeetingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    host_id: int
    workspace_id: int
    meeting_date: UTCDatetime
    duration_seconds: int
    source: str
    visibility: str
    ai_status: str = "completed"
    ai_provider: str | None = None
    ai_model: str | None = None
    ai_processed_at: UTCDatetime | None = None
    is_favorite: bool = False
    tags: list[str] = Field(default_factory=list)
    channel_ids: list[int] = Field(default_factory=list)
    participants: list[ParticipantOut] = Field(default_factory=list)


class MeetingListResponse(BaseModel):
    items: list[MeetingOut]
    total: int
    page: int
    page_size: int


class MeetingCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    meeting_date: UTCDatetime
    participants: list[str] = Field(default_factory=list)
    raw_transcript: str = Field(..., min_length=1)
    format: Literal["txt", "vtt", "json"] = "txt"
    source: str = Field(default="upload", min_length=1, max_length=50)
    visibility: Literal["private", "workspace"] = "private"

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Meeting title cannot be empty.")
        return cleaned

    @field_validator("raw_transcript")
    @classmethod
    def validate_transcript(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Transcript content cannot be empty.")
        return value

    @field_validator("participants")
    @classmethod
    def clean_participants(cls, value: list[str]) -> list[str]:
        seen: set[str] = set()
        cleaned: list[str] = []
        for item in value:
            name = " ".join(item.split()).strip()
            if name and name.lower() not in seen:
                seen.add(name.lower())
                cleaned.append(name)
        return cleaned

    @field_validator("source")
    @classmethod
    def clean_source(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not cleaned:
            raise ValueError("Meeting source cannot be empty.")
        return cleaned


class MeetingUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    meeting_date: UTCDatetime | None = None
    participants: list[str] | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Meeting title cannot be empty.")
        return cleaned

    @field_validator("participants")
    @classmethod
    def clean_participants(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        seen: set[str] = set()
        cleaned: list[str] = []
        for item in value:
            name = " ".join(item.split()).strip()
            if name and name.lower() not in seen:
                seen.add(name.lower())
                cleaned.append(name)
        return cleaned
