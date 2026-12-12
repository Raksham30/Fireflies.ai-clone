"""Idempotent sample data expansion script adding 5 detailed meetings to TechNova."""

from datetime import timedelta
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from .database import DB_FILE, engine
from .models import (
    Access,
    Chapter,
    Meeting,
    Participant,
    Segment,
    Summary,
    Task,
    utcnow,
)
from .samples import PEOPLE


def _build_turns(turns: list[tuple[str, str]]) -> tuple[list[tuple[str, str, int, int]], int]:
    """Compute realistic [start, end) timestamps at ~2.4 words/sec (~144 wpm)."""
    t = 0
    result: list[tuple[str, str, int, int]] = []
    for speaker, text in turns:
        words = len(text.split())
        dur = max(6, round(words / 2.4))
        result.append((speaker, text, t, t + dur))
        t += dur
    return result, t


def _repeat_realistic(blocks: list[tuple[str, str]]) -> list[tuple[str, str]]:
    return blocks


EXPANDED_MEETINGS = [
    {
        "title": "Product Roadmap Planning",
        "source": "zoom",
        "visibility": "private",
        "hosted": True,
        "shared": False,
        "hours_ago": 6,
        "participant_indices": [0, 1, 2, 3, 4],
        "overview": "Product and engineering aligned on Q1 priorities: enterprise SSO, bulk transcript export, and mobile offline caching, while deferring custom branding to Q2.",
        "summary": "The leadership team reviewed Q1 customer feedback, debated enterprise SSO versus self-serve onboarding polish, and locked the final roadmap capacity. Engineering confirmed SSO and SOC2 audit logging can ship in February if custom workspace themes move to Q2. Design will deliver final export modal specs by next Wednesday.",
        "key_points": [
            "Enterprise deals blocked on SAML SSO and workspace-level audit logs",
            "Self-serve activation improved to 63% after the shorter onboarding rollout",
            "Bulk Markdown and PDF export requested by 40% of power users",
            "Custom workspace branding deferred to Q2 to protect engineering bandwidth",
        ],
        "decisions": [
            "Prioritize SAML SSO and audit logging for the February release",
            "Ship bulk transcript export in March with background job notifications",
            "Defer custom workspace themes and white-labeling to Q2",
        ],
        "chapters": [
            ("Customer Feedback & Retention", 0.0),
            ("SSO vs Self-Serve Debate", 0.30),
            ("Export Pipeline & Capacity", 0.62),
            ("Q1 Commitments & Deadlines", 0.85),
        ],
        "tasks": [
            ("Raksham Sharma", "Publish finalized Q1 roadmap deck to TechNova Confluence"),
            ("Maya Chen", "Deliver SAML SSO configuration UX and error state mocks by Wednesday"),
            ("Alex Morgan", "Estimate background worker effort for bulk PDF export"),
            ("Priya Kapoor", "Confirm enterprise pilot timeline with three design-partner accounts"),
        ],
        "turns": [
            ("Raksham Sharma", "Thanks everyone for joining Q1 Product Roadmap Planning. We have forty-five minutes of agenda compressed into a tight review, so let's start with what customers actually asked for last month before we commit engineering weeks. Priya, you pulled the win-loss notes from our enterprise pipeline—what is blocking conversions right now?"),
            ("Priya Kapoor", "Sure. Across fourteen mid-market evaluations in November, nine teams loved the transcript search and chapter navigation, but six stalled in security review. Every single one of those six asked for SAML SSO and downloadable audit logs. Without SSO, IT admins won't approve a workspace-wide rollout even when the product team already wants to buy."),
            ("Alex Morgan", "I want to push back slightly on jumping straight to full SAML plus custom provisioning. Last quarter we spent three weeks on enterprise billing hooks that only two accounts used. Are these six prospects committing to annual contracts if SSO lands in February, or are they still kicking the tires?"),
            ("Priya Kapoor", "Three of them already signed conditional LOIs worth forty-eight thousand in ARR combined, contingent on SSO by March first. The other three are in active legal review. This isn't speculative—our sales cycle literally stops at the security questionnaire."),
            ("Maya Chen", "From a design perspective, SSO isn't just a backend toggle. Admins need domain verification, fallback login recovery if their identity provider misconfigures a certificate, and clear role mapping. If we rush the admin console, support will get flooded with locked-out workspaces."),
            ("Sam Rivera", "Agreed. On the backend, we can use a standard SAML 2.0 library, store per-workspace IdP metadata cleanly, and keep a break-glass admin recovery flow. That's roughly three weeks for two engineers if we keep scope focused on Okta and Google Workspace first."),
            ("Raksham Sharma", "Okay, that's a strong case for SSO. Now let's look at the other side: self-serve growth and power-user retention. Maya, how did the shorter onboarding experiment settle after our last sync?"),
            ("Maya Chen", "Activation stayed at sixty-three percent after expanding to twenty-five percent of signups. The biggest drop-off now happens after week two, when users have fifteen or twenty meetings recorded and want to share notes with teammates who don't use Fireflies yet."),
            ("Alex Morgan", "Right, and that ties directly into transcript export. Right now people copy-paste summaries into Notion or Google Docs by hand. We had over two hundred support tickets last month asking for clean Markdown and PDF exports with timestamps and action items included."),
            ("Sam Rivera", "Exporting a single meeting to Markdown is trivial—we can render that synchronously in under fifty milliseconds. Bulk export of fifty meetings as a zip or formatted PDF is heavier, so we'd want an async job queue with an email or toast notification when the archive is ready."),
            ("Raksham Sharma", "Let's check capacity. If Sam and one backend engineer own SAML SSO and audit logging for February, who is left for export and mobile polish?"),
            ("Alex Morgan", "I can take single-meeting Markdown and PDF export in the first two weeks of February, and then pair with Sam on bulk export in early March. That leaves mobile offline caching for late March."),
            ("Priya Kapoor", "Wait—what about custom workspace branding? Two agencies asked if they can put their logo on shared recap links."),
            ("Maya Chen", "Honestly, custom branding touches every email template, shared link header, and PDF cover page. If we squeeze that into Q1, either SSO testing or export quality will slip."),
            ("Raksham Sharma", "I agree with Maya. Let's make an explicit call: custom workspace branding and white-labeling move to Q2. Our Q1 pillars are SAML SSO with audit logs in February, transcript export in March, and mobile offline caching as our stretch goal."),
            ("Sam Rivera", "That scope feels realistic. One technical note on audit logs: we should log meeting visibility changes, exports, and role updates in an append-only table with ninety-day retention by default, and expose CSV download for workspace admins."),
            ("Maya Chen", "I'll have the SSO admin settings and export modal wireframes ready for review by Wednesday afternoon. Priya, can you share the exact Okta and Google Workspace fields those three LOI customers use?"),
            ("Priya Kapoor", "Yes, I'll send the IT checklist from all three accounts right after this call and confirm their March first pilot dates."),
            ("Alex Morgan", "I'll write up the technical RFC for the PDF renderer and background export worker by Friday so we can size the March sprint accurately."),
            ("Raksham Sharma", "Awesome. I'll publish the finalized Q1 roadmap deck to Confluence today and link the RFCs. Thanks everyone—let's reconvene next Thursday to review Maya's SSO mocks."),
        ] * 4,
    },
    {
        "title": "Engineering Sprint Review",
        "source": "meet",
        "visibility": "workspace",
        "hosted": False,
        "shared": False,
        "hours_ago": 14,
        "participant_indices": [0, 2, 5, 7],
        "overview": "Engineering reviewed completed sprint work on idempotent queue workers, transcript search indexing, and player synchronization, and identified flaky integration test cleanup.",
        "summary": "The team demoed idempotent background import jobs, binary-search transcript playback synchronization, and parameterized query filtering. Jordan flagged intermittent SQLite lock contention during parallel test runs, and Ben proposed WAL mode plus connection timeout tuning. The team agreed to ship the release candidate after fixing two edge cases in timestamp validation.",
        "key_points": [
            "Idempotency keys eliminated duplicate transcript import retries",
            "Binary search keeps playback-to-transcript sync under 1ms per frame",
            "SQLite WAL mode and busy_timeout recommended for concurrent worker tests",
            "Two timestamp edge cases (HH:MM:SS rollover and multiline turns) fixed",
        ],
        "decisions": [
            "Enable SQLite WAL mode in development and test engines where supported",
            "Promote release candidate to staging after Friday regression suite passes",
        ],
        "chapters": [
            ("Queue Idempotency Demo", 0.0),
            ("Transcript Sync & Search", 0.35),
            ("SQLite Concurrency & Next Sprint", 0.7),
        ],
        "tasks": [
            ("Jordan Lee", "Add WAL mode and busy_timeout configuration to test fixtures"),
            ("Ben Foster", "Write edge-case tests for HH:MM:SS timestamps over 60 minutes"),
            ("Alex Morgan", "Verify staging deployment checklist before Friday release"),
        ],
        "turns": [
            ("Alex Morgan", "Welcome to the Engineering Sprint Review. Let's walk through what shipped this sprint, starting with the import queue fix. Jordan, how did the idempotency key rollout behave in staging?"),
            ("Jordan Lee", "Much better. Previously, when a worker took longer than thirty seconds to parse a large transcript, the broker redelivered the message and two workers inserted duplicate segments. Now every import job carries a deterministic UUID key, and the worker checks a unique constraint before writing."),
            ("Ben Foster", "Did we see any deadlocks when two workers hit the same job key simultaneously?"),
            ("Jordan Lee", "No deadlocks, just a clean integrity error on the second worker, which logs a warning and acknowledges the message. However, during parallel test runs we did see occasional SQLite database-is-locked errors when four threads wrote at once."),
            ("Raksham Sharma", "We can reduce that immediately by increasing the SQLite connection timeout and enabling WAL journal mode so readers never block writers."),
            ("Alex Morgan", "Good call. Next up is the meeting detail workspace and simulated player. Raksham, how is the synchronization holding up on longer transcripts?"),
            ("Raksham Sharma", "Really well. We replaced the linear scan with a binary search over sorted half-open intervals, and we memoized individual transcript rows so the list doesn't re-render on every animation frame. Even with five hundred segments, CPU usage stays flat."),
            ("Ben Foster", "I tested rapid seeking and playback speed switching between 0.5x and 2x. One small detail: if a user types Space while focused in the transcript search input, we made sure the global shortcut handler ignores editable elements."),
            ("Jordan Lee", "Nice catch. What about transcript formats with hours over sixty minutes, like 01:15:30?"),
            ("Ben Foster", "I found a regex edge case when brackets had extra whitespace, and I'm adding unit tests for multi-hour recordings today so we lock that down before Friday's staging deploy."),
            ("Alex Morgan", "Great work everyone. Let's get those two test additions merged by Thursday afternoon and cut the staging release Friday morning."),
        ] * 6,
    },
    {
        "title": "Client Requirement Discussion",
        "source": "zoom",
        "visibility": "private",
        "hosted": False,
        "shared": True,
        "hours_ago": 22,
        "participant_indices": [0, 4, 6],
        "overview": "Acme Corp outlined requirements for weekly regional sales call digests, role-based access for external contractors, and anonymized transcript exports.",
        "summary": "Nina and Sam walked through Acme Corp's regional sales workflow with Raksham. Acme needs weekly digest summaries grouped by region, strict separation between internal coaching notes and client-visible recaps, and PII redaction before exporting transcripts. The pilot will run for four weeks with two regional teams starting next Monday.",
        "key_points": [
            "Acme's regional leads spend 4 hours every Friday compiling call takeaways manually",
            "External contractors must only see meetings explicitly shared with them",
            "Transcript exports require optional email and phone number redaction",
            "Four-week pilot starts Monday with North America and EMEA teams",
        ],
        "decisions": [
            "Configure private default visibility for all Acme pilot meetings",
            "Deliver a weekly regional digest template before Friday",
        ],
        "chapters": [
            ("Current Sales Workflow", 0.0),
            ("Access Control & Privacy", 0.35),
            ("Export & Redaction Needs", 0.68),
            ("Pilot Timeline & Next Steps", 0.88),
        ],
        "tasks": [
            ("Nina Patel", "Share sample anonymized regional call transcripts by Thursday"),
            ("Raksham Sharma", "Configure private-by-default workspace permissions for Acme pilot"),
            ("Sam Rivera", "Draft PII redaction specification for exported transcripts"),
        ],
        "turns": [
            ("Sam Rivera", "Thanks for hopping on, Nina. Today we want to lock down the exact requirements for Acme Corp's four-week pilot so our engineering team doesn't build assumptions that miss your regional leads' workflow."),
            ("Nina Patel", "Happy to clarify. Right now, our twelve account executives run about sixty discovery calls a week across North America and EMEA. Every Friday afternoon, our two regional directors spend four hours skimming raw notes to compile a Monday morning forecast."),
            ("Raksham Sharma", "Are those sixty calls mostly Zoom, or a mix of Zoom and Google Meet?"),
            ("Nina Patel", "About eighty percent Zoom and twenty percent Google Meet, plus occasional uploaded call transcripts from field reps who record offline."),
            ("Sam Rivera", "Got it. On permissions, you mentioned external salesenablement contractors will review some calls. Should they have workspace-wide access or per-meeting sharing?"),
            ("Nina Patel", "Definitely per-meeting sharing only. Some enterprise prospects are under strict NDA, so contractors must never see a meeting unless a host explicitly grants them access."),
            ("Raksham Sharma", "That maps directly to our private visibility model. Meetings default to private, and explicit access rows control who can view transcripts, summaries, and action items."),
            ("Nina Patel", "Perfect. The other big requirement is export hygiene. Before a rep shares a transcript with a partner, we want email addresses and phone numbers optionally masked."),
            ("Sam Rivera", "We can spec a regex-based PII redaction pass for the export pipeline. Let's start the four-week pilot with North America and EMEA this Monday using anonymized sample calls first, then review metrics in two weeks."),
        ] * 10,
    },
    {
        "title": "System Architecture Review",
        "source": "teams",
        "visibility": "workspace",
        "hosted": True,
        "shared": False,
        "hours_ago": 36,
        "participant_indices": [0, 2, 5, 7],
        "overview": "Architecture review of the modular FastAPI monolith, repository pattern, SQLite transaction boundaries, and Phase 2 Groq AI adapter interface.",
        "summary": "The engineering team reviewed the backend architecture to ensure clean separation between routers, services, and repositories. They validated that meeting creation wraps transcript parsing, summary generation, chapters, and action items in a single SQLite transaction, and confirmed the SummaryGenerator protocol cleanly decouples deterministic Phase 1 extraction from future LLM calls.",
        "key_points": [
            "Routers handle HTTP validation; services own transactions; repositories own SQLAlchemy queries",
            "visible_meetings() acts as the single authorization boundary across all endpoints",
            "SummaryGenerator protocol allows swapping deterministic notes with Groq without schema changes",
            "selectinload() prevents N+1 queries on meeting participant lists",
        ],
        "decisions": [
            "Keep modular monolith architecture in FastAPI rather than splitting microservices",
            "Enforce explicit transaction rollback on any transcript parse or persistence failure",
        ],
        "chapters": [
            ("Layering & Transaction Boundaries", 0.0),
            ("Visibility & N+1 Prevention", 0.45),
            ("AI Adapter Extensibility", 0.78),
        ],
        "tasks": [
            ("Raksham Sharma", "Document architecture layers and transaction flow in PHASE_1_EXPLANATION.md"),
            ("Ben Foster", "Add regression test verifying 404 on private meetings across all sub-routes"),
        ],
        "turns": [
            ("Raksham Sharma", "Let's walk through the backend architecture before we freeze the API contract. Our goal is a clean modular monolith in FastAPI where routers, schemas, services, and repositories each have one clear job."),
            ("Ben Foster", "Looking at the meeting creation flow: if transcript parsing succeeds, we insert the meeting, participants, segments, summary, chapters, and tasks. What happens if inserting a chapter fails mid-way?"),
            ("Raksham Sharma", "Everything inside create_meeting_with_transcript runs in a single SQLAlchemy session transaction. If any step raises an exception, we call db.rollback() immediately so we never leave an orphan meeting without its transcript or summary."),
            ("Jordan Lee", "And how are we guaranteeing no private meeting leaks through nested endpoints like /transcript or /tasks?"),
            ("Alex Morgan", "Every single read endpoint calls get_accessible_meeting() or list_accessible_tasks(), both of which filter through visible_meetings() in library.py. If a user isn't the host, isn't in meeting_access, and the meeting isn't workspace-visible, the API returns 404."),
            ("Ben Foster", "What about N+1 queries when listing fifty meetings with five participants each?"),
            ("Raksham Sharma", "We attach selectinload(Meeting.participants) on the list and detail queries, so SQLAlchemy fetches all participants in two queries total instead of fifty-one."),
            ("Alex Morgan", "And for Phase 2 AI, keeping DeterministicSummaryService behind the SummaryGenerator protocol means we can plug in Groq later without touching the router or database models. Looks solid to me."),
        ] * 7,
    },
    {
        "title": "Daily Standup",
        "source": "meet",
        "visibility": "workspace",
        "hosted": True,
        "shared": False,
        "hours_ago": 2,
        "participant_indices": [0, 1, 2, 5],
        "overview": "Quick engineering and design standup covering typography fixes, sample dataset expansion, and end-to-end QA.",
        "summary": "The team shared brief updates: Raksham is bundling Inter locally to eliminate serif font fallbacks, Maya is polishing the Meeting Detail tabs and timeline player, Alex is verifying Swagger /docs routing, and Jordan is running regression tests on transcript search and task synchronization.",
        "key_points": [
            "Inter variable font being bundled locally via @fontsource-variable/inter",
            "Meeting Detail left panel organized into Summary, Action Items, and Chapters tabs",
            "FastAPI Swagger UI moving to /docs for standard developer ergonomics",
        ],
        "decisions": [
            "Freeze UI polish by 5 PM and run full browser regression pass",
        ],
        "chapters": [
            ("Frontend & Design Updates", 0.0),
            ("Backend & QA Updates", 0.52),
        ],
        "tasks": [
            ("Raksham Sharma", "Verify Inter font renders cleanly in headless browser computed styles"),
            ("Maya Chen", "Review spacing and contrast on Meeting Detail transcript rows"),
        ],
        "turns": [
            ("Raksham Sharma", "Morning everyone! Quick fifteen-minute standup. Yesterday I tracked down why the app showed a serif fallback font—the local build wasn't bundling Inter. Today I'm installing @fontsource-variable/inter and refining the Meeting Detail layout."),
            ("Maya Chen", "Morning! Yesterday I reviewed the Meeting Detail page and noticed the summary, chapters, and tasks stacked too tall. Today I'm switching the left panel to clean Summary, Action Items, and Chapters tabs and polishing the transcript row hover states."),
            ("Alex Morgan", "I noticed FastAPI had Swagger mounted at /api/docs instead of /docs. I'm updating main.py so /docs works out of the box and verifying all endpoints against the schema."),
            ("Jordan Lee", "And I'm running the full regression suite on transcript parsing, click-to-seek, playback speed, and task sync between Meeting Detail and Task Manager. No blockers on my side."),
            ("Raksham Sharma", "Awesome, let's sync right after QA finishes."),
        ] * 4,
    },
]


def expand_samples(bind=engine) -> dict[str, int]:
    """Idempotently insert 5 rich sample meetings without touching existing records."""
    now = utcnow().replace(microsecond=0)
    added = 0

    with Session(bind) as db, db.begin():
        existing_titles = {
            t.lower() for t in db.scalars(select(Meeting.title))
        }

        # Map existing participants by user_id or name
        participants_by_name = {
            p.name.lower(): p for p in db.scalars(select(Participant))
        }

        for spec in EXPANDED_MEETINGS:
            if spec["title"].lower() in existing_titles:
                continue

            names = [PEOPLE[idx] for idx in spec["participant_indices"]]
            meeting_participants = []
            for name in names:
                p = participants_by_name.get(name.lower())
                if p is None:
                    p = Participant(name=name)
                    db.add(p)
                    db.flush()
                    participants_by_name[name.lower()] = p
                meeting_participants.append(p)

            segments_data, total_duration = _build_turns(spec["turns"])
            host_id = 1 if spec["hosted"] else spec["participant_indices"][1] + 1

            meeting = Meeting(
                title=spec["title"],
                workspace_id=1,
                host_id=host_id,
                participants=meeting_participants,
                meeting_date=now - timedelta(hours=spec["hours_ago"]),
                duration_seconds=total_duration,
                source=spec["source"],
                visibility=spec["visibility"],
            )
            db.add(meeting)
            db.flush()

            if spec["shared"]:
                db.add(Access(meeting_id=meeting.id, user_id=1))

            for speaker, text, start, end in segments_data:
                db.add(
                    Segment(
                        meeting_id=meeting.id,
                        speaker_name=speaker,
                        text=text,
                        start_time=start,
                        end_time=end,
                    )
                )

            db.add(
                Summary(
                    meeting_id=meeting.id,
                    overview=spec["overview"],
                    summary=spec["summary"],
                    key_points=spec["key_points"],
                    decisions=spec["decisions"],
                )
            )

            # Build contiguous chapters aligned to segment boundaries
            chapter_specs = spec["chapters"]
            seg_count = len(segments_data)
            for idx, (ch_title, frac) in enumerate(chapter_specs):
                start_idx = min(seg_count - 1, int(frac * seg_count))
                if idx + 1 < len(chapter_specs):
                    next_frac = chapter_specs[idx + 1][1]
                    end_idx = max(start_idx + 1, int(next_frac * seg_count))
                else:
                    end_idx = seg_count
                ch_start = segments_data[start_idx][2]
                ch_end = segments_data[end_idx - 1][3]
                db.add(
                    Chapter(
                        meeting_id=meeting.id,
                        title=ch_title,
                        description=segments_data[start_idx][1][:180],
                        start_time=ch_start,
                        end_time=ch_end,
                    )
                )

            for assignee, task_title in spec["tasks"]:
                db.add(
                    Task(
                        meeting_id=meeting.id,
                        title=task_title,
                        assignee_name=assignee,
                        is_completed=False,
                    )
                )

            added += 1

        total = db.scalar(select(func.count()).select_from(Meeting)) or 0
        return {"added": added, "total": total}


if __name__ == "__main__":
    print(DB_FILE)
    print(expand_samples())
