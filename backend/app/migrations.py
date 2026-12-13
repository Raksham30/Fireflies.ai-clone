"""Non-destructive SQLite schema migrations for Phase 2A AI metadata."""

from sqlalchemy import Engine, text


_MIGRATIONS: dict[str, list[tuple[str, str]]] = {
    "meetings": [
        ("ai_status", "TEXT NOT NULL DEFAULT 'completed'"),
        ("ai_provider", "TEXT"),
        ("ai_model", "TEXT"),
        ("ai_processed_at", "DATETIME"),
        ("ai_error_code", "TEXT"),
        ("ai_notes_outdated", "BOOLEAN NOT NULL DEFAULT 0"),
        ("transcript_updated_at", "DATETIME"),
    ],
    "transcript_segments": [
        ("is_edited", "BOOLEAN NOT NULL DEFAULT 0"),
        ("edited_at", "DATETIME"),
        ("edited_by", "INTEGER"),
    ],
    "summaries": [
        ("generation_source", "TEXT NOT NULL DEFAULT 'deterministic'"),
        ("key_points_evidence", "JSON"),
        ("decisions_evidence", "JSON"),
        ("topics", "JSON"),
        ("open_questions", "JSON"),
        ("is_manually_edited", "BOOLEAN NOT NULL DEFAULT 0"),
        ("edited_at", "DATETIME"),
        ("edited_by", "INTEGER"),
    ],
    "action_items": [
        ("generation_source", "TEXT NOT NULL DEFAULT 'manual'"),
        ("source_segment_id", "INTEGER"),
        ("is_user_modified", "BOOLEAN NOT NULL DEFAULT 0"),
    ],
}


def migrate_db(bind: Engine) -> None:
    """Add Phase 2A/2B/2C tables and columns to SQLite without dropping or resetting data."""
    from sqlalchemy.orm import Session
    from .models import Base
    from .services.retrieval.search_index import backfill_search_index_if_empty, ensure_fts5

    Base.metadata.create_all(bind)
    with bind.begin() as conn:
        existing_tables = {
            row[0]
            for row in conn.execute(
                text("SELECT name FROM sqlite_master WHERE type='table'")
            )
        }
        for table, columns in _MIGRATIONS.items():
            if table not in existing_tables:
                continue
            existing_cols = {
                row[1] for row in conn.execute(text(f"PRAGMA table_info({table})"))
            }
            for col_name, col_ddl in columns:
                if col_name not in existing_cols:
                    conn.execute(
                        text(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_ddl}")
                    )

    if ensure_fts5(bind):
        with Session(bind) as db, db.begin():
            backfill_search_index_if_empty(db)
