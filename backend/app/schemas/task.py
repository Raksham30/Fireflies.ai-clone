from datetime import date
from pydantic import BaseModel, ConfigDict, Field, field_validator
from .common import UTCDatetime


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    meeting_id: int
    title: str
    assignee_name: str | None = None
    due_date: date | None = None
    is_completed: bool
    generation_source: str = "manual"
    source_segment_id: int | None = None
    is_user_modified: bool = False
    created_at: UTCDatetime


class TaskWithMeetingOut(TaskOut):
    meeting_title: str


class TaskCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=500)
    assignee_name: str | None = Field(default=None, max_length=120)
    due_date: date | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Task title cannot be empty.")
        return cleaned

    @field_validator("assignee_name")
    @classmethod
    def clean_assignee(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=500)
    assignee_name: str | None = Field(default=None, max_length=120)
    due_date: date | None = None
    is_completed: bool | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Task title cannot be empty.")
        return cleaned

    @field_validator("assignee_name")
    @classmethod
    def clean_assignee(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None
