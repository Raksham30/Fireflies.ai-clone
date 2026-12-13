"""Shared SQLite FTS5 search index with BM25 ranking and SQL fallback."""

from dataclasses import dataclass
import re
from sqlalchemy import Engine, select, text
from sqlalchemy.orm import Session, selectinload
from ...models import (
    Channel,
    Chapter,
    Meeting,
    MeetingChannel,
    MeetingTag,
    Segment,
    Summary,
    Tag,
    Task,
)


@dataclass(frozen=True)
class SearchHit:
    meeting_id: int
    source_type: str
    source_id: int | None
    segment_id: int | None
    timestamp: int | None
    speaker_name: str | None
    text: str
    snippet: str
    score: float


_TOKEN_RE = re.compile(r"[A-Za-z0-9_]+")


def is_fts5_available(bind: Engine) -> bool:
    try:
        with bind.connect() as conn:
            row = conn.execute(
                text("SELECT sqlite_compileoption_used('ENABLE_FTS5')")
            ).scalar()
            return bool(row)
    except Exception:
        return False


def ensure_fts5(bind: Engine) -> bool:
    if not is_fts5_available(bind):
        return False
    with bind.begin() as conn:
        conn.execute(
            text(
                """
                CREATE VIRTUAL TABLE IF NOT EXISTS search_index USING fts5(
                    meeting_id UNINDEXED,
                    source_type UNINDEXED,
                    source_id UNINDEXED,
                    segment_id UNINDEXED,
                    timestamp UNINDEXED,
                    speaker_name,
                    searchable_text
                )
                """
            )
        )
    return True


def sanitize_fts_query(raw: str) -> str:
    """Convert arbitrary user text into a safe FTS5 query without syntax errors."""
    tokens = _TOKEN_RE.findall(raw.strip())
    if not tokens:
        return ""
    # Use prefix matching on each sanitized alphanumeric token
    return " AND ".join(f'"{tok}"*' for tok in tokens[:10])


def remove_meeting_from_index(db: Session, meeting_id: int) -> None:
    try:
        exists = db.execute(
            text("SELECT 1 FROM search_index WHERE meeting_id = :mid LIMIT 1"),
            {"mid": str(meeting_id)},
        ).first()
        if exists:
            db.execute(
                text("DELETE FROM search_index WHERE meeting_id = :mid"),
                {"mid": str(meeting_id)},
            )
    except Exception:
        pass


def index_meeting(db: Session, meeting_id: int) -> None:
    """Re-index a single meeting's searchable content in SQLite FTS5."""
    if not is_fts5_available(db.get_bind()):
        return

    remove_meeting_from_index(db, meeting_id)

    meeting = db.scalar(
        select(Meeting)
        .where(Meeting.id == meeting_id)
        .options(selectinload(Meeting.participants))
    )
    if meeting is None:
        return

    rows: list[dict] = []

    def add_row(
        source_type: str,
        searchable_text: str,
        *,
        source_id: int | None = None,
        segment_id: int | None = None,
        timestamp: int | None = None,
        speaker_name: str = "",
    ) -> None:
        cleaned = " ".join(searchable_text.split()).strip()
        if not cleaned:
            return
        rows.append(
            {
                "meeting_id": str(meeting_id),
                "source_type": source_type,
                "source_id": str(source_id) if source_id is not None else "",
                "segment_id": str(segment_id) if segment_id is not None else "",
                "timestamp": str(timestamp) if timestamp is not None else "",
                "speaker_name": speaker_name,
                "searchable_text": cleaned,
            }
        )

    add_row("title", meeting.title, source_id=meeting.id)
    if meeting.participants:
        add_row(
            "participant",
            ", ".join(p.name for p in meeting.participants),
            source_id=meeting.id,
        )

    segments = list(
        db.scalars(
            select(Segment)
            .where(Segment.meeting_id == meeting_id)
            .order_by(Segment.start_time.asc())
        )
    )
    for seg in segments:
        add_row(
            "transcript",
            seg.text,
            source_id=seg.id,
            segment_id=seg.id,
            timestamp=seg.start_time,
            speaker_name=seg.speaker_name,
        )

    summary = db.scalar(select(Summary).where(Summary.meeting_id == meeting_id))
    if summary:
        kp_text = " ".join(summary.key_points or [])
        add_row(
            "summary",
            f"{summary.overview} {summary.summary} {kp_text}",
            source_id=summary.id,
        )
        for dec in summary.decisions or []:
            add_row("decision", dec, source_id=summary.id)

    for ch in db.scalars(select(Chapter).where(Chapter.meeting_id == meeting_id)):
        add_row(
            "chapter",
            f"{ch.title} {ch.description}",
            source_id=ch.id,
            timestamp=ch.start_time,
        )

    for task in db.scalars(select(Task).where(Task.meeting_id == meeting_id)):
        assignee = f" ({task.assignee_name})" if task.assignee_name else ""
        add_row(
            "action_item",
            f"{task.title}{assignee}",
            source_id=task.id,
            segment_id=task.source_segment_id,
            speaker_name=task.assignee_name or "",
        )

    channel_names = list(
        db.scalars(
            select(Channel.name)
            .join(MeetingChannel, MeetingChannel.channel_id == Channel.id)
            .where(MeetingChannel.meeting_id == meeting_id)
        )
    )
    if channel_names:
        add_row("channel", ", ".join(channel_names), source_id=meeting_id)

    tag_names = list(
        db.scalars(
            select(Tag.name)
            .join(MeetingTag, MeetingTag.tag_id == Tag.id)
            .where(MeetingTag.meeting_id == meeting_id)
        )
    )
    if tag_names:
        add_row("tag", ", ".join(tag_names), source_id=meeting_id)

    if rows:
        stmt = text(
            """
            INSERT INTO search_index (
                meeting_id, source_type, source_id, segment_id, timestamp, speaker_name, searchable_text
            ) VALUES (
                :meeting_id, :source_type, :source_id, :segment_id, :timestamp, :speaker_name, :searchable_text
            )
            """
        )
        for row in rows:
            db.execute(stmt, row)
        db.execute(text("INSERT INTO search_index(search_index) VALUES('optimize')"))


def rebuild_search_index(db: Session) -> int:
    if not is_fts5_available(db.get_bind()):
        return 0
    count = db.execute(text("SELECT COUNT(*) FROM search_index")).scalar() or 0
    if count > 0:
        db.execute(text("DELETE FROM search_index"))
    meeting_ids = list(db.scalars(select(Meeting.id)))
    for mid in meeting_ids:
        index_meeting(db, mid)
    return len(meeting_ids)


def backfill_search_index_if_empty(db: Session) -> None:
    if not is_fts5_available(db.get_bind()):
        return
    count = db.execute(text("SELECT COUNT(*) FROM search_index")).scalar() or 0
    if count == 0:
        rebuild_search_index(db)


def _to_int_or_none(val: str | int | None) -> int | None:
    if val is None or val == "":
        return None
    try:
        return int(val)
    except (TypeError, ValueError):
        return None


def search_fts(
    db: Session,
    query: str,
    *,
    accessible_meeting_ids: list[int],
    source_types: list[str] | None = None,
    limit: int = 30,
) -> list[SearchHit]:
    """Search across accessible meetings using FTS5 BM25 ranking with SQL ILIKE fallback."""
    if not accessible_meeting_ids or not query.strip():
        return []

    fts_query = sanitize_fts_query(query)
    if not fts_query:
        return []

    if is_fts5_available(db.get_bind()):
        id_params = {f"m{i}": str(mid) for i, mid in enumerate(accessible_meeting_ids)}
        id_placeholders = ", ".join(f":m{i}" for i in range(len(accessible_meeting_ids)))

        type_clause = ""
        params: dict[str, object] = {
            **id_params,
            "q": fts_query,
            "lim": limit,
        }
        if source_types:
            t_placeholders = ", ".join(f":t{i}" for i in range(len(source_types)))
            for i, st in enumerate(source_types):
                params[f"t{i}"] = st
            type_clause = f"AND source_type IN ({t_placeholders})"

        sql = text(
            f"""
            SELECT
                meeting_id,
                source_type,
                source_id,
                segment_id,
                timestamp,
                speaker_name,
                searchable_text,
                snippet(search_index, 6, '<<', '>>', '...', 24) AS snip,
                bm25(search_index) AS rank
            FROM search_index
            WHERE search_index MATCH :q
              AND meeting_id IN ({id_placeholders})
              {type_clause}
            ORDER BY rank ASC
            LIMIT :lim
            """
        )
        try:
            rows = db.execute(sql, params).all()
            return [
                SearchHit(
                    meeting_id=int(r.meeting_id),
                    source_type=r.source_type,
                    source_id=_to_int_or_none(r.source_id),
                    segment_id=_to_int_or_none(r.segment_id),
                    timestamp=_to_int_or_none(r.timestamp),
                    speaker_name=r.speaker_name or None,
                    text=r.searchable_text,
                    snippet=r.snip or r.searchable_text[:160],
                    score=float(r.rank),
                )
                for r in rows
            ]
        except Exception:
            pass

    # Fallback: parameterized SQL ILIKE search across segments and titles
    term = f"%{query.strip()}%"
    hits: list[SearchHit] = []
    if not source_types or "title" in source_types:
        for m in db.scalars(
            select(Meeting).where(
                Meeting.id.in_(accessible_meeting_ids),
                Meeting.title.ilike(term),
            )
        ):
            hits.append(
                SearchHit(
                    meeting_id=m.id,
                    source_type="title",
                    source_id=m.id,
                    segment_id=None,
                    timestamp=None,
                    speaker_name=None,
                    text=m.title,
                    snippet=m.title,
                    score=0.0,
                )
            )
    if not source_types or "transcript" in source_types:
        for seg in db.scalars(
            select(Segment)
            .where(
                Segment.meeting_id.in_(accessible_meeting_ids),
                Segment.text.ilike(term),
            )
            .limit(limit)
        ):
            hits.append(
                SearchHit(
                    meeting_id=seg.meeting_id,
                    source_type="transcript",
                    source_id=seg.id,
                    segment_id=seg.id,
                    timestamp=seg.start_time,
                    speaker_name=seg.speaker_name,
                    text=seg.text,
                    snippet=seg.text[:160],
                    score=0.0,
                )
            )
    return hits[:limit]
