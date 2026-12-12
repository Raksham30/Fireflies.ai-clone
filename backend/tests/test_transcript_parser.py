import unittest
from app.services.transcript_parser import TranscriptParseError, parse_transcript


class TranscriptParserTests(unittest.TestCase):
    def test_bracketed_mm_ss(self):
        raw = """[00:00] Raksham: Welcome everyone.
[00:15] Rahul: Deployment is pending.
[00:32] Raksham: I will finish payments by Friday."""
        parsed = parse_transcript(raw)
        self.assertEqual(len(parsed.segments), 3)
        self.assertEqual(parsed.segments[0].start_time, 0)
        self.assertEqual(parsed.segments[0].end_time, 15)
        self.assertEqual(parsed.segments[1].speaker_name, "Rahul")
        self.assertEqual(parsed.segments[1].start_time, 15)
        self.assertEqual(parsed.segments[1].end_time, 32)
        self.assertEqual(parsed.speakers, ["Raksham", "Rahul"])
        self.assertGreater(parsed.duration_seconds, 32)

    def test_plain_mm_ss_and_hh_mm_ss(self):
        raw = """00:00 Raksham: First point.
00:01:15 Rahul: Second point."""
        parsed = parse_transcript(raw)
        self.assertEqual(parsed.segments[0].start_time, 0)
        self.assertEqual(parsed.segments[0].end_time, 75)
        self.assertEqual(parsed.segments[1].start_time, 75)

    def test_speaker_without_timestamps_and_multiline(self):
        raw = """Raksham: Welcome everyone.
Let us review the sprint board.
Rahul: Deployment is pending."""
        parsed = parse_transcript(raw)
        self.assertEqual(len(parsed.segments), 2)
        self.assertIn("sprint board", parsed.segments[0].text)
        self.assertEqual(parsed.segments[0].start_time, 0)
        self.assertGreater(parsed.segments[1].start_time, 0)

    def test_plain_text_without_speakers(self):
        raw = "We agreed to ship the release on Monday after final QA."
        parsed = parse_transcript(raw)
        self.assertEqual(len(parsed.segments), 1)
        self.assertEqual(parsed.segments[0].speaker_name, "Speaker 1")

    def test_rejects_empty_and_out_of_order_and_negative(self):
        with self.assertRaises(TranscriptParseError):
            parse_transcript("   \n  ")
        with self.assertRaises(TranscriptParseError):
            parse_transcript("[-00:05] Raksham: Bad time.")
        with self.assertRaises(TranscriptParseError):
            parse_transcript("[00:20] Raksham: Later.\n[00:10] Rahul: Earlier.")


if __name__ == "__main__":
    unittest.main()
