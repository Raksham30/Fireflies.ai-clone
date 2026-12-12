import unittest, tempfile
from pathlib import Path
from sqlalchemy import select, text
from sqlalchemy.orm import Session
from app.database import make_engine
from app.models import Meeting, Task, Segment, Summary, Chapter, Access, Attendance
from app.setup_db import initialize
from app.library import visible_meetings


class DemoTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.engine = make_engine(Path(folder.name) / "test.db")
        self.addCleanup(self.engine.dispose)
        self.assertEqual(initialize(self.engine), dict(all=8, my=6, hosted=4, shared=2))

    def test_visibility(self):
        with Session(self.engine) as db:
            self.assertIsNone(db.scalar(visible_meetings(user_id=999)))
            self.assertIsNone(
                db.scalar(visible_meetings(user_id=8).where(Meeting.id == 1))
            )
            self.assertIsNotNone(
                db.scalar(visible_meetings("shared").where(Meeting.id == 2))
            )

    def test_content(self):
        with Session(self.engine) as db:
            self.assertEqual(db.scalar(text("PRAGMA integrity_check")), "ok")
            self.assertFalse(db.execute(text("PRAGMA foreign_key_check")).all())
            for m in db.scalars(visible_meetings()):
                self.assertTrue(m.participants)
                for cls in (Summary, Task):
                    self.assertIsNotNone(
                        db.scalar(select(cls).where(cls.meeting_id == m.id))
                    )
                for cls in (Segment, Chapter):
                    end = 0
                    for row in db.scalars(
                        select(cls)
                        .where(cls.meeting_id == m.id)
                        .order_by(cls.start_time)
                    ):
                        self.assertEqual(row.start_time, end)
                        end = row.end_time
                    self.assertEqual(end, m.duration_seconds)

    def test_restart(self):
        with Session(self.engine) as db, db.begin():
            db.get(Meeting, 1).title = "Edited"
            db.get(Task, 1).is_completed = True
            db.delete(db.get(Meeting, 2))
        self.assertEqual(initialize(self.engine)["all"], 7)
        with Session(self.engine) as db:
            self.assertEqual(db.get(Meeting, 1).title, "Edited")
            self.assertTrue(db.get(Task, 1).is_completed)
            for cls in (Access, Attendance, Summary, Task, Segment, Chapter):
                self.assertIsNone(db.scalar(select(cls).where(cls.meeting_id == 2)))


if __name__ == "__main__":
    unittest.main()
