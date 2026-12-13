import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import MagicMock

from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.database import get_db, make_engine
from app.dependencies import CurrentUserContext, get_current_user
from app.main import app
from app.models import (
    Meeting,
    Segment,
    Summary,
    TranscriptComment,
    TranscriptHighlight,
)
from app.schemas.ai import (
    AIActionItem,
    AIChapter,
    AIDecision,
    AIKeyPoint,
    AIMeetingIntelligenceOutput,
    AIOpenQuestion,
)
from app.services.ai.groq_client import GroqClient, GroqClientError, GroqConfig
from app.services.ai.meeting_intelligence import process_meeting_intelligence
from app.setup_db import initialize


class TranscriptAndSummaryEditingTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.engine = make_engine(Path(folder.name) / "editing_test.db")
        self.addCleanup(self.engine.dispose)
        initialize(self.engine)
        self.TestingSession = sessionmaker(self.engine, expire_on_commit=False)

        def override_get_db():
            with self.TestingSession() as session:
                yield session

        app.dependency_overrides[get_db] = override_get_db
        self.addCleanup(app.dependency_overrides.clear)
        self.client = TestClient(app)

    def _create_meeting_with_segments(
        self, *, host_id: int = 1, visibility: str = "workspace"
    ) -> tuple[int, list[int]]:
        now = datetime.now(timezone.utc)
        with self.TestingSession() as db, db.begin():
            meeting = Meeting(
                title="Editable Sync",
                workspace_id=1,
                host_id=host_id,
                meeting_date=now,
                duration_seconds=90,
                source="upload",
                visibility=visibility,
                ai_status="completed",
                ai_provider="groq",
                ai_model="test-model",
                ai_processed_at=now,
            )
            db.add(meeting)
            db.flush()

            s1 = Segment(
                meeting_id=meeting.id,
                speaker_name="Raksham",
                start_time=0,
                end_time=30,
                text="Initial alpha discussion on billing.",
            )
            s2 = Segment(
                meeting_id=meeting.id,
                speaker_name="Raksham",
                start_time=30,
                end_time=60,
                text="We will deploy Razorpay on Friday.",
            )
            s3 = Segment(
                meeting_id=meeting.id,
                speaker_name="Maya",
                start_time=60,
                end_time=90,
                text="QA signoff is scheduled for Thursday.",
            )
            db.add_all([s1, s2, s3])
            db.flush()

            summary = Summary(
                meeting_id=meeting.id,
                overview="Original overview.",
                summary="Original detailed summary.",
                key_points=["Initial alpha discussion on billing."],
                decisions=["Deploy Razorpay on Friday."],
                generation_source="groq",
                key_points_evidence=[
                    {
                        "text": "Initial alpha discussion on billing.",
                        "source_segment_id": s1.id,
                        "timestamp": 0,
                    }
                ],
                decisions_evidence=[
                    {
                        "text": "Deploy Razorpay on Friday.",
                        "source_segment_id": s2.id,
                        "timestamp": 30,
                    }
                ],
                topics=["Billing", "Deployment"],
                open_questions=[
                    {
                        "text": "Who monitors Friday rollout?",
                        "source_segment_id": s2.id,
                        "timestamp": 30,
                    }
                ],
            )
            db.add(summary)
            db.flush()

            db.add(
                TranscriptHighlight(
                    meeting_id=meeting.id,
                    segment_id=s1.id,
                    user_id=1,
                    color="purple",
                )
            )
            db.add(
                TranscriptComment(
                    meeting_id=meeting.id,
                    segment_id=s1.id,
                    user_id=1,
                    content="Double check invoice tax rate",
                )
            )
            return meeting.id, [s1.id, s2.id, s3.id]

    def test_edit_transcript_text_and_speaker_preserves_ids_timestamps_annotations(self):
        meeting_id, seg_ids = self._create_meeting_with_segments()
        s1_id, s2_id, _ = seg_ids

        res = self.client.patch(
            f"/api/meetings/{meeting_id}/transcript/{s1_id}",
            json={
                "speaker_name": "Raksham Sharma",
                "text": "Updated quantumledger architecture review.",
            },
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["id"], s1_id)
        self.assertEqual(body["meeting_id"], meeting_id)
        self.assertEqual(body["start_time"], 0)
        self.assertEqual(body["end_time"], 30)
        self.assertEqual(body["speaker_name"], "Raksham Sharma")
        self.assertEqual(body["text"], "Updated quantumledger architecture review.")
        self.assertTrue(body["is_edited"])
        self.assertIsNotNone(body["edited_at"])

        # Second segment with old speaker "Raksham" was NOT bulk-renamed by default
        transcript = self.client.get(f"/api/meetings/{meeting_id}/transcript").json()
        s2_after = next(item for item in transcript if item["id"] == s2_id)
        self.assertEqual(s2_after["speaker_name"], "Raksham")

        # Annotations preserved
        with self.TestingSession() as db:
            hl = db.query(TranscriptHighlight).filter_by(segment_id=s1_id).first()
            cm = db.query(TranscriptComment).filter_by(segment_id=s1_id).first()
            self.assertIsNotNone(hl)
            self.assertEqual(hl.color, "purple")
            self.assertIsNotNone(cm)
            self.assertEqual(cm.content, "Double check invoice tax rate")

        # Outdated AI notes flag set
        summary = self.client.get(f"/api/meetings/{meeting_id}/summary").json()
        self.assertTrue(summary["ai_notes_outdated"])

    def test_bulk_speaker_correction_when_explicitly_enabled(self):
        meeting_id, seg_ids = self._create_meeting_with_segments()
        s1_id, s2_id, s3_id = seg_ids

        res = self.client.patch(
            f"/api/meetings/{meeting_id}/transcript/{s1_id}",
            json={
                "speaker_name": "Raksham Sharma",
                "text": "Initial alpha discussion on billing.",
                "apply_to_all_matching_speaker": True,
            },
        )
        self.assertEqual(res.status_code, 200)

        transcript = self.client.get(f"/api/meetings/{meeting_id}/transcript").json()
        speakers = {item["id"]: item["speaker_name"] for item in transcript}
        self.assertEqual(speakers[s1_id], "Raksham Sharma")
        self.assertEqual(speakers[s2_id], "Raksham Sharma")
        self.assertEqual(speakers[s3_id], "Maya")

    def test_reject_empty_and_whitespace_transcript_edits(self):
        meeting_id, seg_ids = self._create_meeting_with_segments()
        s1_id = seg_ids[0]

        res_empty = self.client.patch(
            f"/api/meetings/{meeting_id}/transcript/{s1_id}",
            json={"speaker_name": "Raksham", "text": "   \n  "},
        )
        self.assertEqual(res_empty.status_code, 422)

        res_empty_speaker = self.client.patch(
            f"/api/meetings/{meeting_id}/transcript/{s1_id}",
            json={"speaker_name": "  ", "text": "Valid text"},
        )
        self.assertEqual(res_empty_speaker.status_code, 422)

    def test_reject_cross_meeting_segment_and_unauthorized_edits(self):
        m1_id, m1_segs = self._create_meeting_with_segments(host_id=1)
        m2_id, m2_segs = self._create_meeting_with_segments(host_id=1)

        # Cross-meeting segment reference
        res_cross = self.client.patch(
            f"/api/meetings/{m1_id}/transcript/{m2_segs[0]}",
            json={"speaker_name": "Raksham", "text": "Cross meeting attempt"},
        )
        self.assertEqual(res_cross.status_code, 404)

        # Unauthorized user (user_id=2 on meeting hosted by user_id=1)
        app.dependency_overrides[get_current_user] = lambda: CurrentUserContext(
            id=2,
            name="Rahul Verma",
            email="rahul@technova.com",
            role="Member",
            workspace_id=1,
            workspace_name="TechNova",
            avatar_url=None,
        )
        res_unauth_seg = self.client.patch(
            f"/api/meetings/{m1_id}/transcript/{m1_segs[0]}",
            json={"speaker_name": "Rahul", "text": "Unauthorized edit"},
        )
        self.assertEqual(res_unauth_seg.status_code, 403)

        res_unauth_sum = self.client.patch(
            f"/api/meetings/{m1_id}/summary",
            json={"overview": "Unauthorized overview"},
        )
        self.assertEqual(res_unauth_sum.status_code, 403)

    def test_fts5_sync_export_and_analytics_after_transcript_edit(self):
        meeting_id, seg_ids = self._create_meeting_with_segments()
        s1_id = seg_ids[0]

        res = self.client.patch(
            f"/api/meetings/{meeting_id}/transcript/{s1_id}",
            json={
                "speaker_name": "Raksham S.",
                "text": "Migrated hyperionledger settlement pipeline.",
            },
        )
        self.assertEqual(res.status_code, 200)

        # New term found in global search; old unique term removed
        search_new = self.client.get("/api/search?q=hyperionledger").json()
        self.assertTrue(
            any(
                item["meeting_id"] == meeting_id and "hyperionledger" in item["snippet"].lower()
                for item in search_new["items"]
            )
        )
        search_old = self.client.get("/api/search?q=alpha").json()
        self.assertFalse(
            any(
                item["meeting_id"] == meeting_id and item["source_type"] == "transcript"
                for item in search_old["items"]
            )
        )

        # Analytics reflects updated speaker
        analytics = self.client.get(f"/api/meetings/{meeting_id}/analytics").json()
        speaker_names = {sp["speaker_name"] for sp in analytics["speakers"]}
        self.assertIn("Raksham S.", speaker_names)

        # TXT & PDF exports include updated transcript
        txt_export = self.client.get(f"/api/meetings/{meeting_id}/export/txt")
        self.assertEqual(txt_export.status_code, 200)
        self.assertIn("hyperionledger", txt_export.text)
        self.assertIn("Raksham S.", txt_export.text)

        pdf_export = self.client.get(f"/api/meetings/{meeting_id}/export/pdf")
        self.assertEqual(pdf_export.status_code, 200)
        self.assertTrue(pdf_export.content.startswith(b"%PDF"))

    def test_manual_summary_editing_citations_fts5_and_exports(self):
        meeting_id, seg_ids = self._create_meeting_with_segments()
        m2_id, m2_segs = self._create_meeting_with_segments()
        s1_id, _, _ = seg_ids

        # Partial update: keep decisions/topics untouched, edit overview, summary, and key_points
        # Keep first key_point unchanged (citation preserved), add a new changed key_point (no citation)
        res = self.client.patch(
            f"/api/meetings/{meeting_id}/summary",
            json={
                "overview": "Manually refined zephyrgate overview.",
                "summary": "Updated detailed summary with exact milestones.",
                "key_points": [
                    "Initial alpha discussion on billing.",
                    "Added custom manual takeaway.",
                ],
                "topics": ["Billing", "Release Readiness"],
            },
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body["is_manually_edited"])
        self.assertIsNotNone(body["edited_at"])
        self.assertEqual(body["overview"], "Manually refined zephyrgate overview.")
        self.assertEqual(body["summary"], "Updated detailed summary with exact milestones.")
        self.assertEqual(body["decisions"], ["Deploy Razorpay on Friday."])
        self.assertEqual(body["topics"], ["Billing", "Release Readiness"])

        # Unchanged key point preserved citation; changed key point has null citation
        kp_ev = body["key_points_evidence"]
        self.assertEqual(len(kp_ev), 2)
        self.assertEqual(kp_ev[0]["source_segment_id"], s1_id)
        self.assertEqual(kp_ev[0]["timestamp"], 0)
        self.assertIsNone(kp_ev[1]["source_segment_id"])

        # Cross-meeting citation in summary update must be rejected (422)
        res_bad_cit = self.client.patch(
            f"/api/meetings/{meeting_id}/summary",
            json={
                "decisions": [
                    {
                        "text": "Invalid cross-meeting decision",
                        "source_segment_id": m2_segs[0],
                    }
                ]
            },
        )
        self.assertEqual(res_bad_cit.status_code, 422)

        # Persisted across subsequent GET & searchable in FTS5 & present in exports
        fetched = self.client.get(f"/api/meetings/{meeting_id}/summary").json()
        self.assertTrue(fetched["is_manually_edited"])
        self.assertEqual(fetched["overview"], "Manually refined zephyrgate overview.")

        search_res = self.client.get("/api/search?q=zephyrgate").json()
        self.assertTrue(any(item["meeting_id"] == meeting_id for item in search_res["items"]))

        md_res = self.client.get(f"/api/meetings/{meeting_id}/export/markdown")
        self.assertIn("Manually refined zephyrgate overview.", md_res.text)

    def test_manual_edits_preserved_on_ai_failure_and_concurrent_edit(self):
        meeting_id, seg_ids = self._create_meeting_with_segments()

        # Manually edit summary
        res = self.client.patch(
            f"/api/meetings/{meeting_id}/summary",
            json={"overview": "Protected manual overview."},
        )
        self.assertEqual(res.status_code, 200)

        # Simulate failed AI regeneration
        failing_client = MagicMock(spec=GroqClient)
        failing_client.config = GroqConfig(
            api_key="test",
            model="test-model",
            enabled=True,
            timeout_seconds=10,
            max_retries=0,
        )
        failing_client.complete_json.side_effect = GroqClientError(
            "timeout", "Timed out"
        )
        process_meeting_intelligence(
            meeting_id,
            session_factory=self.TestingSession,
            client=failing_client,
            is_regeneration=True,
        )

        after_fail = self.client.get(f"/api/meetings/{meeting_id}/summary").json()
        self.assertEqual(after_fail["overview"], "Protected manual overview.")
        self.assertTrue(after_fail["is_manually_edited"])

        # Simulate concurrent manual edit occurring while AI job is in flight
        def edit_during_ai_call(**_kwargs):
            with self.TestingSession() as db, db.begin():
                s = db.query(Summary).filter_by(meeting_id=meeting_id).first()
                s.overview = "Concurrent manual edit wins."
                s.is_manually_edited = True
                s.edited_at = datetime.now(timezone.utc) + timedelta(seconds=5)
            return {
                "overview": "Stale AI overview that must not overwrite.",
                "summary": "Stale AI summary.",
                "key_points": [{"text": "Stale point", "source_segment_id": seg_ids[0]}],
                "decisions": [{"text": "Stale decision", "source_segment_id": seg_ids[0]}],
                "action_items": [{"title": "Stale task", "source_segment_id": seg_ids[0]}],
                "chapters": [
                    {
                        "title": "Stale chapter",
                        "description": "Stale",
                        "start_segment_id": seg_ids[0],
                        "end_segment_id": seg_ids[-1],
                    }
                ],
                "topics": ["Stale"],
                "open_questions": [{"text": "Stale?", "source_segment_id": seg_ids[0]}],
            }

        slow_client = MagicMock(spec=GroqClient)
        slow_client.config = failing_client.config
        slow_client.complete_json.side_effect = edit_during_ai_call
        process_meeting_intelligence(
            meeting_id,
            session_factory=self.TestingSession,
            client=slow_client,
            is_regeneration=True,
        )

        after_concurrent = self.client.get(f"/api/meetings/{meeting_id}/summary").json()
        self.assertEqual(after_concurrent["overview"], "Concurrent manual edit wins.")
        self.assertTrue(after_concurrent["is_manually_edited"])


if __name__ == "__main__":
    unittest.main()
