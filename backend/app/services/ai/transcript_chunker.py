"""Token-budget-aware transcript chunker preserving complete speaker turns and segment IDs."""

from ...models import Segment

DEFAULT_CHUNK_TOKEN_BUDGET = 9000
MAX_CHUNKS_ALLOWED = 6
CHARS_PER_TOKEN = 4


def estimate_segment_tokens(seg: Segment) -> int:
    # Include formatting overhead ([ID: 123] [00:00] Speaker:\n)
    return max(12, (len(seg.speaker_name) + len(seg.text) + 32) // CHARS_PER_TOKEN)


def chunk_segments(
    segments: list[Segment],
    *,
    token_budget: int = DEFAULT_CHUNK_TOKEN_BUDGET,
    overlap_segments: int = 1,
) -> list[list[Segment]]:
    """Split segments into chronological chunks within token_budget."""
    if not segments:
        return []

    total_tokens = sum(estimate_segment_tokens(s) for s in segments)
    if total_tokens <= token_budget:
        return [segments]

    chunks: list[list[Segment]] = []
    idx = 0
    while idx < len(segments):
        current: list[Segment] = []
        current_tokens = 0
        start_idx = idx
        while idx < len(segments):
            seg_tokens = estimate_segment_tokens(segments[idx])
            if current and current_tokens + seg_tokens > token_budget:
                break
            current.append(segments[idx])
            current_tokens += seg_tokens
            idx += 1

        chunks.append(current)
        if idx >= len(segments):
            break

        # Step back by overlap_segments while guaranteeing forward progress
        next_idx = max(start_idx + 1, idx - overlap_segments)
        idx = next_idx

    return chunks
