from dataclasses import dataclass
import re


class TranscriptParseError(ValueError):
    """Raised when raw transcript input cannot be parsed into valid segments."""


@dataclass(frozen=True)
class ParsedSegment:
    speaker_name: str
    start_time: int
    end_time: int
    text: str


@dataclass(frozen=True)
class ParsedTranscript:
    segments: list[ParsedSegment]
    speakers: list[str]
    duration_seconds: int


# Matches [HH:MM:SS], [MM:SS], HH:MM:SS, or MM:SS at the start of a line (including negative signs to catch invalid input)
_TS_PREFIX_RE = re.compile(
    r"^\s*(?:\[\s*(?P<br_ts>-?\d{1,3}:-?\d{1,2}(?::-?\d{1,2})?)\s*\]|(?P<plain_ts>-?\d{1,3}:-?\d{1,2}(?::-?\d{1,2})?))\s+(?P<rest>.+?)\s*$"
)
_SPEAKER_RE = re.compile(r"^(?P<speaker>[A-Za-z0-9][A-Za-z0-9 .'\-()]{0,48}):\s+(?P<text>.+)$")


def _parse_timestamp_seconds(raw_ts: str) -> int:
    if "-" in raw_ts:
        raise TranscriptParseError(f"Negative timestamps are not allowed: '{raw_ts}'.")
    parts = raw_ts.split(":")
    if len(parts) == 2:
        minutes, seconds = int(parts[0]), int(parts[1])
        if seconds >= 60:
            raise TranscriptParseError(f"Invalid seconds in timestamp '{raw_ts}'.")
        return minutes * 60 + seconds
    if len(parts) == 3:
        hours, minutes, seconds = int(parts[0]), int(parts[1]), int(parts[2])
        if minutes >= 60 or seconds >= 60:
            raise TranscriptParseError(f"Invalid time component in timestamp '{raw_ts}'.")
        return hours * 3600 + minutes * 60 + seconds
    raise TranscriptParseError(f"Unsupported timestamp format: '{raw_ts}'.")


def _estimate_duration_seconds(text: str) -> int:
    words = len(text.split())
    return max(4, round(words / 2.4))


def parse_transcript(raw_transcript: str) -> ParsedTranscript:
    """Parse pasted or uploaded transcript text into validated, half-open [start, end) segments."""
    if not raw_transcript or not raw_transcript.strip():
        raise TranscriptParseError("Transcript cannot be empty.")

    raw_lines = [line.rstrip() for line in raw_transcript.splitlines()]
    entries: list[tuple[int | None, str, str]] = []
    has_any_explicit_ts = False

    for line in raw_lines:
        stripped = line.strip()
        if not stripped:
            continue

        ts_seconds: int | None = None
        remainder = stripped

        ts_match = _TS_PREFIX_RE.match(stripped)
        if ts_match:
            raw_ts = ts_match.group("br_ts") or ts_match.group("plain_ts")
            ts_seconds = _parse_timestamp_seconds(raw_ts)
            remainder = ts_match.group("rest").strip()
            has_any_explicit_ts = True

        speaker_match = _SPEAKER_RE.match(remainder)
        if speaker_match:
            speaker = " ".join(speaker_match.group("speaker").split())
            text = speaker_match.group("text").strip()
            entries.append((ts_seconds, speaker, text))
            continue

        # Continuation line: attach to previous entry if no new timestamp or speaker was present
        if ts_seconds is None and entries:
            prev_ts, prev_speaker, prev_text = entries[-1]
            entries[-1] = (prev_ts, prev_speaker, f"{prev_text} {remainder}".strip())
        else:
            # Plain text without speaker label
            entries.append((ts_seconds, "Speaker 1", remainder))

    if not entries:
        raise TranscriptParseError("Transcript contains no readable dialogue.")

    # Validate chronological order for explicit timestamps
    if has_any_explicit_ts:
        last_explicit: int | None = None
        for ts, _, _ in entries:
            if ts is not None:
                if last_explicit is not None and ts < last_explicit:
                    raise TranscriptParseError(
                        f"Timestamps must be in chronological order ({ts}s appeared after {last_explicit}s)."
                    )
                last_explicit = ts

    # Assign start times, ensuring strictly increasing start_time for SQLite UniqueConstraint(meeting_id, start_time)
    start_times: list[int] = []
    for idx, (ts, _, text) in enumerate(entries):
        if idx == 0:
            start_times.append(ts if ts is not None else 0)
        else:
            prev_start = start_times[-1]
            prev_est_end = prev_start + _estimate_duration_seconds(entries[idx - 1][2])
            if ts is not None:
                # Bump by 1s only if two consecutive lines share the exact same second
                start_times.append(ts if ts > prev_start else prev_start + 1)
            else:
                start_times.append(prev_est_end)

    segments: list[ParsedSegment] = []
    speakers_seen: set[str] = set()
    speakers: list[str] = []

    for idx, (_, speaker, text) in enumerate(entries):
        start = start_times[idx]
        if idx + 1 < len(entries):
            end = start_times[idx + 1]
        else:
            end = start + _estimate_duration_seconds(text)

        if end <= start:
            end = start + 1

        segments.append(
            ParsedSegment(
                speaker_name=speaker,
                start_time=start,
                end_time=end,
                text=text,
            )
        )
        if speaker.lower() not in speakers_seen:
            speakers_seen.add(speaker.lower())
            speakers.append(speaker)

    duration_seconds = segments[-1].end_time
    return ParsedTranscript(
        segments=segments,
        speakers=speakers,
        duration_seconds=duration_seconds,
    )
