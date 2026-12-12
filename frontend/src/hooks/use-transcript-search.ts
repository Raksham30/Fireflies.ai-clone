"use client";

import { useMemo, useState } from "react";
import type { TranscriptSegment } from "@/types/api";

export function useTranscriptSearch(segments: TranscriptSegment[]) {
  const [query, setQuery] = useState("");
  const [activeMatchCursor, setActiveMatchCursor] = useState(0);

  const normalizedQuery = query.trim().toLowerCase();

  const matchingSegmentIndices = useMemo(() => {
    if (!normalizedQuery) return [];
    const indices: number[] = [];
    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i];
      if (
        seg.text.toLowerCase().includes(normalizedQuery) ||
        seg.speaker_name.toLowerCase().includes(normalizedQuery)
      ) {
        indices.push(i);
      }
    }
    return indices;
  }, [segments, normalizedQuery]);

  const safeCursor =
    matchingSegmentIndices.length > 0
      ? activeMatchCursor % matchingSegmentIndices.length
      : 0;

  const activeMatchSegmentIndex =
    matchingSegmentIndices.length > 0
      ? matchingSegmentIndices[safeCursor]
      : -1;

  const updateQuery = (value: string) => {
    setQuery(value);
    setActiveMatchCursor(0);
  };

  const nextMatch = () => {
    if (matchingSegmentIndices.length === 0) return;
    setActiveMatchCursor((prev) => (prev + 1) % matchingSegmentIndices.length);
  };

  const prevMatch = () => {
    if (matchingSegmentIndices.length === 0) return;
    setActiveMatchCursor(
      (prev) =>
        (prev - 1 + matchingSegmentIndices.length) % matchingSegmentIndices.length
    );
  };

  const clearSearch = () => {
    setQuery("");
    setActiveMatchCursor(0);
  };

  return {
    query,
    setQuery: updateQuery,
    clearSearch,
    matchCount: matchingSegmentIndices.length,
    currentMatchNumber: matchingSegmentIndices.length > 0 ? safeCursor + 1 : 0,
    matchingSegmentIndices,
    activeMatchSegmentIndex,
    nextMatch,
    prevMatch,
  };
}
