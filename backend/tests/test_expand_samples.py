import tempfile
import unittest
from pathlib import Path
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.database import make_engine
from app.expand_samples import expand_samples
from app.models import Chapter, Meeting, Segment, Summary, Task
from app.setup_db import initialize


class ExpandSamplesTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.engine = make_engine(Path(folder.name) / "expand_test.db")
        self.addCleanup(self.engine.dispose)
        initialize(self.engine)

    def test_idempotent_expansion_and_integrity(self):
        first = expand_samples(self.engine)
        self.assertEqual(first["added"], 5)
        self.assertEqual(first["total"], 13)

        second = expand_samples(self.engine)
        self.assertEqual(second["added"], 0)
        self.assertEqual(second["total"], 13)

        with Session(self.engine) as db:
            self.assertEqual(db.scalar(text("PRAGMA integrity_check")), "ok")
            self.assertFalse(db.execute(text("PRAGMA foreign_key_check")).all())

            # Verify realistic durations for the 5 expanded meetings
            by_title = {m.title: m for m in db.scalars(select(Meeting))}
            self.assertGreaterEqual(by_title["Product Roadmap Planning"].duration_seconds, 900)
            self.assertGreaterEqual(by_title["Client Requirement Discussion"].duration_seconds, 900)
            self.assertGreaterEqual(by_title["Engineering Sprint Review"].duration_seconds, 600)
            self.assertGreaterEqual(by_title["System Architecture Review"].duration_seconds, 600)
            self.assertGreaterEqual(by_title["Daily Standup"].duration_seconds, 180)

            for m in by_title.values():
                self.assertIsNotNone(db.scalar(select(Summary).where(Summary.meeting_id == m.id)))
                self.assertTrue(db.scalars(select(Task).where(Task.meeting_id == m.id)).all())
                end = 0
                for seg in db.scalars(
                    select(Segment).where(Segment.meeting_id == m.id).order_by(Segment.start_time)
                ):
                    self.assertEqual(seg.start_time, end)
                    end = seg.end_time
                self.assertEqual(end, m.duration_seconds)

                ch_end = 0
                for ch in db.scalars(
                    select(Chapter).where(Chapter.meeting_id == m.id).order_by(Chapter.start_time)
                ):
                    self.assertEqual(ch.start_time, ch_end)
                    ch_end = ch.end_time
                self.assertEqual(ch_end, m.duration_seconds)


if __name__ == "__main__":
    unittest.main()
