import io
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

from app.database import get_db, make_engine
from app.main import app
from app.models import Meeting, Segment
from app.services.transcript_parser import TranscriptParseError, parse_transcript
from app.setup_db import initialize


class Phase2FeaturesTests(unittest.TestCase):
    def setUp(self):
        prev_ai = os.environ.get("AI_ENABLED")
        os.environ["AI_ENABLED"] = "false"
        self.addCleanup(
            lambda: os.environ.__setitem__("AI_ENABLED", prev_ai)
            if prev_ai is not None
            else os.environ.pop("AI_ENABLED", None)
        )
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.engine = make_engine(Path(folder.name) / "phase2_test.db")
        self.addCleanup(self.engine.dispose)
        initialize(self.engine)
        self.TestingSession = sessionmaker(self.engine, expire_on_commit=False)

        def override_get_db():
            with self.TestingSession() as session:
                yield session

        app.dependency_overrides[get_db] = override_get_db
        self.addCleanup(app.dependency_overrides.clear)
        self.client = TestClient(app)

    def test_phase2b_chat_crud_rag_citations_and_fallback(self):
        # Create chat session
        res = self.client.post("/api/chats", json={"context": {"type": "meeting", "meeting_id": 1}})
        self.assertEqual(res.status_code, 201)
        chat_id = res.json()["id"]

        with self.TestingSession() as db:
            seg = db.scalar(select(Segment).where(Segment.meeting_id == 1).order_by(Segment.start_time))
            seg_id = seg.id

        # Mock Groq response with valid + invalid citations
        with patch("app.services.retrieval.ask_fred_service.GroqClient.complete_json") as mock_llm:
            mock_llm.return_value = {
                "answer": "The onboarding pilot lifted activation to **63%**.",
                "citations": [{"source_id": "SOURCE_1"}, {"source_id": "SOURCE_999"}],
                "suggested_questions": ["What happened to invitations?"],
            }
            msg_res = self.client.post(
                f"/api/chats/{chat_id}/messages",
                json={"message": "What happened in the onboarding pilot?"},
            )
            self.assertEqual(msg_res.status_code, 200)
            data = msg_res.json()
            self.assertIn("63%", data["content"])
            self.assertEqual(len(data["citations"]), 1)
            self.assertEqual(data["citations"][0]["meeting_id"], 1)
            self.assertEqual(data["citations"][0]["segment_id"], seg_id)

        # Verify chat history persistence & auto-title
        detail = self.client.get(f"/api/chats/{chat_id}")
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(len(detail.json()["messages"]), 2)
        self.assertNotEqual(detail.json()["title"], "New Chat")

        # Fallback when Groq is disabled/unavailable
        fb_res = self.client.post(
            f"/api/chats/{chat_id}/messages",
            json={"message": "How many meetings are in this scope?"},
        )
        self.assertEqual(fb_res.status_code, 200)
        self.assertIn("currently unavailable", fb_res.json()["content"])

        # Rename & delete chat
        self.assertEqual(self.client.patch(f"/api/chats/{chat_id}", json={"title": "Onboarding Q&A"}).status_code, 200)
        self.assertEqual(self.client.delete(f"/api/chats/{chat_id}").status_code, 204)
        self.assertEqual(self.client.get(f"/api/chats/{chat_id}").status_code, 404)

    def test_phase2c_global_search_channels_favorites_tags_highlights_comments(self):
        # Global search with special characters & normal term
        special = self.client.get("/api/search?q=onboarding%20%22pilot%22*()")
        self.assertEqual(special.status_code, 200)
        self.assertGreaterEqual(special.json()["total"], 1)

        # Inaccessible private meeting must NOT appear in search
        with self.TestingSession() as db, db.begin():
            secret = Meeting(
                title="SecretZebraProject",
                workspace_id=1,
                host_id=2,
                meeting_date=db.get(Meeting, 1).meeting_date,
                duration_seconds=30,
                visibility="private",
                source="meet",
            )
            db.add(secret)
        sec_res = self.client.get("/api/search?q=SecretZebraProject")
        self.assertEqual(sec_res.json()["total"], 0)

        # Channels CRUD + meeting association
        ch = self.client.post("/api/channels", json={"name": "Product Syncs", "color": "#713BEB"}).json()
        cid = ch["id"]
        self.assertEqual(self.client.post(f"/api/channels/{cid}/meetings", json={"meeting_id": 1}).status_code, 201)
        ch_meetings = self.client.get(f"/api/channels/{cid}/meetings").json()
        self.assertEqual(ch_meetings["total"], 1)
        self.assertEqual(self.client.delete(f"/api/channels/{cid}").status_code, 204)
        # Deleting channel must NOT delete meeting
        self.assertEqual(self.client.get("/api/meetings/1").status_code, 200)

        # Favorites
        self.assertTrue(self.client.post("/api/meetings/1/favorite").json()["is_favorite"])
        favs = self.client.get("/api/meetings?favorites_only=true").json()
        self.assertEqual(favs["total"], 1)
        self.assertFalse(self.client.delete("/api/meetings/1/favorite").json()["is_favorite"])

        # Tags (case-insensitive dedup)
        self.client.post("/api/meetings/1/tags", json={"name": "Onboarding"})
        tags = self.client.post("/api/meetings/1/tags", json={"name": "onboarding"}).json()
        self.assertEqual(len(tags), 1)
        self.assertEqual(self.client.get("/api/meetings?tag=onboarding").json()["total"], 1)
        self.client.delete("/api/meetings/1/tags/Onboarding")

        # Highlights & Comments
        with self.TestingSession() as db:
            seg_id = db.scalar(select(Segment.id).where(Segment.meeting_id == 1))
        hl = self.client.post("/api/meetings/1/highlights", json={"segment_id": seg_id, "color": "purple"})
        self.assertEqual(hl.status_code, 200)
        self.assertEqual(len(self.client.get("/api/meetings/1/highlights").json()), 1)
        self.assertEqual(self.client.delete(f"/api/meetings/1/highlights/{seg_id}").status_code, 204)

        cm = self.client.post("/api/meetings/1/comments", json={"segment_id": seg_id, "content": "Important metric"})
        self.assertEqual(cm.status_code, 201)
        cm_id = cm.json()["id"]
        self.assertEqual(self.client.patch(f"/api/meetings/1/comments/{cm_id}", json={"content": "Updated metric"}).status_code, 200)
        self.assertEqual(self.client.delete(f"/api/meetings/1/comments/{cm_id}").status_code, 204)

    def test_phase2d_exports_analytics_and_vtt_json_parsers(self):
        # Exports: TXT, Markdown, PDF
        txt_res = self.client.get("/api/meetings/1/export/txt")
        self.assertEqual(txt_res.status_code, 200)
        self.assertIn("Product Team Weekly Sync", txt_res.text)

        md_res = self.client.get("/api/meetings/1/export/markdown")
        self.assertEqual(md_res.status_code, 200)
        self.assertIn("# Product Team Weekly Sync", md_res.text)

        pdf_res = self.client.get("/api/meetings/1/export/pdf")
        self.assertEqual(pdf_res.status_code, 200)
        self.assertTrue(pdf_res.content.startswith(b"%PDF"))

        # Analytics
        spk = self.client.get("/api/meetings/1/analytics").json()
        self.assertGreater(spk["total_words"], 0)
        self.assertGreater(len(spk["speakers"]), 0)

        ws = self.client.get("/api/analytics/workspace?range=all").json()
        self.assertEqual(ws["total_meetings"], 8)

        # VTT & JSON parsing
        vtt = """WEBVTT

00:00.000 --> 00:12.000
<v Raksham Sharma>Hello team, let's begin.</v>

00:12.000 --> 00:25.000
<v Maya Chen>Sounds good, let's review.</v>
"""
        parsed_vtt = parse_transcript(vtt, "vtt")
        self.assertEqual(len(parsed_vtt.segments), 2)
        self.assertEqual(parsed_vtt.segments[0].speaker_name, "Raksham Sharma")

        js = '{"segments": [{"speaker_name": "Alex", "start_time": 0, "end_time": 10, "text": "Hi"}, {"speaker_name": "Sam", "start_time": 10, "end_time": 22, "text": "Ready"}]}'
        parsed_json = parse_transcript(js, "json")
        self.assertEqual(len(parsed_json.segments), 2)
        self.assertEqual(parsed_json.duration_seconds, 22)

        with self.assertRaises(TranscriptParseError):
            parse_transcript("NOT A VTT HEADER", "vtt")
        with self.assertRaises(TranscriptParseError):
            parse_transcript("{bad json", "json")


if __name__ == "__main__":
    unittest.main()
