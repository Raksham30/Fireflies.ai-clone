from pydantic import BaseModel, Field
from .common import UTCDatetime


class EvidenceItem(BaseModel):
    text: str
    source_segment_id: int | None = None
    timestamp: int | None = None


class AIKeyPoint(BaseModel):
    text: str = Field(..., min_length=1)
    source_segment_id: int | None = None


class AIDecision(BaseModel):
    text: str = Field(..., min_length=1)
    source_segment_id: int | None = None


class AIActionItem(BaseModel):
    title: str = Field(..., min_length=1)
    assignee_name: str | None = None
    due_date: str | None = None
    source_segment_id: int | None = None


class AIChapter(BaseModel):
    title: str = Field(..., min_length=1)
    description: str = Field(default="")
    start_segment_id: int
    end_segment_id: int


class AIOpenQuestion(BaseModel):
    text: str = Field(..., min_length=1)
    source_segment_id: int | None = None


class AIMeetingIntelligenceOutput(BaseModel):
    overview: str = Field(..., min_length=1)
    summary: str = Field(..., min_length=1)
    key_points: list[AIKeyPoint] = Field(default_factory=list)
    decisions: list[AIDecision] = Field(default_factory=list)
    action_items: list[AIActionItem] = Field(default_factory=list)
    chapters: list[AIChapter] = Field(default_factory=list)
    topics: list[str] = Field(default_factory=list)
    open_questions: list[AIOpenQuestion] = Field(default_factory=list)


class AIStatusResponse(BaseModel):
    meeting_id: int
    status: str
    provider: str | None = None
    model: str | None = None
    processed_at: UTCDatetime | None = None
    can_regenerate: bool = True
    error_message: str | None = None


class AIRegenerateRequest(BaseModel):
    extract_action_items: bool = False
