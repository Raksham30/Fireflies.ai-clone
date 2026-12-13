# Phase 2D — Exports, Analytics, Themes & Multi-Format Uploads

This guide explains Phase 2D's export pipelines, analytics calculations, theme switching, and VTT/JSON transcript ingestion.

---

## 1. Meeting Export (TXT, Markdown, PDF)

- **Endpoints**:
  - `GET /api/meetings/{id}/export/txt` — Plain-text transcript with metadata header and `[MM:SS] Speaker: text` lines.
  - `GET /api/meetings/{id}/export/markdown` — Structured Markdown recap with overview, summary, key points, decisions, action items, chapters, topics, and open questions.
  - `GET /api/meetings/{id}/export/pdf` — Multi-page PDF generated in-memory (`io.BytesIO`) using **ReportLab** with wrapped paragraphs, consistent margins, and page numbers—compatible with both Windows and Linux without Microsoft Office or temp files on disk.
- Filenames are sanitized via `sanitize_filename()` so untrusted meeting titles cannot perform path traversal.

---

## 2. Speaker & Workspace Analytics

- **Speaker Analytics (`GET /api/meetings/{id}/analytics`)**: Computes per-speaker speaking duration (`end_time - start_time`), speaking percentage, word count, turn count, longest turn, and estimated words per minute (when speaking time ≥ 5s). Clearly labeled as estimated from transcript segment intervals.
- **Workspace Analytics (`GET /api/analytics/workspace?range=7d|30d|all`)**: Aggregates total meetings, total/average duration, weekly meeting counts, task completion rate, meetings per day, and top participants strictly across `visible_meetings()`.

---

## 3. Light, Dark & System Themes

- Theme preference (`dark`, `light`, `system`) is persisted in `localStorage` (`ff_theme`) and applied via a small inline `<head>` script in `layout.tsx` before React hydrates, preventing any flash of incorrect theme or hydration mismatch.

---

## 4. VTT & JSON Transcript Uploads

- `parse_transcript(raw, file_format)` in `backend/app/services/transcript_parser.py` supports `.txt`, `.vtt` (WebVTT header, `HH:MM:SS.mmm --> HH:MM:SS.mmm` cues, `<v Speaker>` voice tags), and `.json` (`{"segments": [...]}`), validating chronological order and feeding all three formats into the same meeting creation and AI pipeline.
