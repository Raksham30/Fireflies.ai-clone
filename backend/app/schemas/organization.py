from pydantic import BaseModel, ConfigDict, Field, field_validator
from .common import UTCDatetime


class ChannelCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    description: str = Field(default="", max_length=255)
    color: str = Field(default="#713BEB", max_length=20)

    @field_validator("name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        cleaned = " ".join(v.split()).strip()
        if not cleaned:
            raise ValueError("Channel name cannot be empty.")
        return cleaned


class ChannelUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=255)
    color: str | None = Field(default=None, max_length=20)

    @field_validator("name")
    @classmethod
    def clean_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = " ".join(v.split()).strip()
        if not cleaned:
            raise ValueError("Channel name cannot be empty.")
        return cleaned


class ChannelOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str
    color: str
    meeting_count: int = 0
    created_at: UTCDatetime
    updated_at: UTCDatetime


class ChannelMeetingAdd(BaseModel):
    meeting_id: int


class TagCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=50)

    @field_validator("name")
    @classmethod
    def clean_tag(cls, v: str) -> str:
        cleaned = " ".join(v.split()).strip()
        if not cleaned:
            raise ValueError("Tag name cannot be empty.")
        return cleaned


class HighlightCreate(BaseModel):
    segment_id: int
    color: str = Field(default="yellow", pattern="^(yellow|purple|green|blue|rose)$")


class HighlightOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    meeting_id: int
    segment_id: int
    user_id: int
    color: str
    created_at: UTCDatetime


class CommentCreate(BaseModel):
    segment_id: int
    content: str = Field(..., min_length=1, max_length=1500)

    @field_validator("content")
    @classmethod
    def clean_content(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Comment cannot be empty.")
        return cleaned


class CommentUpdate(BaseModel):
    content: str = Field(..., min_length=1, max_length=1500)

    @field_validator("content")
    @classmethod
    def clean_content(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Comment cannot be empty.")
        return cleaned


class CommentOut(BaseModel):
    id: int
    meeting_id: int
    segment_id: int
    user_id: int
    author_name: str
    content: str
    created_at: UTCDatetime
    updated_at: UTCDatetime


class SearchResultItem(BaseModel):
    meeting_id: int
    meeting_title: str
    meeting_date: UTCDatetime
    source_type: str
    source_id: int | None = None
    segment_id: int | None = None
    timestamp: int | None = None
    speaker_name: str | None = None
    snippet: str


class SearchResponse(BaseModel):
    query: str
    total: int
    items: list[SearchResultItem]
