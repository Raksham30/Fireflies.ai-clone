from dataclasses import dataclass
import re
from typing import Protocol
from .transcript_parser import ParsedSegment


@dataclass(frozen=True)
class GeneratedChapter:
    title: str
    description: str
    start_time: int
    end_time: int


@dataclass(frozen=True)
class GeneratedTask:
    title: str
    assignee_name: str | None


@dataclass(frozen=True)
class GeneratedNotes:
    overview: str
    summary: str
    key_points: list[str]
    decisions: list[str]
    chapters: list[GeneratedChapter]
    action_items: list[GeneratedTask]


class SummaryGenerator(Protocol):
    """Service interface so Phase 2 can swap in Groq LLM generation cleanly."""

    def generate(self, title: str, segments: list[ParsedSegment]) -> GeneratedNotes: ...


_ACTION_PATTERNS = [
    re.compile(r"\b(?:i will|i'll|i am going to)\s+([^.?!]+)", re.IGNORECASE),
    re.compile(r"\b(?:we need to|let's finish|let us finish)\s+([^.?!]+)", re.IGNORECASE),
    re.compile(r"\b(?:please complete|action item:|todo:)\s*([^.?!]+)", re.IGNORECASE),
]

_DECISION_PATTERNS = [
    re.compile(r"\b(?:we decided|agreed|let's use|we will use|decided to|approved)\b", re.IGNORECASE),
]


def _clean_sentence(text: str) -> str:
    cleaned = " ".join(text.split()).strip()
    if cleaned and cleaned[-1] not in ".!?":
        cleaned += "."
    return cleaned


class DeterministicSummaryService:
    """Phase 1 deterministic summary, chapter, and action-item extractor (no external AI)."""

    def generate(self, title: str, segments: list[ParsedSegment]) -> GeneratedNotes:
        if not segments:
            return GeneratedNotes(
                overview=f"Automated Phase 1 notes for {title}.",
                summary="No transcript segments were available.",
                key_points=[],
                decisions=[],
                chapters=[],
                action_items=[],
            )

        # Collect candidate sentences from segments
        sentences: list[tuple[str, str]] = []
        for seg in segments:
            parts = re.split(r"(?<=[.!?])\s+", seg.text.strip())
            for part in parts:
                cleaned = part.strip()
                if len(cleaned.split()) >= 4:
                    sentences.append((seg.speaker_name, cleaned))

        if not sentences:
            sentences = [(segments[0].speaker_name, segments[0].text.strip())]

        overview_raw = sentences[0][1]
        overview = (
            f"[Auto-extracted] {_clean_sentence(overview_raw)}"
        )

        # Pick up to 4 representative sentences across the meeting for the summary
        step = max(1, len(sentences) // 4)
        selected = [sentences[i][1] for i in range(0, len(sentences), step)][:4]
        summary_text = " ".join(_clean_sentence(s) for s in selected)

        key_points = [
            _clean_sentence(s).rstrip(".")
            for _, s in sentences[:5]
        ]

        decisions = [
            _clean_sentence(s).rstrip(".")
            for _, s in sentences
            if any(p.search(s) for p in _DECISION_PATTERNS)
        ][:4]

        # Extract explicit action items without inventing commitments
        action_items: list[GeneratedTask] = []
        seen_tasks: set[str] = set()
        for seg in segments:
            for pattern in _ACTION_PATTERNS:
                for match in pattern.finditer(seg.text):
                    raw_task = match.group(1).strip(" .,:;-")
                    if len(raw_task.split()) < 2:
                        continue
                    formatted = raw_task[0].upper() + raw_task[1:]
                    key = formatted.lower()
                    if key not in seen_tasks:
                        seen_tasks.add(key)
                        action_items.append(
                            GeneratedTask(
                                title=formatted,
                                assignee_name=seg.speaker_name,
                            )
                        )

        # Divide transcript into up to 3 logical chapters aligned with segment boundaries
        num_chapters = min(3, len(segments))
        chapters: list[GeneratedChapter] = []
        for idx in range(num_chapters):
            start_idx = idx * len(segments) // num_chapters
            end_idx = (idx + 1) * len(segments) // num_chapters
            first_seg = segments[start_idx]
            last_seg = segments[end_idx - 1]
            words = first_seg.text.split()
            topic_snippet = " ".join(words[:5]).rstrip(".,!?:;")
            chapter_title = (
                "Opening & Context"
                if idx == 0
                else ("Next Steps & Wrap-up" if idx == num_chapters - 1 else f"Discussion: {topic_snippet}")
            )
            chapters.append(
                GeneratedChapter(
                    title=chapter_title,
                    description=_clean_sentence(first_seg.text),
                    start_time=first_seg.start_time,
                    end_time=last_seg.end_time,
                )
            )

        return GeneratedNotes(
            overview=overview,
            summary=summary_text,
            key_points=key_points,
            decisions=decisions,
            chapters=chapters,
            action_items=action_items,
        )


default_summary_service = DeterministicSummaryService()
