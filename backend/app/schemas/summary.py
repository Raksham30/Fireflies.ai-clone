from pydantic import BaseModel, ConfigDict, Field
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


class ChapterOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    meeting_id: int
    title: str
    description: str
    start_time: int
    end_time: int
