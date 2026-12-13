"""Builds bounded RAG context blocks and a source lookup map for citation validation."""

from dataclasses import dataclass
from sqlalchemy import select
from sqlalchemy.orm import Session
from ...models import Meeting, Segment
from .search_index import search_fts


@dataclass(frozen=True)
class RetrievedSource:
    source_id: str
    meeting_id: int
    meeting_title: str
    segment_id: int | None
    timestamp: int | None
    speaker_name: str | None
    source_type: str
    text: str


def _fmt_ts(seconds: int | None) -> str:
    if seconds is None:
        return "00:00"
    mins, secs = divmod(max(0, seconds), 60)
    hours, mins = divmod(mins, 60)
    if hours > 0:
        return f"{hours:02d}:{mins:02d}:{secs:02d}"
    return f"{mins:02d}:{secs:02d}"


def retrieve_context_sources(
    db: Session,
    *,
    question: str,
    scoped_meeting_ids: list[int],
    max_passages: int = 16,
) -> tuple[str, dict[str, RetrievedSource]]:
    """Retrieve ranked transcript/summary passages and build [SOURCE_k] blocks."""
    if not scoped_meeting_ids:
        return "", {}

    meetings_by_id = {
        m.id: m
        for m in db.scalars(select(Meeting).where(Meeting.id.in_(scoped_meeting_ids)))
    }

    sources: list[RetrievedSource] = []
    seen_keys: set[tuple[int, str, int | None]] = set()

    # For a single meeting, if total segments <= 45, include the whole transcript cleanly
    if len(scoped_meeting_ids) == 1:
        mid = scoped_meeting_ids[0]
        segs = list(
            db.scalars(
                select(Segment)
                .where(Segment.meeting_id == mid)
                .order_by(Segment.start_time.asc())
            )
        )
        if 0 < len(segs) <= 45:
            m = meetings_by_id.get(mid)
            title = m.title if m else f"Meeting {mid}"
            for idx, seg in enumerate(segs, 1):
                sid = f"SOURCE_{idx}"
                sources.append(
                    RetrievedSource(
                        source_id=sid,
                        meeting_id=mid,
                        meeting_title=title,
                        segment_id=seg.id,
                        timestamp=seg.start_time,
                        speaker_name=seg.speaker_name,
                        source_type="transcript",
                        text=seg.text,
                    )
                )
            return _format_blocks(sources), {s.source_id: s for s in sources}

    # Otherwise use FTS5 BM25 ranking across scoped meetings
    hits = search_fts(
        db,
        question,
        accessible_meeting_ids=scoped_meeting_ids,
        limit=max_passages,
    )

    for hit in hits:
        key = (hit.meeting_id, hit.source_type, hit.segment_id or hit.source_id)
        if key in seen_keys:
            continue
        seen_keys.add(key)
        m = meetings_by_id.get(hit.meeting_id)
        if m is None:
            continue
        sid = f"SOURCE_{len(sources) + 1}"
        sources.append(
            RetrievedSource(
                source_id=sid,
                meeting_id=hit.meeting_id,
                meeting_title=m.title,
                segment_id=hit.segment_id,
                timestamp=hit.timestamp,
                speaker_name=hit.speaker_name,
                source_type=hit.source_type,
                text=hit.text,
            )
        )
        if len(sources) >= max_passages:
            break

    return _format_blocks(sources), {s.source_id: s for s in sources}


def _format_blocks(sources: list[RetrievedSource]) -> str:
    blocks: list[str] = []
    for src in sources:
        lines = [
            f"[{src.source_id}]",
            f"Meeting ID: {src.meeting_id}",
            f"Meeting: {src.meeting_title}",
            f"Type: {src.source_type}",
        ]
        if src.segment_id is not None:
            lines.append(f"Segment ID: {src.segment_id}")
        if src.speaker_name:
            lines.append(f"Speaker: {src.speaker_name}")
        if src.timestamp is not None:
            lines.append(f"Timestamp: {_fmt_ts(src.timestamp)}")
        lines.append(f"Text: {src.text}")
        blocks.append("\n".join(lines))
    return "\n\n".join(blocks)
