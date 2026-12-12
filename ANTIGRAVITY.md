# Antigravity project brief

Run only the phase requested. Implement and test it in this project folder. Read README.md and backend/app first. Keep the existing SQLite and SQLAlchemy code. Never print, read into chat or commit .env. Use .env.example for configuration names. Preserve local user data. Do not copy repositories. Explain each phase in plain language for an SDE interview. End each phase with changes, tests actually run, limitations and exact local run commands.

## Phase 1 — working application

Build both backend/ and frontend/. Use FastAPI with Pydantic, SQLAlchemy 2 and SQLite. Use Next.js App Router, strict TypeScript, Tailwind, Lucide and reusable accessible components. Keep the code modular. Add dependencies to the existing requirements and create a frontend lockfile. No login, external AI or parallel mock database. Use user 1 Raksham Sharma in TechNova workspace 1. Run the supplied database tests before and after changes.

Implement /api/users/me, GET and POST /api/meetings, GET PATCH DELETE /api/meetings/{id}, GET subresources transcript, summary, chapters and tasks, POST tasks under a meeting, GET /api/tasks and PATCH DELETE /api/tasks/{id}. Keep snake_case model field names. Return items,total,page,page_size for lists of meetings, arrays for tasks, chapters and segments. Return 204 for deletes. Use visible_meetings for every read including nested resources. Restrict meeting metadata edits and deletion to the host. Allow demo task changes on accessible meetings. Test direct ID access. Validate inputs and use transactions. Include CORS for the configured frontend origin. Use NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api.

Support scope=all,my,hosted,shared, source=upload, search by title, participant and transcript, date range, participant, newest/oldest and pagination. Create meetings from a title, meeting_date, participants as names, raw_transcript and source. Accept pasted text or TXT with one turn per line, optional [MM:SS], HH:MM:SS and speaker labels. Validate increasing times, estimate missing times and duration, persist transcript, extractive summary, topics, chapters and suggested action items together. Label simulated results. Do not overwrite manually edited tasks.

Use the attached Fireflies dark screenshots. Match the icon rail, changing secondary sidebar, top controls, banner, purple Capture action, Home composer and cards, Meetings list and right Ask Fred panel. Daily Brief and Meeting Prep can show their pictured empty states. Seeded meetings should be visible immediately. Add edit and delete dialogs, participant avatars, filters, library search, responsive layout, feedback toasts and loading, empty and error states. Keep billing, integrations, team invites, live capture, chat and settings as clear placeholders.

Prioritize the meeting detail page. Show notes alongside searchable speaker-labelled timestamps. Highlight matches and support next/previous. Share one simulated playback clock between player, transcript and chapters. Support play, pause, seek, speed, skip, click-to-seek, active line highlighting and scroll follow. Stop at duration. Tasks must support add, edit, complete, reopen and delete from recap and Task Manager with consistent persisted state.

Test CRUD, search, filtering, validation, reload persistence, cascade deletion, access boundaries and player synchronization. Run frontend type check, lint, production build and browser checks. Compare against provided screenshots. Update README. Stop after Phase 1.

## Phase 2 — enhancements

After Phase 1 passes, add global Ctrl+K search with highlighted snippets and links to exact transcript times, Markdown/TXT export and channels. Add optional Groq summaries and meeting Q&A using server environment variables only. Validate structured output, cite existing timestamped segments, limit requests and timeouts, and preserve offline functionality on errors. Treat transcripts as untrusted content. Never send inaccessible meetings or credentials to the model. Skip external calls if unconfigured. Test offline and configured paths separately. Stop after Phase 2.

## Phase 3 — submission

Audit screenshots and mobile layout, keyboard support and error flows. Run all tests against temporary databases. Verify clean installation from source. Document setup, environment, architecture, ER diagram, API, assumptions, demo limitations and interview explanations. Prepare deployment with persistent SQLite and one backend instance. Review tracked files for secrets and generated artifacts. Confirm target accounts and authorization before public publishing. Verify live persistence and both links before reporting submission ready.
