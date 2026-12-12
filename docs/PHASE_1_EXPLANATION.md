# Phase 1 Implementation Guide & Interview Explanation

This document explains how the Fireflies.ai Phase 1 application works end-to-end in plain, interview-ready language.

---

## 1. How a Request Travels from Frontend to Backend

1. **UI Component** (e.g., `MeetingsPage` or `MeetingDetailPage`) calls a **TanStack Query hook** (`useMeetings`, `useCreateMeeting`, `useUpdateTask`).
2. The hook calls a **service function** (`meetingService.list()`, `taskService.update()`) in `frontend/src/services/`.
3. The service calls `apiFetch()` in `api-client.ts`, which sends an HTTP request to `NEXT_PUBLIC_API_BASE_URL` (`http://localhost:8000/api`) and normalizes FastAPI `422` / `403` / `404` errors into a typed `ApiError`.
4. **FastAPI Router** (`routers/meetings.py`, `routers/tasks.py`, `routers/users.py`) validates query parameters and JSON bodies using **Pydantic schemas**, resolves `get_current_user` and `get_db` via dependency injection, and delegates to the **Service** or **Repository** layer.
5. **Repository / Service** executes parameterized **SQLAlchemy 2.0** queries against **SQLite** (`backend/data/fireflies.db`), commits or rolls back transactions, and returns ORM objects serialized via Pydantic `response_model`.

---

## 2. Why SQLAlchemy 2.0 + SQLite?

- **SQLite** provides zero-config, single-file ACID persistence (`backend/data/fireflies.db`) with foreign key constraints enabled on every connection (`PRAGMA foreign_keys=ON`).
- **SQLAlchemy 2.0** gives us typed `Mapped[...]` models, automatic connection/session lifecycle management (`with SessionLocal() as session`), parameterized queries (preventing SQL injection), and `selectinload()` to prevent N+1 queries when loading participants.

---

## 3. Database Tables & Relationships

- `users` ↔ `workspaces` via `workspace_members` (composite primary key `(workspace_id, user_id)`).
- `meetings` references `(workspace_id, host_id)` in `workspace_members` so only a workspace member can host a meeting.
- `meetings` ↔ `participants` via `meeting_participants` (many-to-many attendance).
- `meeting_access` grants explicit read access to private meetings for non-host users.
- `transcript_segments`, `chapters`, `summaries`, and `action_items` all have `FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE`, so deleting a meeting cleanly removes all child data.

---

## 4. How Meeting Visibility Works

Every read endpoint uses `visible_meetings(scope, user_id, workspace_id)` from `backend/app/library.py`:
- **hosted**: `Meeting.host_id == user_id`
- **shared**: `EXISTS` row in `meeting_access` for `(meeting_id, user_id)`
- **my**: `hosted OR shared`
- **all**: `my OR Meeting.visibility == 'workspace'`

Private meetings hosted by another user without a `meeting_access` row are invisible on list, detail, transcript, summary, chapter, and task endpoints (returning `404`). Metadata edits (`PATCH`) and deletion (`DELETE`) are additionally restricted to `meeting.host_id == current_user.id` (`403` otherwise).

---

## 5. How a Transcript Becomes Database Records

In `backend/app/services/transcript_parser.py`:
1. Each non-empty line is checked for optional timestamps (`[MM:SS]`, `MM:SS`, `[HH:MM:SS]`, `HH:MM:SS`) and optional speaker labels (`Speaker: text`).
2. Negative timestamps or out-of-order timestamps raise `TranscriptParseError` (`422`).
3. Missing timestamps are estimated from word count (`max(4, round(words / 2.4))` seconds).
4. Each segment's `end_time` is set to the next segment's `start_time` (forming half-open `[start_time, end_time)` intervals), and the final segment's duration is estimated from its word count.
5. Inside `create_meeting_with_transcript()`, the meeting, participants, segments, deterministic summary, chapters, and extracted action items are inserted and committed in **one atomic transaction**. If any step fails, `db.rollback()` leaves the database clean.

---

## 6. How Phase 1 Summaries, Chapters, and Action Items Are Generated

`DeterministicSummaryService` (`backend/app/services/summary_service.py`) implements a `SummaryGenerator` protocol so Groq can replace it in Phase 2:
- **Overview & Summary**: Selects representative sentences across the transcript and prefixes overview with `[Auto-extracted]`.
- **Decisions**: Matches explicit decision phrases (`agreed`, `decided to`, `let's use`, `approved`).
- **Action Items**: Matches commitment phrases (`I will`, `I'll`, `We need to`, `Please complete`, `Action item:`, `TODO:`) and assigns the speaking participant without inventing commitments.
- **Chapters**: Divides segments into up to 3 chronological sections aligned with segment timestamps.

---

## 7. Simulated Player Synchronization & Binary Search

- **Accurate Clock (`usePlayer`)**: Stores `currentTime` in seconds and drives playback with `requestAnimationFrame` + `performance.now()`. Using elapsed wall-clock delta multiplied by `playbackRate` (`0.5x`–`2x`) avoids `setInterval` timer drift.
- **Why Binary Search (`O(log n)`)**: Transcript segments are sorted by `start_time` and form non-overlapping `[start_time, end_time)` intervals. On every playback frame, `findActiveSegmentIndex()` performs a binary search in `O(log n)` time instead of scanning `O(n)` segments.
- **Bidirectional Sync**: Clicking a transcript row or chapter calls `player.seek(start_time)`; moving the player slider updates `currentTime`, which updates `activeSegmentIndex` and smoothly scrolls the active row into view (unless the user manually scrolled, in which case a **"Return to current position"** button appears).

---

## 8. State Management & Task Synchronization

TanStack Query (`@tanstack/react-query`) manages all server state. Both **Meeting Detail** (`useMeetingTasks(meetingId)`) and **Task Manager** (`useAllTasks(status)`) share the `["tasks", ...]` query key prefix. Any task mutation (`useCreateTask`, `useUpdateTask`, `useDeleteTask`) calls `queryClient.invalidateQueries({ queryKey: ["tasks"] })`, keeping both views immediately synchronized with SQLite.

---

## 9. Algorithmic Complexity Summary

- **Active segment lookup**: `O(log S)` where `S` is the number of transcript segments.
- **Transcript parsing & summary extraction**: `O(L)` linear in the number of transcript lines/characters.
- **Meeting search & filtering**: Database-side `EXISTS` subqueries + indexed `meetings(workspace_id, meeting_date)` with `LIMIT/OFFSET` pagination.

---

## 10. Potential Interview Questions & Answers

- **Q: Why use `EXISTS` instead of `JOIN` when searching transcript segments?**  
  A: A `JOIN` against `transcript_segments` would return duplicate meeting rows when multiple segments match the query. `EXISTS` checks if at least one matching segment exists and returns each meeting once, keeping `COUNT(*)` and pagination exact.
- **Q: How do you prevent timer drift in the simulated player?**  
  A: Instead of adding a fixed `100ms` per `setInterval` tick, we measure `now - lastTick` using `performance.now()` inside `requestAnimationFrame`, multiply by `playbackRate`, and clamp to `[0, duration]`.
- **Q: How do you keep Meeting Detail and Task Manager in sync?**  
  A: SQLite is the single source of truth. Both pages read from FastAPI via TanStack Query and invalidate the shared `["tasks"]` cache key on every mutation.
