"""Non-destructive SQLite schema migrations for Phase 2A AI metadata."""

from sqlalchemy import Engine, text


_MIGRATIONS: dict[str, list[tuple[str, str]]] = {
    "meetings": [
        ("ai_status", "TEXT NOT NULL DEFAULT 'completed'"),
        ("ai_provider", "TEXT"),
        ("ai_model", "TEXT"),
        ("ai_processed_at", "DATETIME"),
        ("ai_error_code", "TEXT"),
    ],
    "summaries": [
        ("generation_source", "TEXT NOT NULL DEFAULT 'deterministic'"),
        ("key_points_evidence", "JSON"),
        ("decisions_evidence", "JSON"),
        ("topics", "JSON"),
        ("open_questions", "JSON"),
    ],
    "action_items": [
        ("generation_source", "TEXT NOT NULL DEFAULT 'manual'"),
        ("source_segment_id", "INTEGER"),
        ("is_user_modified", "BOOLEAN NOT NULL DEFAULT 0"),
    ],
}


def migrate_db(bind: Engine) -> None:
    """Add Phase 2A columns to existing SQLite tables without dropping or resetting data."""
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
