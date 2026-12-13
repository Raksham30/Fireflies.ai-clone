# Phase 2C — Global Search, Channels, Favorites, Tags & Annotations

This guide explains how workspace organization, full-text search, and transcript annotations work in Phase 2C.

---

## 1. Global Search (`Ctrl+K` / `Cmd+K`)

- Reuses the shared **SQLite FTS5** `search_index` virtual table across meeting titles, participants, transcript segments, summaries, decisions, chapters, action items, channels, and tags.
- `sanitize_fts_query()` strips punctuation and FTS5 operators (`"`, `*`, `(`, `)`) and converts user input into safe prefix tokens (`"token"*`), preventing FTS syntax errors.
- Meeting visibility (`visible_meetings`) is applied **before** `LIMIT`, ensuring inaccessible private meetings never appear in search results or snippets.

---

## 2. Search Index Synchronization

To prevent stale search results:
- Creating, editing, or deleting a meeting updates or removes its rows in `search_index`.
- Creating, editing, or deleting a task re-indexes the parent meeting.
- Adding/removing tags or channel associations re-indexes the meeting.
- AI regeneration re-indexes the updated summary, decisions, chapters, and tasks.

---

## 3. Many-to-Many Relationships & Annotations

- **Channels (`channels` + `meeting_channels`)**: Composite primary key `(meeting_id, channel_id)` prevents duplicate links. Deleting a channel cascades only to `meeting_channels`—never deleting the meetings themselves. Adding a meeting to a channel checks `visible_meetings` and never grants unauthorized read access.
- **Favorites (`user_favorites`)**: Per-user `(user_id, meeting_id)` table so starring a meeting is personal rather than global.
- **Tags (`tags` + `meeting_tags`)**: Uses `name_lower` unique constraint per workspace to prevent duplicate tags with different casing (`"Onboarding"` vs `"onboarding"`).
- **Transcript Highlights (`transcript_highlights`)**: Per-user `(segment_id, user_id)` color highlight, visually distinct from active playback and search highlights.
- **Transcript Comments (`transcript_comments`)**: Validates `segment.meeting_id == meeting_id` on creation and restricts edit/delete to `comment.user_id == current_user.id`.
