from dataclasses import dataclass
import json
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


_TS_PREFIX_RE = re.compile(
    r"^\s*(?:\[\s*(?P<br_ts>-?\d{1,3}:-?\d{1,2}(?::-?\d{1,2})?)\s*\]|(?P<plain_ts>-?\d{1,3}:-?\d{1,2}(?::-?\d{1,2})?))\s+(?P<rest>.+?)\s*$"
)
_SPEAKER_RE = re.compile(r"^(?P<speaker>[A-Za-z0-9][A-Za-z0-9 .'\-()]{0,48}):\s+(?P<text>.+)$")
_VTT_CUE_RE = re.compile(
    r"^\s*(?P<start>(?:\d{1,2}:)?\d{2}:\d{2}(?:\.\d{1,3})?)\s*-->\s*(?P<end>(?:\d{1,2}:)?\d{2}:\d{2}(?:\.\d{1,3})?)"
)
_VTT_VOICE_RE = re.compile(r"<v\s+([^>]+)>", re.IGNORECASE)
_VTT_TAG_RE = re.compile(r"</?[^>]+>")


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


def _parse_vtt_seconds(raw_ts: str) -> int:
    base = raw_ts.split(".")[0]
    return _parse_timestamp_seconds(base)


def _estimate_duration_seconds(text: str) -> int:
    words = len(text.split())
    return max(4, round(words / 2.4))


def _finalize_segments(
    entries: list[tuple[int | None, str, str]],
    explicit_ends: list[int | None] | None = None,
) -> ParsedTranscript:
    if not entries:
        raise TranscriptParseError("Transcript contains no readable dialogue.")

    start_times: list[int] = []
    for idx, (ts, _, _) in enumerate(entries):
        if idx == 0:
            start_times.append(ts if ts is not None else 0)
        else:
            prev_start = start_times[-1]
            prev_est_end = prev_start + _estimate_duration_seconds(entries[idx - 1][2])
            if ts is not None:
                start_times.append(ts if ts > prev_start else prev_start + 1)
            else:
                start_times.append(prev_est_end)

    segments: list[ParsedSegment] = []
    speakers_seen: set[str] = set()
    speakers: list[str] = []

    for idx, (_, speaker, text) in enumerate(entries):
        start = start_times[idx]
        explicit_end = explicit_ends[idx] if explicit_ends else None
        if idx + 1 < len(entries):
            next_start = start_times[idx + 1]
            end = (
                min(explicit_end, next_start)
                if explicit_end is not None and explicit_end > start
                else next_start
            )
        else:
            end = (
                explicit_end
                if explicit_end is not None and explicit_end > start
                else start + _estimate_duration_seconds(text)
            )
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

    return ParsedTranscript(
        segments=segments,
        speakers=speakers,
        duration_seconds=segments[-1].end_time,
    )


def _parse_vtt(raw_transcript: str) -> ParsedTranscript:
    lines = [line.rstrip("\r") for line in raw_transcript.splitlines()]
    non_empty = [l.strip() for l in lines if l.strip()]
    if not non_empty or not non_empty[0].upper().startswith("WEBVTT"):
        raise TranscriptParseError("Invalid VTT file: missing WEBVTT header.")

    entries: list[tuple[int | None, str, str]] = []
    ends: list[int | None] = []
    idx = 0
    # Skip header until first blank line or cue
    while idx < len(lines) and not _VTT_CUE_RE.match(lines[idx]):
        idx += 1

    last_start: int | None = None
    while idx < len(lines):
        line = lines[idx].strip()
        cue_match = _VTT_CUE_RE.match(line)
        if not cue_match:
            idx += 1
            continue

        start_s = _parse_vtt_seconds(cue_match.group("start"))
        end_s = _parse_vtt_seconds(cue_match.group("end"))
        if last_start is not None and start_s < last_start:
            raise TranscriptParseError(
                f"VTT cues must be in chronological order ({start_s}s after {last_start}s)."
            )
        last_start = start_s

        idx += 1
        cue_lines: list[str] = []
        while idx < len(lines) and lines[idx].strip():
            cue_lines.append(lines[idx].strip())
            idx += 1

        raw_cue_text = " ".join(cue_lines).strip()
        if not raw_cue_text:
            continue

        speaker = "Speaker 1"
        voice_match = _VTT_VOICE_RE.search(raw_cue_text)
        if voice_match:
            speaker = " ".join(voice_match.group(1).split())
        cleaned_text = _VTT_TAG_RE.sub("", raw_cue_text).strip()
        if not voice_match:
            sp_match = _SPEAKER_RE.match(cleaned_text)
            if sp_match:
                speaker = " ".join(sp_match.group("speaker").split())
                cleaned_text = sp_match.group("text").strip()

        if cleaned_text:
            entries.append((start_s, speaker, cleaned_text))
            ends.append(end_s if end_s > start_s else None)

    if not entries:
        raise TranscriptParseError("VTT transcript contains no valid cue dialogue.")
    return _finalize_segments(entries, ends)


def _parse_json(raw_transcript: str) -> ParsedTranscript:
    try:
        data = json.loads(raw_transcript)
    except json.JSONDecodeError as exc:
        raise TranscriptParseError("Invalid JSON transcript format.") from exc

    raw_segments = data.get("segments") if isinstance(data, dict) else data
    if not isinstance(raw_segments, list) or not raw_segments:
        raise TranscriptParseError(
            "JSON transcript must contain a non-empty 'segments' array."
        )
    if len(raw_segments) > 5000:
        raise TranscriptParseError("JSON transcript exceeds maximum of 5000 segments.")

    entries: list[tuple[int | None, str, str]] = []
    ends: list[int | None] = []
    last_start: int | None = None

    for i, item in enumerate(raw_segments):
        if not isinstance(item, dict):
            raise TranscriptParseError(f"Segment {i + 1} must be a JSON object.")
        text = str(item.get("text") or "").strip()
        if not text:
            raise TranscriptParseError(f"Segment {i + 1} has empty text.")
        speaker = " ".join(str(item.get("speaker_name") or "Speaker 1").split()).strip() or "Speaker 1"

        raw_start = item.get("start_time")
        if raw_start is None:
            start_s: int | None = None
        else:
            try:
                start_s = int(round(float(raw_start)))
            except (TypeError, ValueError) as exc:
                raise TranscriptParseError(f"Segment {i + 1} has invalid start_time.") from exc
            if start_s < 0:
                raise TranscriptParseError(f"Segment {i + 1} has negative start_time.")
            if last_start is not None and start_s < last_start:
                raise TranscriptParseError("JSON transcript timestamps must be in chronological order.")
            last_start = start_s

        raw_end = item.get("end_time")
        end_s: int | None = None
        if raw_end is not None:
            try:
                end_s = int(round(float(raw_end)))
            except (TypeError, ValueError) as exc:
                raise TranscriptParseError(f"Segment {i + 1} has invalid end_time.") from exc
            if start_s is not None and end_s <= start_s:
                raise TranscriptParseError(f"Segment {i + 1} end_time must be greater than start_time.")

        entries.append((start_s, speaker, text))
        ends.append(end_s)

    return _finalize_segments(entries, ends)


def parse_transcript(raw_transcript: str, file_format: str = "txt") -> ParsedTranscript:
    """Parse txt, vtt, or json transcript input into validated [start, end) segments."""
    if not raw_transcript or not raw_transcript.strip():
        raise TranscriptParseError("Transcript cannot be empty.")

    fmt = (file_format or "txt").strip().lower()
    if fmt == "vtt":
        return _parse_vtt(raw_transcript)
    if fmt == "json":
        return _parse_json(raw_transcript)
    if fmt != "txt":
        raise TranscriptParseError(f"Unsupported transcript format '{file_format}'.")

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

        if ts_seconds is None and entries:
            prev_ts, prev_speaker, prev_text = entries[-1]
            entries[-1] = (prev_ts, prev_speaker, f"{prev_text} {remainder}".strip())
        else:
            entries.append((ts_seconds, "Speaker 1", remainder))

    if has_any_explicit_ts:
        last_explicit: int | None = None
        for ts, _, _ in entries:
            if ts is not None:
                if last_explicit is not None and ts < last_explicit:
                    raise TranscriptParseError(
                        f"Timestamps must be in chronological order ({ts}s appeared after {last_explicit}s)."
                    )
                last_explicit = ts

    return _finalize_segments(entries)
