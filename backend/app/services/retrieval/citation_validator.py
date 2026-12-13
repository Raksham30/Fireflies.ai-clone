"""Validates LLM-returned citation IDs against the retrieved source map and strips internal markers."""

import re
from ...schemas.chat import ChatCitationOut
from .context_builder import RetrievedSource

# Matches [SOURCE_1], [SOURCE_1, SOURCE_2], 【SOURCE_14】, (SOURCE_3), etc.
_SOURCE_BLOCK_RE = re.compile(
    r"\s*(?:【[^】]*SOURCE_\d+[^】]*】|\[[^\]]*SOURCE_\d+[^\]]*\]|\(\s*SOURCE_\d+(?:\s*[,;]\s*SOURCE_\d+)*\s*\))",
    re.IGNORECASE,
)
_BARE_SOURCE_RE = re.compile(r"\bSOURCE_\d+\b", re.IGNORECASE)
_SPACE_BEFORE_PUNCT_RE = re.compile(r"[ \t]+([.,;:!?])")
_MULTI_SPACE_RE = re.compile(r"[ \t]{2,}")


def extract_inline_source_ids(text: str) -> list[str]:
    """Harvest any inline SOURCE_k identifiers before stripping them from display text."""
    if not text:
        return []
    found: list[str] = []
    seen: set[str] = set()
    for match in _BARE_SOURCE_RE.findall(text):
        key = match.upper()
        if key not in seen:
            seen.add(key)
            found.append(key)
    return found


def strip_internal_citation_tokens(text: str) -> str:
    """Remove internal SOURCE_k citation markers from user-facing text without breaking Markdown."""
    if not text:
        return ""
    cleaned_lines: list[str] = []
    for line in text.splitlines():
        updated = _SOURCE_BLOCK_RE.sub("", line)
        # Also remove any stray unbracketed SOURCE_k tokens
        updated = _BARE_SOURCE_RE.sub("", updated)
        updated = _SPACE_BEFORE_PUNCT_RE.sub(r"\1", updated)
        updated = _MULTI_SPACE_RE.sub(" ", updated).rstrip()
        cleaned_lines.append(updated)
    # Collapse excessive blank lines while preserving normal Markdown paragraph spacing
    result = "\n".join(cleaned_lines)
    result = re.sub(r"\n{3,}", "\n\n", result)
    return result.strip()


def validate_citations(
    raw_citations: object,
    source_map: dict[str, RetrievedSource],
    accessible_meeting_ids: set[int],
    *,
    extra_source_ids: list[str] | None = None,
) -> list[ChatCitationOut]:
    candidate_ids: list[str] = []
    if isinstance(raw_citations, list):
        for item in raw_citations:
            if isinstance(item, dict) and isinstance(item.get("source_id"), str):
                candidate_ids.append(item["source_id"].strip().upper())
            elif isinstance(item, str):
                candidate_ids.append(item.strip().upper())

    if extra_source_ids:
        for sid in extra_source_ids:
            if isinstance(sid, str):
                candidate_ids.append(sid.strip().upper())

    validated: list[ChatCitationOut] = []
    seen: set[tuple[int, int | None, str]] = set()

    for source_id in candidate_ids:
        src = source_map.get(source_id)
        if src is None or src.meeting_id not in accessible_meeting_ids:
            continue

        dedup_key = (src.meeting_id, src.segment_id, src.source_type)
        if dedup_key in seen:
            continue
        seen.add(dedup_key)

        validated.append(
            ChatCitationOut(
                meeting_id=src.meeting_id,
                meeting_title=src.meeting_title,
                segment_id=src.segment_id,
                timestamp=src.timestamp,
                speaker_name=src.speaker_name,
                source_type=src.source_type,
            )
        )

    return validated[:8]
