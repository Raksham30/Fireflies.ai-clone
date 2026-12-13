import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

from app.database import get_db, make_engine
from app.main import app
from app.models import Chapter, Meeting, Segment, Summary, Task
from app.schemas.ai import (
    AIActionItem,
    AIChapter,
    AIDecision,
    AIKeyPoint,
    AIMeetingIntelligenceOutput,
    AIOpenQuestion,
)
from app.services.ai.groq_client import GroqClient, GroqClientError, GroqConfig
from app.services.ai.meeting_intelligence import (
    _acquire_meeting,
    _release_meeting,
    process_meeting_intelligence,
)
from app.services.ai.response_validator import validate_ai_output
from app.services.ai.transcript_chunker import chunk_segments
from app.setup_db import initialize


class AIIntelligenceTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.engine = make_engine(Path(folder.name) / "ai_test.db")
        self.addCleanup(self.engine.dispose)
        initialize(self.engine)
        self.TestingSession = sessionmaker(self.engine, expire_on_commit=False)

        def override_get_db():
            with self.TestingSession() as session:
                yield session

        app.dependency_overrides[get_db] = override_get_db
        self.addCleanup(app.dependency_overrides.clear)
        self.client = TestClient(app)

    def _create_test_meeting(self) -> int:
        with self.TestingSession() as db, db.begin():
            m = Meeting(
                title="AI Test Sync",
                workspace_id=1,
                host_id=1,
                meeting_date=db.get(Meeting, 1).meeting_date,
                duration_seconds=45,
                source="upload",
                visibility="private",
                ai_status="pending",
            )
            db.add(m)
            db.flush()
            db.add_all(
                [
                    Segment(meeting_id=m.id, speaker_name="Raksham Sharma", start_time=0, end_time=15, text="Let's review deployment."),
                    Segment(meeting_id=m.id, speaker_name="Maya Chen", start_time=15, end_time=30, text="We agreed to ship on Friday."),
                    Segment(meeting_id=m.id, speaker_name="Raksham Sharma", start_time=30, end_time=45, text="I will prepare the checklist tomorrow."),
                ]
            )
            return m.id

    def test_successful_structured_ai_generation_and_validation(self):
        mid = self._create_test_meeting()
        with self.TestingSession() as db:
            segs = list(db.scalars(select(Segment).where(Segment.meeting_id == mid).order_by(Segment.start_time)))

        mock_client = MagicMock(spec=GroqClient)
        mock_client.config = GroqConfig(enabled=True, api_key="test", model="openai/gpt-oss-120b", timeout_seconds=30, max_retries=1)
        mock_client.complete_json.return_value = {
            "overview": "The team reviewed deployment readiness and agreed to ship on Friday.",
            "summary": "Raksham and Maya reviewed deployment tasks and confirmed Friday release.",
            "key_points": [
                {"text": "Deployment checklist is needed", "source_segment_id": segs[0].id},
                {"text": "Invalid segment ref test", "source_segment_id": 999999},
            ],
            "decisions": [
                {"text": "Team agreed to ship on Friday.", "source_segment_id": segs[1].id},
            ],
            "action_items": [
                {"title": "Prepare the checklist", "assignee_name": "Raksham", "due_date": "2026-12-13", "source_segment_id": segs[2].id},
                {"title": "Prepare the checklist", "assignee_name": "Raksham", "due_date": "2026-12-13", "source_segment_id": segs[2].id},
                {"title": "Verify unknown assignee", "assignee_name": "Ghost User", "due_date": "bad-date", "source_segment_id": segs[0].id},
            ],
            "chapters": [
                {"title": "Deployment Review", "description": "Initial discussion", "start_segment_id": segs[0].id, "end_segment_id": segs[1].id},
                {"title": "Checklist & Next Steps", "description": "Action items", "start_segment_id": segs[2].id, "end_segment_id": segs[2].id},
            ],
            "topics": ["Deployment", "Deployment", "Release"],
            "open_questions": [{"text": "Who monitors Friday launch?", "source_segment_id": segs[1].id}],
        }

        process_meeting_intelligence(mid, session_factory=self.TestingSession, client=mock_client)

        with self.TestingSession() as db:
            m = db.get(Meeting, mid)
            self.assertEqual(m.ai_status, "completed")
            self.assertEqual(m.ai_provider, "groq")
            summary = db.scalar(select(Summary).where(Summary.meeting_id == mid))
            self.assertEqual(summary.generation_source, "groq")
            self.assertEqual(summary.topics, ["Deployment", "Release"])
            self.assertIsNone(summary.key_points_evidence[1]["source_segment_id"])
            self.assertEqual(summary.key_points_evidence[0]["timestamp"], 0)

            tasks = list(db.scalars(select(Task).where(Task.meeting_id == mid)))
            self.assertEqual(len(tasks), 2)  # Deduplicated
            checklist_task = next(t for t in tasks if t.title == "Prepare the checklist")
            self.assertEqual(checklist_task.assignee_name, "Raksham Sharma")
            self.assertEqual(str(checklist_task.due_date), "2026-12-13")
            ghost_task = next(t for t in tasks if t.title == "Verify unknown assignee")
            self.assertIsNone(ghost_task.assignee_name)
            self.assertIsNone(ghost_task.due_date)

            chapters = list(db.scalars(select(Chapter).where(Chapter.meeting_id == mid).order_by(Chapter.start_time)))
            self.assertEqual(chapters[0].start_time, 0)
            self.assertEqual(chapters[-1].end_time, 45)

    def test_fallback_on_missing_key_timeout_rate_limit_and_invalid_json(self):
        for err_code in ("missing_api_key", "timeout", "rate_limited", "invalid_json"):
            mid = self._create_test_meeting()
            mock_client = MagicMock(spec=GroqClient)
            mock_client.config = GroqConfig(enabled=True, api_key="", model="openai/gpt-oss-120b", timeout_seconds=30, max_retries=0)
            mock_client.complete_json.side_effect = GroqClientError(err_code, "Simulated failure")

            process_meeting_intelligence(mid, session_factory=self.TestingSession, client=mock_client)

            with self.TestingSession() as db:
                m = db.get(Meeting, mid)
                self.assertEqual(m.ai_status, "fallback")
                self.assertEqual(m.ai_provider, "deterministic")
                self.assertEqual(m.ai_error_code, err_code)
                summary = db.scalar(select(Summary).where(Summary.meeting_id == mid))
                self.assertIsNotNone(summary)
                self.assertEqual(summary.generation_source, "deterministic")

    def test_regeneration_preserves_manual_edited_completed_tasks_and_old_notes_on_failure(self):
        mid = self._create_test_meeting()
        with self.TestingSession() as db, db.begin():
            db.add(Summary(meeting_id=mid, overview="Old overview", summary="Old summary", key_points=["Old point"], decisions=[], generation_source="groq"))
            db.add(Task(meeting_id=mid, title="Manual task", generation_source="manual", is_completed=False))
            db.add(Task(meeting_id=mid, title="Edited AI task", generation_source="groq", is_user_modified=True, is_completed=False))
            db.add(Task(meeting_id=mid, title="Completed AI task", generation_source="groq", is_user_modified=False, is_completed=True))
            db.add(Task(meeting_id=mid, title="Stale AI task", generation_source="groq", is_user_modified=False, is_completed=False))

        # Failed regeneration must preserve old notes and all tasks
        failing_client = MagicMock(spec=GroqClient)
        failing_client.config = GroqConfig(enabled=True, api_key="k", model="openai/gpt-oss-120b", timeout_seconds=10, max_retries=0)
        failing_client.complete_json.side_effect = GroqClientError("timeout", "Timeout")
        process_meeting_intelligence(mid, session_factory=self.TestingSession, client=failing_client, is_regeneration=True, extract_action_items=True)

        with self.TestingSession() as db:
            self.assertEqual(db.scalar(select(Summary).where(Summary.meeting_id == mid)).overview, "Old overview")
            self.assertEqual(len(list(db.scalars(select(Task).where(Task.meeting_id == mid)))), 4)

        # Successful regeneration with extract_action_items=True preserves manual/edited/completed tasks
        ok_client = MagicMock(spec=GroqClient)
        ok_client.config = GroqConfig(enabled=True, api_key="k", model="openai/gpt-oss-120b", timeout_seconds=10, max_retries=0)
        ok_client.complete_json.return_value = {
            "overview": "Refreshed overview.",
            "summary": "Refreshed summary.",
            "key_points": [],
            "decisions": [],
            "action_items": [{"title": "Brand new AI task", "assignee_name": None, "due_date": None, "source_segment_id": None}],
            "chapters": [],
            "topics": [],
            "open_questions": [],
        }
        process_meeting_intelligence(mid, session_factory=self.TestingSession, client=ok_client, is_regeneration=True, extract_action_items=True)

        with self.TestingSession() as db:
            self.assertEqual(db.scalar(select(Summary).where(Summary.meeting_id == mid)).overview, "Refreshed overview.")
            titles = {t.title for t in db.scalars(select(Task).where(Task.meeting_id == mid))}
            self.assertIn("Manual task", titles)
            self.assertIn("Edited AI task", titles)
            self.assertIn("Completed AI task", titles)
            self.assertIn("Brand new AI task", titles)
            self.assertNotIn("Stale AI task", titles)

    def test_concurrent_regeneration_and_permissions_and_long_chunking(self):
        # Test chunker
        segs = [
            Segment(id=i, meeting_id=1, speaker_name="Raksham", start_time=i * 10, end_time=(i + 1) * 10, text="word " * 100)
            for i in range(1, 25)
        ]
        chunks = chunk_segments(segs, token_budget=600, overlap_segments=1)
        self.assertGreater(len(chunks), 1)

        # Non-host cannot regenerate meeting 2 (hosted by user 4)
        res = self.client.post("/api/meetings/2/ai/regenerate", json={"extract_action_items": False})
        self.assertEqual(res.status_code, 403)

        # Status endpoint works for accessible meeting, 404 for unknown
        st = self.client.get("/api/meetings/1/ai/status")
        self.assertEqual(st.status_code, 200)
        self.assertEqual(self.client.get("/api/meetings/9999/ai/status").status_code, 404)

        # Concurrent guard returns 409
        self.assertTrue(_acquire_meeting(1))
        try:
            conflict = self.client.post("/api/meetings/1/ai/regenerate", json={"extract_action_items": False})
            self.assertEqual(conflict.status_code, 409)
        finally:
            _release_meeting(1)

    @patch("app.routers.meetings.process_meeting_intelligence")
    def test_post_meeting_creates_immediately_and_schedules_background_ai(self, mock_bg):
        res = self.client.post(
            "/api/meetings",
            json={
                "title": "Async AI Test",
                "meeting_date": "2026-12-12T10:00:00Z",
                "participants": ["Raksham Sharma"],
                "raw_transcript": "[00:00] Raksham Sharma: Hello team.",
                "source": "upload",
            },
        )
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["ai_status"], "pending")
        self.assertTrue(mock_bg.called)


if __name__ == "__main__":
    unittest.main()
