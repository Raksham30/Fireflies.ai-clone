from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, field_validator
from .ai import EvidenceItem


class SummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    meeting_id: int
    overview: str
    summary: str
    key_points: list[str]
    decisions: list[str]
    is_ai_generated: bool = False
    generation_source: str = "deterministic"
    key_points_evidence: list[EvidenceItem] = Field(default_factory=list)
    decisions_evidence: list[EvidenceItem] = Field(default_factory=list)
    topics: list[str] = Field(default_factory=list)
    open_questions: list[EvidenceItem] = Field(default_factory=list)
    is_manually_edited: bool = False
    edited_at: datetime | None = None
    edited_by: int | None = None
    ai_notes_outdated: bool = False


class SummaryEvidenceUpdate(BaseModel):
    text: str = Field(..., min_length=1, max_length=1000)
    source_segment_id: int | None = None

    @field_validator("text")
    @classmethod
    def validate_text(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Item text cannot be empty or whitespace.")
        return cleaned


class SummaryUpdate(BaseModel):
    overview: str | None = Field(default=None, max_length=5000)
    summary: str | None = Field(default=None, max_length=20000)
    key_points: list[str | SummaryEvidenceUpdate] | None = None
    decisions: list[str | SummaryEvidenceUpdate] | None = None
    topics: list[str] | None = None
    open_questions: list[str | SummaryEvidenceUpdate] | None = None

    @field_validator("overview", "summary")
    @classmethod
    def validate_non_empty_if_provided(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be empty or whitespace.")
        return cleaned

    @field_validator("topics")
    @classmethod
    def validate_topics(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        cleaned: list[str] = []
        seen: set[str] = set()
        for item in v:
            t = item.strip()
            if not t:
                continue
            key = t.lower()
            if key not in seen:
                seen.add(key)
                cleaned.append(t[:80])
        return cleaned


class ChapterOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    meeting_id: int
    title: str
    description: str
    start_time: int
    end_time: int
