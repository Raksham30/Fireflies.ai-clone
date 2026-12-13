import os
import tempfile
import unittest
from pathlib import Path
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.database import get_db, make_engine
from app.main import app
from app.models import Access, Meeting
from app.setup_db import initialize


class ApiTests(unittest.TestCase):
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
        self.engine = make_engine(Path(folder.name) / "api_test.db")
        self.addCleanup(self.engine.dispose)
        initialize(self.engine)
        TestingSession = sessionmaker(self.engine, expire_on_commit=False)

        def override_get_db():
            with TestingSession() as session:
                yield session

        app.dependency_overrides[get_db] = override_get_db
        self.addCleanup(app.dependency_overrides.clear)
        self.client = TestClient(app)

    def test_health_and_me(self):
        res = self.client.get("/api/health")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json(), {"status": "ok"})

        me = self.client.get("/api/users/me")
        self.assertEqual(me.status_code, 200)
        data = me.json()
        self.assertEqual(data["id"], 1)
        self.assertEqual(data["name"], "Raksham Sharma")
        self.assertEqual(data["workspace_name"], "TechNova")

    def test_list_scopes_search_filters_and_pagination(self):
        all_res = self.client.get("/api/meetings")
        self.assertEqual(all_res.status_code, 200)
        self.assertEqual(all_res.json()["total"], 8)

        hosted = self.client.get("/api/meetings?scope=hosted")
        self.assertEqual(hosted.json()["total"], 4)

        shared = self.client.get("/api/meetings?scope=shared")
        self.assertEqual(shared.json()["total"], 2)

        my = self.client.get("/api/meetings?scope=my")
        self.assertEqual(my.json()["total"], 6)

        uploads = self.client.get("/api/meetings?source=upload")
        self.assertEqual(uploads.json()["total"], 2)

        # Transcript search
        search_res = self.client.get("/api/meetings?search=onboarding")
        self.assertEqual(search_res.status_code, 200)
        self.assertGreaterEqual(search_res.json()["total"], 1)

        # Combined filter + pagination
        paged = self.client.get("/api/meetings?scope=my&sort=oldest&page=1&page_size=2")
        self.assertEqual(paged.status_code, 200)
        self.assertEqual(len(paged.json()["items"]), 2)
        self.assertEqual(paged.json()["total"], 6)

    def test_private_inaccessible_meeting_returns_404(self):
        # Insert a private meeting hosted by user 2 without sharing with user 1
        with sessionmaker(self.engine)() as db, db.begin():
            secret = Meeting(
                title="Private HR Sync",
                workspace_id=1,
                host_id=2,
                meeting_date=db.get(Meeting, 1).meeting_date,
                duration_seconds=60,
                visibility="private",
                source="meet",
            )
            db.add(secret)
            db.flush()
            secret_id = secret.id

        for path in (
            f"/api/meetings/{secret_id}",
            f"/api/meetings/{secret_id}/transcript",
            f"/api/meetings/{secret_id}/summary",
            f"/api/meetings/{secret_id}/chapters",
            f"/api/meetings/{secret_id}/tasks",
        ):
            self.assertEqual(self.client.get(path).status_code, 404)

    def test_create_edit_delete_and_cascade(self):
        payload = {
            "title": "MediLink Sprint Planning",
            "meeting_date": "2026-12-12T10:00:00+05:30",
            "participants": ["Raksham Sharma", "Rahul Verma"],
            "raw_transcript": (
                "[00:00] Raksham: Welcome everyone.\n"
                "[00:15] Rahul: Deployment is pending.\n"
                "[00:32] Raksham: I will finish payments by Friday."
            ),
            "source": "upload",
        }
        created = self.client.post("/api/meetings", json=payload)
        self.assertEqual(created.status_code, 201)
        m_id = created.json()["id"]
        self.assertTrue(created.json()["meeting_date"].endswith("Z"))

        # Transcript, summary, chapters, tasks created
        tr = self.client.get(f"/api/meetings/{m_id}/transcript")
        self.assertEqual(len(tr.json()), 3)
        sm = self.client.get(f"/api/meetings/{m_id}/summary")
        self.assertIn("[Auto-extracted]", sm.json()["overview"])
        ch = self.client.get(f"/api/meetings/{m_id}/chapters")
        self.assertGreaterEqual(len(ch.json()), 1)
        tk = self.client.get(f"/api/meetings/{m_id}/tasks")
        self.assertGreaterEqual(len(tk.json()), 1)

        # Edit meeting (host)
        patched = self.client.patch(
            f"/api/meetings/{m_id}",
            json={"title": "MediLink Sprint Planning v2", "participants": ["Raksham Sharma"]},
        )
        self.assertEqual(patched.status_code, 200)
        self.assertEqual(patched.json()["title"], "MediLink Sprint Planning v2")

        # Cannot edit non-hosted meeting (meeting 2 is hosted by user 4, shared with user 1)
        forbidden = self.client.patch("/api/meetings/2", json={"title": "Hack"})
        self.assertEqual(forbidden.status_code, 403)

        # Delete meeting
        deleted = self.client.delete(f"/api/meetings/{m_id}")
        self.assertEqual(deleted.status_code, 204)
        self.assertEqual(self.client.get(f"/api/meetings/{m_id}").status_code, 404)

    def test_task_crud(self):
        created = self.client.post(
            "/api/meetings/1/tasks",
            json={
                "title": "Ship Phase 1 tests",
                "assignee_name": "Raksham Sharma",
                "due_date": "2026-12-20",
            },
        )
        self.assertEqual(created.status_code, 201)
        task_id = created.json()["id"]

        updated = self.client.patch(f"/api/tasks/{task_id}", json={"is_completed": True})
        self.assertEqual(updated.status_code, 200)
        self.assertTrue(updated.json()["is_completed"])

        all_tasks = self.client.get("/api/tasks?status=completed")
        self.assertTrue(any(t["id"] == task_id for t in all_tasks.json()))

        deleted = self.client.delete(f"/api/tasks/{task_id}")
        self.assertEqual(deleted.status_code, 204)


if __name__ == "__main__":
    unittest.main()
