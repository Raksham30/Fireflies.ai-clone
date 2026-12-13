from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, field_validator


class SegmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    meeting_id: int
    speaker_name: str
    start_time: int
    end_time: int
    text: str
    is_edited: bool = False
    edited_at: datetime | None = None
    edited_by: int | None = None


class SegmentUpdate(BaseModel):
    speaker_name: str = Field(..., min_length=1, max_length=120)
    text: str = Field(..., min_length=1, max_length=10000)
    apply_to_all_matching_speaker: bool = False

    @field_validator("speaker_name")
    @classmethod
    def validate_speaker_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Speaker name cannot be empty or whitespace.")
        return cleaned

    @field_validator("text")
    @classmethod
    def validate_text(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Transcript text cannot be empty or whitespace.")
        return cleaned
