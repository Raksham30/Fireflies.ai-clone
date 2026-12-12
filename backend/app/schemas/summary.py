from pydantic import BaseModel, ConfigDict


class SummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    meeting_id: int
    overview: str
    summary: str
    key_points: list[str]
    decisions: list[str]
    is_ai_generated: bool = False


class ChapterOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    meeting_id: int
    title: str
    description: str
    start_time: int
    end_time: int
