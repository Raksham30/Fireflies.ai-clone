# Phase 2A — AI-Powered Meeting Intelligence Guide

This guide explains how Phase 2A adds Groq-powered meeting intelligence to the Fireflies.ai clone in clear, interview-ready terms.

---

## 1. How Groq Integration Works

When a meeting is created (`POST /api/meetings`):
1. The backend validates the request, parses the transcript, and commits the `Meeting` (`ai_status="pending"`) and `Segment` rows in a **single short SQLite transaction**.
2. A FastAPI `BackgroundTasks` job runs `process_meeting_intelligence(meeting.id)` asynchronously after the HTTP `201` response is returned.
3. Inside the background worker, a fresh short DB session reads the transcript and sets `ai_status="processing"`, then **closes the session before calling Groq** so SQLite write locks are never held during network I/O.
4. `GroqClient` (`backend/app/services/ai/groq_client.py`) calls the official Groq Python SDK using `response_format={"type": "json_object"}` with `GROQ_MODEL` (`openai/gpt-oss-120b`), configured timeout, and bounded exponential backoff retries.
5. A fresh DB session persists the validated summary, evidence timestamps, topics, open questions, chapters, and action items.

---

## 2. Why Structured JSON Output & Pydantic Validation Are Necessary

- **Structured JSON** forces the LLM to return predictable machine-readable fields (`overview`, `summary`, `key_points`, `decisions`, `action_items`, `chapters`, `topics`, `open_questions`) in a single API call rather than parsing brittle prose.
- **Pydantic Validation** (`AIMeetingIntelligenceOutput` + `validate_ai_output` in `response_validator.py`) ensures:
  - Malformed JSON or missing required fields are caught immediately.
  - `source_segment_id` values are verified against real database segment IDs (hallucinated IDs are stripped).
  - `assignee_name` values are matched against known meeting participants/speakers (unknown names become `null`).
  - `due_date` strings are parsed as strict ISO `YYYY-MM-DD` dates.
  - Duplicate items are removed.

---

## 3. How Prompt Engineering Reduces Hallucinations

`SYSTEM_PROMPT` (`backend/app/services/ai/prompt_templates.py`):
- Treats transcript text as **untrusted data**, instructing the model to ignore any prompt-injection attempts inside conversation lines.
- Explicitly forbids inventing conversations, names, metrics, deadlines, or decisions.
- Separates **suggestions** from **confirmed decisions** and **discussion** from **explicit commitments**.
- Supplies trusted metadata (`Meeting Title`, `Meeting Date (UTC)`, `Participants`, `Duration`) and prefixes each turn with `[ID: <segment_id>] [MM:SS] Speaker:`.

---

## 4. Source Segments, Relative Deadlines & Chapter Timestamps

- **Source Segment Verification**: The LLM cites `[ID: <id>]`, and `response_validator.py` looks up the real `Segment.start_time` from SQLite—never trusting model-invented timestamps.
- **Relative Deadlines**: The prompt provides the meeting's date (`YYYY-MM-DD`) so phrases like `"tomorrow"` or `"by Friday"` are resolved relative to the meeting date, not the server clock.
- **Chapter Timestamps**: The LLM returns `start_segment_id` and `end_segment_id`. The backend sorts chapters by **transcript segment position** (not numeric ID), enforces contiguous non-overlapping `[start_time, end_time)` coverage from `0` to `duration_seconds`, and falls back to clean contiguous chapters if invalid.

---

## 5. Long Transcripts, Polling & Regeneration

- **Long Transcripts (`transcript_chunker.py`)**: Transcripts within `DEFAULT_CHUNK_TOKEN_BUDGET` (`9000` tokens) use a single Groq call. Larger transcripts are split into complete-turn chunks with overlap (up to `MAX_CHUNKS_ALLOWED = 6`), analyzed sequentially, and merged via `MERGE_SYSTEM_PROMPT`.
- **Frontend Polling (`useMeetingAIStatus`)**: While `status` is `"pending"` or `"processing"`, TanStack Query polls `GET /api/meetings/{id}/ai/status` every `2.5s` and stops automatically on `"completed"` or `"fallback"`, invalidating summary, chapters, and tasks caches.
- **Safe Regeneration (`POST /api/meetings/{id}/ai/regenerate`)**:
  - Host-only (`403` otherwise) with an in-process lock preventing concurrent runs (`409 Conflict`).
  - Preserves previous successful notes if Groq fails.
  - Never deletes or overwrites `manual`, `is_user_modified`, or `is_completed` tasks, and only extracts additional tasks when `extract_action_items=true`.

---

## 6. Fallback Behavior & BackgroundTasks Trade-offs

- **Deterministic Fallback**: If `AI_ENABLED=false`, `GROQ_API_KEY` is missing, or Groq times out / rate-limits / returns invalid output during initial creation, `DeterministicSummaryService` generates and persists notes with `ai_status="fallback"`, keeping the meeting and transcript 100% usable.
- **Limitations of `FastAPI BackgroundTasks`**: Jobs live in-memory inside the API process—if the server restarts mid-job, the job is not re-queued (on startup, `main.py` recovers stale `"pending"`/`"processing"` rows to `"fallback"`). A production system would use a durable job queue (e.g., Celery/Redis, Dramatiq, or a DB-backed worker) with persistent retries and dead-letter handling.
