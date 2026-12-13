import tempfile
import unittest
from datetime import date, datetime, timezone
from pathlib import Path
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.database import get_db, make_engine
from app.main import app
from app.models import ChatMessage, ChatSession, Meeting, Segment, Task
from app.schemas.chat import ChatContext
from app.services.ai.groq_client import GroqClient, GroqConfig
from app.services.retrieval.ask_fred_service import answer_question
from app.services.retrieval.citation_validator import (
    extract_inline_source_ids,
    strip_internal_citation_tokens,
)
from app.services.retrieval.query_processor import (
    explicitly_refers_to_current_user,
    gather_structured_facts,
    rewrite_question_with_history,
)
from app.setup_db import initialize


class AskFredMemoryAndCitationTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.engine = make_engine(Path(folder.name) / "fred_memory_test.db")
        self.addCleanup(self.engine.dispose)
        initialize(self.engine)
        self.TestingSession = sessionmaker(self.engine, expire_on_commit=False)

        def override_get_db():
            with self.TestingSession() as session:
                yield session

        app.dependency_overrides[get_db] = override_get_db
        self.addCleanup(app.dependency_overrides.clear)
        self.client = TestClient(app)

        self.meeting_id = self._seed_medilink_meeting()

    def _seed_medilink_meeting(self) -> int:
        now = datetime.now(timezone.utc)
        with self.TestingSession() as db, db.begin():
            meeting = Meeting(
                title="MediLink Production Readiness Review",
                workspace_id=1,
                host_id=1,
                meeting_date=now,
                duration_seconds=300,
                source="upload",
                visibility="workspace",
                ai_status="completed",
            )
            db.add(meeting)
            db.flush()

            db.add_all(
                [
                    Segment(
                        meeting_id=meeting.id,
                        speaker_name="Raksham Sharma",
                        start_time=120,
                        end_time=150,
                        text="I will complete Razorpay payment verification by December 15, 2026.",
                    ),
                    Segment(
                        meeting_id=meeting.id,
                        speaker_name="Aman Gupta",
                        start_time=210,
                        end_time=240,
                        text="I will deploy the backend services on Render by December 17, 2026.",
                    ),
                    Segment(
                        meeting_id=meeting.id,
                        speaker_name="Priya Kapoor",
                        start_time=250,
                        end_time=275,
                        text="I will deploy the frontend on Vercel by December 17, 2026.",
                    ),
                    Segment(
                        meeting_id=meeting.id,
                        speaker_name="Rahul Verma",
                        start_time=275,
                        end_time=300,
                        text="We rejected Stripe because switching providers would delay the launch and raise integration costs.",
                    ),
                ]
            )
            db.add_all(
                [
                    Task(
                        meeting_id=meeting.id,
                        title="Complete Razorpay payment verification",
                        assignee_name="Raksham Sharma",
                        due_date=date(2026, 12, 15),
                        is_completed=False,
                    ),
                    Task(
                        meeting_id=meeting.id,
                        title="Deploy backend services on Render",
                        assignee_name="Aman Gupta",
                        due_date=date(2026, 12, 17),
                        is_completed=False,
                    ),
                    Task(
                        meeting_id=meeting.id,
                        title="Deploy frontend on Vercel",
                        assignee_name="Priya Kapoor",
                        due_date=date(2026, 12, 17),
                        is_completed=False,
                    ),
                    Task(
                        meeting_id=meeting.id,
                        title="Payment failure handling",
                        assignee_name="Rahul Verma",
                        due_date=date(2026, 12, 16),
                        is_completed=False,
                    ),
                    Task(
                        meeting_id=meeting.id,
                        title="Database index investigation",
                        assignee_name="Rahul Verma",
                        due_date=date(2026, 12, 20),
                        is_completed=False,
                    ),
                ]
            )
            return meeting.id

    def _mock_client(self, responses: list[dict]) -> MagicMock:
        mock = MagicMock(spec=GroqClient)
        mock.config = GroqConfig(
            enabled=True,
            api_key="test",
            model="test-model",
            timeout_seconds=10,
            max_retries=0,
        )
        mock.complete_json.side_effect = responses
        return mock

    def test_explicit_current_user_detection(self):
        self.assertTrue(explicitly_refers_to_current_user("What are my deadlines?", "Raksham Sharma"))
        self.assertTrue(explicitly_refers_to_current_user("What tasks are assigned to me?", "Raksham Sharma"))
        self.assertTrue(explicitly_refers_to_current_user("What is Raksham's deadline?", "Raksham Sharma"))
        self.assertFalse(explicitly_refers_to_current_user("What is his deadline?", "Raksham Sharma"))
        self.assertFalse(explicitly_refers_to_current_user("What is her deadline?", "Raksham Sharma"))
        self.assertFalse(explicitly_refers_to_current_user("What is Aman's deadline?", "Raksham Sharma"))
        self.assertFalse(explicitly_refers_to_current_user("What is the deadline for backend deployment?", "Raksham Sharma"))

    def test_a_b_c_d_follow_up_coreference_and_no_current_user_bias(self):
        ctx = ChatContext(type="meeting", meeting_id=self.meeting_id)

        # Test A: Aman backend deployment -> "What is his deadline?" -> "Which platform will he use?"
        client_a = self._mock_client(
            [
                {
                    "standalone_question": "What is Aman Gupta's deadline for backend deployment?",
                    "referenced_person": "Aman Gupta",
                    "referenced_task": "Backend deployment",
                    "is_follow_up": True,
                    "requires_clarification": False,
                },
                {
                    "answer": "Aman Gupta's backend deployment deadline is December 17, 2026 【SOURCE_2】.",
                    "citations": [],
                    "suggested_questions": ["Which platform will he use?"],
                },
            ]
        )
        with self.TestingSession() as db:
            res_a = answer_question(
                db,
                question="What is his deadline?",
                user_id=1,
                user_name="Raksham Sharma",
                workspace_id=1,
                context=ctx,
                history=[
                    ("user", "Who is responsible for backend deployment?"),
                    ("assistant", "Aman Gupta is responsible for deploying the backend services on Render by December 17, 2026."),
                ],
                client=client_a,
            )
        self.assertIn("December 17, 2026", res_a.answer)
        self.assertNotIn("SOURCE_", res_a.answer)
        self.assertEqual(len(res_a.citations), 1)
        self.assertEqual(res_a.citations[0].speaker_name, "Aman Gupta")

        # Verify SQL facts prompt did NOT say "Pending assigned to Raksham Sharma"
        answer_prompt = client_a.complete_json.call_args_list[1].kwargs["user_prompt"]
        self.assertNotIn("Pending assigned to Raksham Sharma", answer_prompt)
        self.assertIn("Tasks matching referenced person 'Aman Gupta'", answer_prompt)

        # Test B: Priya frontend deployment -> "Which platform will she use?"
        client_b = self._mock_client(
            [
                {
                    "standalone_question": "Which platform will Priya Kapoor use for frontend deployment?",
                    "referenced_person": "Priya Kapoor",
                    "referenced_task": "Frontend deployment",
                    "is_follow_up": True,
                    "requires_clarification": False,
                },
                {
                    "answer": "Priya Kapoor will deploy the frontend on Vercel [SOURCE_3].",
                    "citations": [{"source_id": "SOURCE_3"}],
                    "suggested_questions": [],
                },
            ]
        )
        with self.TestingSession() as db:
            res_b = answer_question(
                db,
                question="Which platform will she use?",
                user_id=1,
                user_name="Raksham Sharma",
                workspace_id=1,
                context=ctx,
                history=[
                    ("user", "Who will deploy the frontend?"),
                    ("assistant", "Priya Kapoor will deploy the frontend by December 17, 2026."),
                ],
                client=client_b,
            )
        self.assertIn("Vercel", res_b.answer)
        self.assertNotIn("SOURCE_", res_b.answer)
        self.assertEqual(res_b.citations[0].speaker_name, "Priya Kapoor")

        # Test C: User asks "What are my pending tasks?" first, then asks about Aman, then "What is his deadline?"
        # Rewriter should resolve to Aman Gupta, NOT Raksham Sharma.
        client_c = self._mock_client(
            [
                {
                    "standalone_question": "What is Aman Gupta's deadline for backend deployment?",
                    "referenced_person": "Aman Gupta",
                    "referenced_task": "Backend deployment",
                    "is_follow_up": True,
                    "requires_clarification": False,
                }
            ]
        )
        resolved_c = rewrite_question_with_history(
            question="What is his deadline?",
            user_name="Raksham Sharma",
            history=[
                ("user", "What are my pending tasks?"),
                ("assistant", "Your pending task is completing Razorpay payment verification by December 15, 2026."),
                ("user", "Who will deploy the backend?"),
                ("assistant", "Aman Gupta is responsible for deploying the backend services."),
            ],
            client=client_c,
        )
        self.assertEqual(resolved_c.referenced_person, "Aman Gupta")
        self.assertFalse(resolved_c.refers_to_current_user)

        # Test D: Stripe rejection follow-up "Why was it rejected?"
        client_d = self._mock_client(
            [
                {
                    "standalone_question": "Why was Stripe rejected?",
                    "referenced_person": None,
                    "referenced_task": "Stripe payment gateway",
                    "is_follow_up": True,
                    "requires_clarification": False,
                },
                {
                    "answer": "Stripe was rejected because switching providers would delay the launch and raise integration costs.",
                    "citations": [{"source_id": "SOURCE_4"}],
                    "suggested_questions": [],
                },
            ]
        )
        with self.TestingSession() as db:
            res_d = answer_question(
                db,
                question="Why was it rejected?",
                user_id=1,
                user_name="Raksham Sharma",
                workspace_id=1,
                context=ctx,
                history=[
                    ("user", "Was Stripe considered?"),
                    ("assistant", "Yes, Stripe was considered but rejected."),
                ],
                client=client_d,
            )
        self.assertIn("delay the launch", res_d.answer)

    def test_e_new_conversation_dangling_pronoun_requests_clarification(self):
        ctx = ChatContext(type="meeting", meeting_id=self.meeting_id)
        client = self._mock_client([])
        with self.TestingSession() as db:
            res = answer_question(
                db,
                question="What is his deadline?",
                user_id=1,
                user_name="Raksham Sharma",
                workspace_id=1,
                context=ctx,
                history=[],
                client=client,
            )
        self.assertIn("clarify", res.answer.lower())
        self.assertEqual(client.complete_json.call_count, 0)

    def test_f_ambiguous_multiple_tasks_for_same_person(self):
        with self.TestingSession() as db:
            resolved = rewrite_question_with_history(
                question="When is it due?",
                user_name="Raksham Sharma",
                history=[
                    ("user", "What is Rahul working on?"),
                    ("assistant", "Rahul Verma is responsible for payment failure handling and database index investigation."),
                ],
                client=self._mock_client(
                    [
                        {
                            "standalone_question": "What are the deadlines for Rahul Verma's tasks?",
                            "referenced_person": "Rahul Verma",
                            "referenced_task": None,
                            "is_follow_up": True,
                            "requires_clarification": False,
                        }
                    ]
                ),
            )
            facts = gather_structured_facts(
                db,
                question=resolved.standalone_question,
                user_name="Raksham Sharma",
                scoped_meeting_ids=[self.meeting_id],
                resolved=resolved,
            )
        self.assertIn("2026-12-16", facts.facts_text)
        self.assertIn("2026-12-20", facts.facts_text)
        self.assertIn("Multiple pending tasks with different deadlines", facts.facts_text)

    def test_g_reopen_chat_preserves_history_and_h_strips_citation_tokens(self):
        # Create chat session and simulate persisted assistant message containing legacy 【SOURCE_14】
        with self.TestingSession() as db, db.begin():
            sess = ChatSession(
                user_id=1,
                workspace_id=1,
                title="Deployment Check",
                context_type="meeting",
                meeting_id=self.meeting_id,
            )
            db.add(sess)
            db.flush()
            db.add_all(
                [
                    ChatMessage(session_id=sess.id, role="user", content="Who will deploy the backend?"),
                    ChatMessage(
                        session_id=sess.id,
                        role="assistant",
                        content="Aman Gupta will deploy on Render 【SOURCE_14】 [SOURCE_1].",
                        suggested_questions=["What is his deadline?"],
                    ),
                ]
            )
            chat_id = sess.id

        # GET /api/chats/{id} returns cleaned content (no SOURCE tokens) in chronological order
        detail = self.client.get(f"/api/chats/{chat_id}").json()
        self.assertEqual(len(detail["messages"]), 2)
        self.assertNotIn("SOURCE_", detail["messages"][1]["content"])
        self.assertEqual(detail["messages"][1]["content"], "Aman Gupta will deploy on Render.")

        # Unit check on citation extractor & stripper
        sample = "The team chose **Render** 【SOURCE_14】 by 03:30 [SOURCE_1, SOURCE_2] (SOURCE_3)."
        self.assertEqual(
            extract_inline_source_ids(sample),
            ["SOURCE_14", "SOURCE_1", "SOURCE_2", "SOURCE_3"],
        )
        self.assertEqual(
            strip_internal_citation_tokens(sample),
            "The team chose **Render** by 03:30.",
        )

        # POST follow-up to the reopened chat passes prior history into answer_question
        with patch("app.routers.chats.answer_question") as mock_aq:
            mock_aq.return_value = MagicMock(
                answer="Aman Gupta's deadline is December 17, 2026.",
                citations=[],
                suggested_questions=[],
            )
            res = self.client.post(
                f"/api/chats/{chat_id}/messages",
                json={"message": "What is his deadline?"},
            )
            self.assertEqual(res.status_code, 200)
            passed_history = mock_aq.call_args.kwargs["history"]
            self.assertEqual(len(passed_history), 2)
            self.assertEqual(passed_history[0][0], "user")
            self.assertIn("backend", passed_history[0][1])


if __name__ == "__main__":
    unittest.main()
