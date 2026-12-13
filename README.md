# Fireflies Clone — Meeting Notes & Transcription Platform

A full-stack meeting workspace for finding decisions, reviewing conversations and tracking follow-up work. Import a transcript, open a recap and jump from a decision or an Ask Fred citation to the exact moment it was discussed.

Built as an independent implementation of the Fireflies.ai post-meeting experience using **Next.js, TypeScript, FastAPI and SQLite**.

[Quick start](#quick-start) · [Try the demo](#try-the-demo) · [Architecture](#architecture) · [Database](#database) · [API overview](#api-overview) · [Testing](#testing) · [Deployment](#deployment)

> **Demo scope** — The workspace opens with a default account and sample meetings. Playback uses a simulated clock synchronized with the transcript. The application does not record calls or transcribe audio. Use fictional data in a shared deployment.

## Features

| Area | What you can do |
| --- | --- |
| Meeting library | Browse hosted, shared and uploaded meetings. Search by title, participant or transcript text, filter by date and sort by recency. |
| Transcript | Click a speaker turn to seek, drag the timeline to follow the conversation, change playback speed and navigate highlighted search matches. |
| Meeting notes | Review an overview, decisions, chapters, topics and open questions. Edit the notes or regenerate them from the transcript. |
| Action items | Assign owners and due dates, edit tasks and track completion from both the recap and Task Manager. |
| Ask Fred | Ask questions about one meeting, a channel or the workspace. Open cited passages directly from the answer. |
| Organization | Group meetings into channels, add tags, save favorites and annotate individual transcript segments with comments and highlights. |
| Search and export | Use **Ctrl+K** or **Cmd+K** for workspace search. Download a TXT transcript, Markdown notes or a PDF recap. |
| Analytics | Review meeting frequency, task completion and estimated speaker participation. Switch between light, dark and system themes. |

## Quick start

Use Python 3.12, a Node.js version compatible with the Next.js dependency in `frontend/package.json`, npm and Git. The commands below start from the repository root. SQLite runs inside the backend process and needs no separate server.

### 1. Start the backend

**Windows PowerShell**

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (!(Test-Path .env)) { Copy-Item .env.example .env }
.\.venv\Scripts\python.exe -m app.setup_db
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

**macOS or Linux**

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
test -f .env || cp .env.example .env
python -m app.setup_db
python -m uvicorn app.main:app --reload --port 8000
```

Verify that [the health endpoint](http://localhost:8000/api/health) returns `{"status":"ok"}`. The default database path is `backend/data/fireflies.db`. The initialization script creates the schema and seeds a fresh workspace.

### 2. Configure and start the frontend

Open a second terminal at the repository root. Create `frontend/.env.local` with the following value.

```dotenv
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api
```

```bash
cd frontend
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and choose **Meetings → All Meetings** to browse the sample conversations.

### 3. Enable AI features (optional)

You can explore the meeting library, player, editing, search and exports without a Groq key. To enable model-generated notes and Ask Fred answers, create a key in the [Groq Console](https://console.groq.com/keys), update `backend/.env` and restart FastAPI.

| Variable | Location | Example or purpose |
| --- | --- | --- |
| `DB_PATH` | Backend | `data/fireflies.db` for local use or an absolute path on a mounted volume |
| `AI_ENABLED` | Backend | `true` to enable AI processing or `false` for offline testing |
| `GROQ_API_KEY` | Backend | Private API key used by the server |
| `GROQ_MODEL` | Backend | `openai/gpt-oss-120b` for an account with access to this model |
| `NEXT_PUBLIC_API_BASE_URL` | Frontend | Public FastAPI base URL including `/api` |

When AI is enabled, the backend sends transcript content or retrieved passages to Groq. Keep the API key out of frontend variables, committed files and logs. If initial generation fails, the application can produce rule-based notes. Ask Fred requires provider access for generated answers.

## Try the demo

To test the complete workflow, choose **Capture → Paste transcript**, name the meeting **Release review** and paste the following sample.

```text
[00:00] Maya Chen: Should we release the dashboard to every customer on Monday?
[00:08] Alex Morgan: Support can cover a small pilot. A full release would need another week.
[00:16] Maya Chen: Agreed. We will start with a 10 percent pilot on Monday.
[00:24] Alex Morgan: I will send the pilot checklist by December 18, 2026.
[00:32] Maya Chen: Who will review the support tickets? Let's decide that tomorrow.
```

1. Open the recap and search the transcript for **pilot**. Click **00:16** and confirm the player seeks to Maya’s decision.
2. Drag the timeline to **00:25**. Alex’s commitment should be highlighted.
3. With AI enabled, ask Fred **“Did the team approve a full release?”** The answer should identify the 10% pilot and link back to the decision.
4. Complete the checklist task in Task Manager. Reopen the meeting and verify its completion status.
5. Edit a transcript line in your own meeting. Check the updated text in global search and the downloaded TXT file. Review the outdated-notes warning before regenerating.

### Supported transcript formats

| Format | Input |
| --- | --- |
| TXT | Speaker turns with optional timestamps, or plain text with estimated timing |
| WebVTT | A `WEBVTT` file with timed cues and optional speaker labels |
| JSON | A `segments` array containing speaker names, start and end times in seconds, and text |

<details>
<summary>Example JSON transcript</summary>

```json
{
  "segments": [
    {
      "speaker_name": "Maya Chen",
      "start_time": 0,
      "end_time": 8,
      "text": "Should we release the dashboard to every customer on Monday?"
    },
    {
      "speaker_name": "Alex Morgan",
      "start_time": 8,
      "end_time": 16,
      "text": "Support can cover a small pilot."
    }
  ]
}
```

</details>

## Architecture

```mermaid
flowchart TD
    UI["Next.js workspace"] --> API["FastAPI routes and validation"]
    API --> Meetings["Meeting and task services"]
    API --> Fred["Ask Fred"]
    Meetings --> Parser["Transcript parser"]
    Parser --> DB[("SQLite via SQLAlchemy")]
    Meetings --> DB
    Meetings --> Notes["Notes generation"]
    Notes --> DB
    Fred --> Facts["SQL facts and FTS5 retrieval"]
    Facts --> DB
    Facts --> Context["Ranked evidence and segment IDs"]
    Context --> Model["Groq"]
    Notes --> Model
    Model --> Validation["Validated notes and citations"]
    Validation --> DB
```

| Layer | Implementation |
| --- | --- |
| Interface | Next.js App Router, React, TypeScript and Tailwind CSS |
| Client data | TanStack Query for fetching, caching and refreshing related views after edits |
| API | FastAPI and Pydantic for request validation and response schemas |
| Persistence | SQLAlchemy and SQLite with foreign keys, migrations and a full-text index |
| AI and retrieval | Groq, SQLite FTS5, BM25 ranking and structured SQL queries |
| Reports | ReportLab for PDF generation, plus Markdown and plain-text exports |

### How playback stays synchronized

The player and transcript share a playback position measured in seconds. Clicking a transcript segment or chapter updates that position. During playback, binary search over ordered start times identifies the active segment in O(log n) time. Editing a speaker or sentence preserves the segment ID and timing, so annotations and deep links still point to the same part of the meeting.

### How notes and edits interact

The backend saves the meeting and transcript before requesting AI-generated notes. This lets users read the transcript while generation runs. The backend validates structured output and resolves evidence references against stored segments.

A transcript correction marks existing notes as potentially outdated. Regeneration checks for newer edits before saving, so a slow response cannot silently replace a more recent correction. If regeneration fails, the previous notes remain available.

### How Ask Fred retrieves evidence

1. Resolve which meetings the current user can access within the selected scope.
2. Use SQL for facts such as task status and meeting counts. Use SQLite FTS5 with BM25 ranking for relevant passages.
3. Supply the question and selected evidence to Groq. Validate returned citation identifiers against those sources.
4. Resolve a citation to a meeting, segment and timestamp so the user can inspect the original statement.

The search index lives in SQLite. This keeps deployment simple and avoids an additional embedding service. Keyword retrieval can miss paraphrases with little vocabulary in common.

## Database

The schema separates workspace membership, meeting attendance and access. A participant can appear in a transcript without having a workspace account. Hosts can edit their meeting metadata, transcript and notes. Explicit sharing and workspace visibility determine which other meetings are readable.

| Tables | Responsibility |
| --- | --- |
| `users`, `workspaces`, `workspace_members` | Accounts, workspace membership and roles |
| `meetings`, `meeting_access` | Host, visibility, recording metadata, AI processing state and explicit read grants |
| `participants`, `meeting_participants` | Participant identities and the many-to-many meeting roster |
| `transcript_segments`, `chapters` | Speaker turns and topic intervals linked to each meeting |
| `summaries`, `action_items` | One recap per meeting and multiple tasks with owners, due dates and completion status |
| `channels`, `meeting_channels`, `tags`, `meeting_tags` | Many-to-many organization without duplicating meeting records |
| `user_favorites`, `transcript_highlights`, `transcript_comments` | Saved meetings and segment annotations |
| `chat_sessions`, `chat_messages`, `chat_citations` | Conversation history and references to supporting evidence |
| `search_index` | SQLite FTS5 virtual table shared by global search and Ask Fred |

### Core relationships

```mermaid
erDiagram
    WORKSPACES ||--o{ WORKSPACE_MEMBERS : includes
    USERS ||--o{ WORKSPACE_MEMBERS : joins
    WORKSPACE_MEMBERS ||--o{ MEETINGS : hosts
    MEETINGS ||--o{ MEETING_ACCESS : grants
    USERS ||--o{ MEETING_ACCESS : receives
    MEETINGS ||--o{ MEETING_PARTICIPANTS : has
    PARTICIPANTS ||--o{ MEETING_PARTICIPANTS : attends
    MEETINGS ||--|{ TRANSCRIPT_SEGMENTS : contains
    MEETINGS ||--o| SUMMARIES : summarizes
    MEETINGS ||--o{ CHAPTERS : organizes
    MEETINGS ||--o{ ACTION_ITEMS : tracks
    TRANSCRIPT_SEGMENTS ||--o{ TRANSCRIPT_COMMENTS : has
    TRANSCRIPT_SEGMENTS ||--o{ TRANSCRIPT_HIGHLIGHTS : has
```

## API overview

All paths below are relative to `/api`. The table covers the main workflows. Request and response fields use snake_case.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health`, `/users/me` | Check the service and load the demo user |
| GET, POST | `/meetings` | List accessible meetings or create one from a transcript |
| GET, PATCH, DELETE | `/meetings/{id}` | Read, update or delete a meeting |
| GET | `/meetings/{id}/transcript` | Retrieve ordered speaker turns |
| PATCH | `/meetings/{id}/transcript/{segment_id}` | Correct speaker attribution or text |
| GET, PATCH | `/meetings/{id}/summary` | Read or manually edit notes |
| GET | `/meetings/{id}/chapters` | Retrieve chapter boundaries |
| GET | `/meetings/{id}/ai/status` | Check generation progress |
| POST | `/meetings/{id}/ai/regenerate` | Request fresh notes |
| GET | `/tasks` | List tasks across accessible meetings |
| GET, POST | `/meetings/{id}/tasks` | List or create meeting tasks |
| PATCH, DELETE | `/tasks/{id}` | Update, complete, reopen or delete a task |
| GET | `/search?q=pilot` | Find matching content across accessible meetings |
| GET, POST | `/chats`, `/channels` | List or create conversations and channels |
| POST | `/chats/{id}/messages` | Ask a question in a conversation |
| GET | `/meetings/{id}/export/{format}` | Download `txt`, `markdown` or `pdf` |

Example requests against the local API:

```bash
curl "http://localhost:8000/api/meetings?scope=all&sort=newest&page=1&page_size=10"
curl "http://localhost:8000/api/search?q=pilot"
```

## Testing

Run the backend suite from `backend/` with the virtual environment activated. The tests use temporary databases to isolate changes from the demo workspace.

```bash
python -m unittest -v
```

Run the frontend checks from `frontend/`.

```bash
npx tsc --noEmit
npm run lint
npm run build
npm run start
```

For an end-to-end check, follow [Try the demo](#try-the-demo), restart the backend and reopen the meeting. Confirm edits and task completion persist. Repeat with AI disabled to check that transcript playback, search and editing remain available.

## Deployment

The repository supports separate frontend and backend services. A suitable configuration uses Vercel for the Next.js app and Railway for FastAPI with a persistent volume.

| Setting | Frontend | Backend |
| --- | --- | --- |
| Service root | `frontend/` | `backend/` |
| Install | `npm ci` | `python -m pip install -r requirements.txt` |
| Build | `npm run build` | No frontend build required |
| Runtime configuration | `NEXT_PUBLIC_API_BASE_URL=https://<backend-domain>/api` | `DB_PATH=/data/fireflies.db` and optional Groq variables |
| Health check | Open the workspace | `/api/health` |

Mount a persistent volume at `/data` and use a single backend instance. Run database initialization and migrations after the volume is mounted. For a shell-based start command with a platform-provided port:

```bash
python -m app.setup_db && python -m uvicorn app.main:app --host 0.0.0.0 --port "$PORT"
```

Allow the deployed frontend origin in FastAPI’s CORS configuration. Set the public API URL before building the frontend. After deployment, create a test meeting and restart the backend to confirm the volume retains changes.

## Assumptions and limitations

- The demo uses a shared account. Visitors may see or change the same data. Real authentication, private team collaboration and billing are outside the demo scope.
- Live meeting bots, audio capture, speech recognition and external integrations are placeholders. The player simulates time over imported text.
- Speaker statistics are estimates derived from transcript intervals. Untimestamped text also uses estimated timing.
- Generated notes and answers can omit or misinterpret details. Use the linked transcript passages to verify decisions and deadlines.
- SQLite is intended for a single-instance deployment with modest write concurrency. Keep the database and environment files out of version control.
