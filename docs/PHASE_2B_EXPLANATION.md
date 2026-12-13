# Phase 2B — Ask Fred AI Assistant & RAG Architecture

This guide explains how Ask Fred answers questions over your meetings using SQLite FTS5, structured SQL queries, Groq, and validated clickable citations.

---

## 1. How Retrieval-Augmented Generation (RAG) Works

Instead of sending the entire database to the LLM (which is slow, expensive, and exceeds context limits), Ask Fred follows a 3-step RAG pipeline:
1. **Resolve Scope**: `resolve_scoped_meeting_ids()` in `backend/app/services/retrieval/query_processor.py` uses `visible_meetings()` to determine which meeting IDs the user can access for the active context (`global`, `my`, `hosted`, `shared`, `uploads`, `meeting`, or `channel`).
2. **Retrieve Evidence**:
   - For exact factual questions (`"How many meetings?"`, `"What are my pending action items?"`, `"What tasks are overdue?"`), `gather_structured_facts()` runs parameterized SQL queries directly against `meetings` and `action_items` so the LLM never guesses counts or dates.
   - For content questions, `retrieve_context_sources()` queries the **SQLite FTS5** index (`search_index`) with **BM25** lexical ranking (or includes the full transcript if a single meeting has ≤ 45 segments) and assigns each passage a `[SOURCE_k]` ID.
3. **Generate & Validate**: `GroqClient` receives the structured facts + `[SOURCE_k]` evidence blocks and returns JSON `{answer, citations, suggested_questions}`. `citation_validator.py` resolves each `source_id` strictly against the retrieved `source_map` and accessible meeting IDs.

---

## 2. Why SQLite FTS5 + BM25 Instead of a Vector Database?

- **Zero External Infrastructure**: SQLite FTS5 is built into Python 3.12's SQLite (`3.49.1`), requiring no Pinecone, ChromaDB, or embedding model APIs.
- **BM25 Ranking**: FTS5 ranks documents by term frequency, inverse document frequency, and document length normalization—ideal for exact product names, speaker names, dates, and technical terms.
- **Lexical vs Semantic Retrieval**: Lexical search (FTS5) matches exact words and stemmed prefixes; semantic search (embeddings) matches synonyms/concepts. For a workspace of 10–500 meetings, FTS5 + full-transcript single-meeting context delivers fast, deterministic, explainable retrieval.

---

## 3. Clickable Citations, Deep Linking & Chat Persistence

- Every validated citation stores `meeting_id`, `meeting_title`, `segment_id`, `timestamp`, and `speaker_name` in `chat_citations`.
- Clicking a citation navigates to `/meetings/{meeting_id}?segment={segment_id}&t={timestamp}`, which seeks the simulated player to `t` (without auto-playing) and scrolls/highlights the cited transcript segment.
- Conversations are persisted in `chat_sessions` and `chat_messages` scoped to `(user_id, workspace_id)`. If a meeting is later deleted or becomes inaccessible, `GET /api/chats/{id}` filters out stale citations automatically.
