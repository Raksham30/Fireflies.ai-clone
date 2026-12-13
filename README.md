# Fireflies.ai Clone — TechNova Meeting Workspace (Phase 1)

A full-stack meeting transcription, recap, and action-item workspace built with **Next.js (App Router, TypeScript, Tailwind CSS, TanStack Query)** and **FastAPI (Python 3.12, SQLAlchemy 2.0, SQLite)**.

---

## Phase 1 Implemented Features

- **Fireflies Dark Application Shell**: Fixed 62px primary icon rail (`#0D0D0D`), dynamic secondary sidebar (`#101010`), dismissible promotional banner, top navigation bar with free meetings counter, notifications, and purple **Capture** dropdown.
- **Home, Daily Brief, Meeting Prep, Integrations & Settings**: Matches the Fireflies dark UI, including `"How can I help you today?"` composer, four integration cards (with functional **Upload recording** trigger), Daily Brief empty state, and Meeting Prep empty state.
- **Meetings Library (`/meetings`)**:
  - Database-backed scopes: **My Meetings**, **All Meetings**, **Hosted by me**, **Shared with me**, and **Uploads**.
  - Combined server-side search (title, participant name, transcript text), participant filter, date range filter, and newest/oldest sorting with debounced requests and pagination.
  - Collapsible right-side **Ask Fred** panel with **My action items** shortcut.
- **Capture & Meeting Creation**:
  - `.txt` file upload (drag-and-drop or browse via browser File API), pasted transcript, or manual entry.
  - Deterministic backend transcript parser supporting `[MM:SS] Speaker: text`, `MM:SS Speaker: text`, `[HH:MM:SS] Speaker: text`, `Speaker: text`, and plain text.
  - Atomic single-transaction creation of meeting, participants, transcript segments, deterministic summary/key points/decisions, chapters, and extracted action items.
- **Meeting Detail Workspace (`/meetings/[meetingId]`)**:
  - **Simulated Media Player**: Play/pause, seek bar, ±10s skip, replay, and speed selector (`0.5x`–`2x`) driven by `performance.now()` + `requestAnimationFrame`.
  - **Interactive Transcript**: Speaker avatars/colors, clickable timestamps, binary-search (`O(log n)`) active segment highlighting, auto-scroll with manual scroll pause & return-to-position, and case-insensitive search with match navigation.
  - **Notes, Chapters & Action Items**: Persisted summary, clickable chapters that seek playback, and full CRUD for meeting action items.
- **Task Manager (`/tasks`)**: Centralized task list across all accessible meetings, synchronized with Meeting Detail via shared TanStack Query keys.

---

## Technology Stack

- **Frontend**: Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, TanStack Query, React Hook Form + Zod, Lucide React, Sonner, date-fns.
- **Backend**: FastAPI, Uvicorn, Pydantic v2, SQLAlchemy 2.0, SQLite.

---

## Project Structure

```text
Fireflies/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI app, CORS, health, router mounting
│   │   ├── database.py              # SQLite engine, PRAGMA foreign_keys=ON, SessionLocal
│   │   ├── models.py                # SQLAlchemy 2.0 ORM models
│   │   ├── library.py               # visible_meetings() workspace & access query
│   │   ├── dependencies.py          # Simulated current-user dependency (User 1)
│   │   ├── setup_db.py              # Idempotent schema creation & TechNova seed data
│   │   ├── samples.py               # 8 seeded meetings & 8 TechNova users
│   │   ├── routers/                 # users.py, meetings.py, tasks.py
│   │   ├── schemas/                 # Pydantic request/response contracts
│   │   ├── repositories/            # Database queries (meeting_repository, task_repository)
│   │   └── services/                # transcript_parser, summary_service, meeting_service, task_service
│   ├── data/fireflies.db            # Local SQLite database (gitignored)
│   ├── tests/                       # Isolated unit & API tests
│   ├── test_db.py                   # Starter database integrity & visibility tests
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── app/                     # App Router pages (/, /meetings, /meetings/[meetingId], /tasks, /daily-brief, /meeting-prep, /integrations, /settings)
│   │   ├── components/              # Layout, modals, player, transcript, summary, assistant, shared
│   │   ├── hooks/                   # usePlayer, useMeetings, useMeeting, useTasks, useCurrentUser, useTranscriptSearch
│   │   ├── services/                # Centralized Fetch API client & domain services
│   │   ├── providers/               # QueryClientProvider, Toaster, global modal state
│   │   ├── types/                   # TypeScript interfaces matching snake_case API
│   │   └── lib/                     # Formatting, speaker colors, binary search
│   ├── .env.example
│   ├── .env.local
│   └── package.json
├── docs/
│   └── PHASE_1_EXPLANATION.md       # Beginner-friendly architecture & interview guide
└── README.md
```

---

## Data Model & Relationships

- `users` and `workspaces` join through `workspace_members`. The meeting host must be a member of the meeting workspace.
- `participants` may be internal workspace users (`user_id`) or external attendees. `meeting_participants` records attendance (attendance alone grants no read access).
- `meetings` controls `host_id` and `visibility` (`private` or `workspace`). `meeting_access` grants explicit read access to shared users. `app/library.py` (`visible_meetings`) enforces access for all reads.
- `transcript_segments` and `chapters` store half-open intervals `[start_time, end_time)` in whole seconds.
- `summaries` has a 1-to-1 relationship with `meetings` (`key_points` and `decisions` stored as JSON lists).
- `action_items` belongs to `meetings` with `ON DELETE CASCADE`.
- Demo counts in seeded TechNova workspace: All `8`, My `6`, Hosted `4`, Shared `2`, Uploads `2`.

---

## Setup & Running Locally

### 1. Backend Setup

From the project root (`Fireflies/`):

```powershell
# Run existing database setup/tests if needed
.\backend\.venv\Scripts\python.exe -m pip install -r .\backend\requirements.txt
cd backend
.\.venv\Scripts\python.exe -m app.setup_db
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

- API Base URL: `http://localhost:8000/api`
- Swagger Docs: `http://localhost:8000/api/docs`

### 2. Frontend Setup

```powershell
cd frontend
npm install
npm run dev
```

- Frontend URL: `http://localhost:3000`
- `frontend/.env.local` contains `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api`.

---

## API Overview

- `GET /api/health` — Health check
- `GET /api/users/me` — Current simulated user (Raksham Sharma, TechNova Admin)
- `GET /api/meetings` — List visible meetings (`scope`, `source`, `search`, `participant`, `start_date`, `end_date`, `sort`, `page`, `page_size`)
- `POST /api/meetings` — Create meeting from raw transcript (atomic transaction)
- `GET /api/meetings/{meeting_id}` — Meeting metadata
- `PATCH /api/meetings/{meeting_id}` — Edit meeting metadata (host-only)
- `DELETE /api/meetings/{meeting_id}` — Delete meeting & cascade children (host-only)
- `GET /api/meetings/{meeting_id}/transcript` — Ordered transcript segments
- `GET /api/meetings/{meeting_id}/summary` — Meeting summary
- `GET /api/meetings/{meeting_id}/chapters` — Ordered chapters
- `GET /api/meetings/{meeting_id}/tasks` — Meeting action items
- `POST /api/meetings/{meeting_id}/tasks` — Create action item
- `GET /api/tasks` — All accessible tasks (`status=all|pending|completed`)
- `PATCH /api/tasks/{task_id}` — Update/complete/reopen task
- `DELETE /api/tasks/{task_id}` — Delete task

---

## Testing

```powershell
# Backend tests (isolated temporary SQLite databases)
cd backend
.\.venv\Scripts\python.exe -m unittest -v
.\.venv\Scripts\python.exe -m unittest discover -s tests -v

# Frontend checks
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```

---

## Phase 2A — AI-Powered Meeting Intelligence

- **Groq Integration**: Uses the official `groq` Python SDK (`openai/gpt-oss-120b` by default) in `backend/app/services/ai/` to generate structured executive overviews, detailed summaries, timestamped key discussion points, confirmed decisions, topic-based chapters, topics, open questions, and contextual action items.
- **Background Processing & Polling**: `POST /api/meetings` commits the meeting and transcript immediately (`ai_status="pending"`) and processes AI notes asynchronously via FastAPI `BackgroundTasks`. The frontend polls `GET /api/meetings/{id}/ai/status` until `"completed"` or `"fallback"`.
- **Safe Regeneration**: `POST /api/meetings/{id}/ai/regenerate` (host-only) refreshes AI notes and chapters while preserving manual, edited, and completed tasks.
- **Deterministic Fallback**: If `AI_ENABLED=false`, `GROQ_API_KEY` is missing, or Groq fails/times out/rate-limits, the app automatically falls back to `DeterministicSummaryService` (`ai_status="fallback"`).

### Backend AI Environment Variables (`backend/.env`)

- `AI_ENABLED=true` — Enable or disable Groq AI processing
- `GROQ_API_KEY=` — Backend-only Groq API key (never expose to frontend)
- `GROQ_MODEL=openai/gpt-oss-120b` — Configured Groq model
- `GROQ_TIMEOUT_SECONDS=45` — Request timeout
- `GROQ_MAX_RETRIES=2` — Bounded retries for transient errors

### Non-Destructive Schema Extensions

- `meetings`: `ai_status`, `ai_provider`, `ai_model`, `ai_processed_at`, `ai_error_code`
- `summaries`: `generation_source`, `key_points_evidence`, `decisions_evidence`, `topics`, `open_questions`
- `action_items`: `generation_source`, `source_segment_id`, `is_user_modified`

---

## Phase 2B, 2C & 2D Features

- **Phase 2B — Ask Fred AI Assistant & RAG**: Workspace-wide, category-scoped, channel-scoped, and meeting-specific AI chat powered by SQLite FTS5 + BM25 + deterministic SQL facts, with persistent chat history (`chat_sessions`, `chat_messages`, `chat_citations`) and clickable timestamp citations (`/meetings/{id}?segment=...&t=...`).
- **Phase 2C — Global Search & Organization**: `Ctrl+K` / `Cmd+K` global FTS5 search, functional Channels CRUD (`channels`, `meeting_channels`), per-user Favorites (`user_favorites`), Meeting Tags (`tags`, `meeting_tags`), segment-level Transcript Highlights (`transcript_highlights`), and Transcript Comments (`transcript_comments`).
- **Phase 2D — Exports, Analytics, Themes & Formats**: TXT, Markdown, and multi-page ReportLab PDF exports; Speaker Analytics tab & Workspace Analytics (`/analytics`); Dark/Light/System theme switching; `.vtt` and `.json` transcript uploads with downloadable templates.

---

## Transcript & Summary Editing

- **Inline Transcript Segment Editing** (`PATCH /api/meetings/{meeting_id}/transcript/{segment_id}`, host-only):
  - Hover over a transcript segment and click the Pencil icon to edit `speaker_name` and `text` inline (auto-resizing textarea, `Ctrl+Enter` to save, `Escape` to cancel).
  - Optional unchecked-by-default `"Apply this speaker correction to all matching segments"` checkbox with explicit confirmation before bulk renaming.
  - Preserves segment `id`, `meeting_id`, `start_time`, `end_time`, playback sync, highlights, comments, and citation IDs in-place.
  - Pauses playback, disables click-to-seek/playback shortcuts, and pauses auto-scroll while editing.
  - Marks `ai_notes_outdated = true` and `transcript_updated_at`, displays a subtle `"The transcript has changed since these notes were generated."` banner with `"Regenerate notes"`, and atomically re-indexes SQLite FTS5.
- **Manual AI Summary Editing** (`PATCH /api/meetings/{meeting_id}/summary`, host-only):
  - Click `"Edit Notes"` to edit `overview`, `summary`, `key_points`, `decisions`, `topics`, and `open_questions` with add/remove controls and unsaved-changes confirmation.
  - Supports partial updates; preserves citations for unchanged items and clears/unlinks citations for modified text while rejecting cross-meeting `source_segment_id` references (`422`).
  - Tracks manual edits (`is_manually_edited`, `edited_at`, `edited_by`), displays a subtle `"Edited"` badge, warns in the regenerate modal before overwriting manual edits, preserves manual edits if AI regeneration fails, and skips stale concurrent AI writes if `transcript_updated_at` or `summary.edited_at` is newer than the job start time.
  - Synchronizes SQLite FTS5, Ask Fred retrieval, global search, and TXT/Markdown/PDF exports.

### Additional Schema Columns (Non-Destructive Migration)

- `meetings`: `ai_notes_outdated`, `transcript_updated_at`
- `transcript_segments`: `is_edited`, `edited_at`, `edited_by`
- `summaries`: `is_manually_edited`, `edited_at`, `edited_by`

---

## Mocked / Placeholder Features

- **Coming Soon Previews**: Real authentication/OAuth, live meeting bots, live audio/video recording, Google Calendar/Gmail/Slack/Zoom/Teams live connectors, billing/upgrades, Voice Agents, AI Apps, and Daily Brief / Meeting Prep live feeds.

See [docs/FINAL_FEATURE_CHECKLIST.md](docs/FINAL_FEATURE_CHECKLIST.md) and `docs/PHASE_2B_EXPLANATION.md`, `docs/PHASE_2C_EXPLANATION.md`, `docs/PHASE_2D_EXPLANATION.md` for full details.
