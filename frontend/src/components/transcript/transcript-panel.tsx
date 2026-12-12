"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Navigation,
  Search,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useTranscriptSearch } from "@/hooks/use-transcript-search";
import {
  formatTimestamp,
  getInitials,
  getSpeakerColor,
} from "@/lib/utils";
import type { TranscriptSegment } from "@/types/api";

function HighlightedText({ text, query }: { text: string; query: string }) {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;

  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escaped})`, "gi");
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === trimmed.toLowerCase() ? (
          <mark
            key={idx}
            className="rounded bg-[#713BEB]/45 px-0.5 text-white"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

interface TranscriptRowProps {
  segment: TranscriptSegment;
  isActive: boolean;
  isSearchMatch: boolean;
  isCurrentSearchMatch: boolean;
  searchQuery: string;
  onSelect: (startTime: number) => void;
  rowRef: (el: HTMLButtonElement | null) => void;
}

const TranscriptRow = React.memo(function TranscriptRow({
  segment,
  isActive,
  isSearchMatch,
  isCurrentSearchMatch,
  searchQuery,
  onSelect,
  rowRef,
}: TranscriptRowProps) {
  const color = getSpeakerColor(segment.speaker_name);

  return (
    <button
      ref={rowRef}
      type="button"
      onClick={() => onSelect(segment.start_time)}
      className={`group flex w-full items-start gap-3.5 rounded-xl px-3.5 py-3 text-left transition ${
        isActive
          ? "bg-[#211B3D]/70"
          : isCurrentSearchMatch
          ? "bg-amber-500/15"
          : isSearchMatch
          ? "bg-[#1C1C1C]"
          : "hover:bg-[#191919]"
      }`}
    >
      <div
        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${color.bg} ${color.text}`}
      >
        {getInitials(segment.speaker_name)}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2.5">
          <span className={`text-[14px] font-semibold ${color.text}`}>
            <HighlightedText text={segment.speaker_name} query={searchQuery} />
          </span>
          <span className="rounded bg-[#1F1F1F] px-2 py-0.5 font-mono text-[12px] text-[#A3A3A3] group-hover:text-[#F5F5F5]">
            {formatTimestamp(segment.start_time)}
          </span>
        </div>
        <p className="mt-1 text-[15px] leading-relaxed text-[#E5E5E5]">
          <HighlightedText text={segment.text} query={searchQuery} />
        </p>
      </div>
    </button>
  );
});

interface TranscriptPanelProps {
  segments: TranscriptSegment[];
  activeSegmentIndex: number;
  isPlaying: boolean;
  onSeekToSegment: (startTime: number) => void;
}

export function TranscriptPanel({
  segments,
  activeSegmentIndex,
  isPlaying,
  onSeekToSegment,
}: TranscriptPanelProps) {
  const [speakerFilter, setSpeakerFilter] = useState<string>("all");
  const [copied, setCopied] = useState(false);

  const speakers = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const seg of segments) {
      if (!seen.has(seg.speaker_name)) {
        seen.add(seg.speaker_name);
        list.push(seg.speaker_name);
      }
    }
    return list;
  }, [segments]);

  const filteredWithOriginalIdx = useMemo(() => {
    return segments
      .map((seg, origIdx) => ({ seg, origIdx }))
      .filter(
        ({ seg }) =>
          speakerFilter === "all" || seg.speaker_name === speakerFilter
      );
  }, [segments, speakerFilter]);

  const {
    query,
    setQuery,
    clearSearch,
    matchCount,
    currentMatchNumber,
    matchingSegmentIndices,
    activeMatchSegmentIndex,
    nextMatch,
    prevMatch,
  } = useTranscriptSearch(segments);

  const [autoFollow, setAutoFollow] = useState(true);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Map<number, HTMLButtonElement | null>>(new Map());
  const isProgrammaticScrollRef = useRef(false);

  const scrollToSegment = (index: number) => {
    const el = rowRefs.current.get(index);
    if (!el) return;
    isProgrammaticScrollRef.current = true;
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 350);
  };

  useEffect(() => {
    if (!autoFollow || activeSegmentIndex < 0) return;
    scrollToSegment(activeSegmentIndex);
  }, [activeSegmentIndex, autoFollow]);

  useEffect(() => {
    if (activeMatchSegmentIndex >= 0) {
      scrollToSegment(activeMatchSegmentIndex);
    }
  }, [activeMatchSegmentIndex, currentMatchNumber]);

  const handleUserScroll = () => {
    if (!isProgrammaticScrollRef.current && isPlaying && autoFollow) {
      setAutoFollow(false);
    }
  };

  const handleCopyTranscript = async () => {
    const text = filteredWithOriginalIdx
      .map(
        ({ seg }) =>
          `[${formatTimestamp(seg.start_time)}] ${seg.speaker_name}: ${seg.text}`
      )
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("Transcript copied to clipboard");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy transcript");
    }
  };

  const matchSet = new Set(matchingSegmentIndices);

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-[#131313]">
      {/* Transcript Header + Speaker Filter + Search + Copy */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#1F1F1F] px-5 py-2.5">
        <div className="flex items-center gap-2.5">
          <h2 className="text-[18px] font-semibold text-[#F5F5F5]">
            Transcript
          </h2>
          <span className="rounded bg-[#1B1B1B] px-2 py-0.5 text-[12px] text-[#858585]">
            {filteredWithOriginalIdx.length} segments
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Speaker Filter */}
          <div className="relative flex items-center">
            <User className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#858585]" />
            <select
              value={speakerFilter}
              onChange={(e) => setSpeakerFilter(e.target.value)}
              aria-label="Filter by speaker"
              className="h-8 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] pl-7 pr-2.5 text-[13px] text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none"
            >
              <option value="all">All speakers</option>
              {speakers.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Search Input */}
          <div className="flex h-8 items-center gap-1.5 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-2.5">
            <Search className="h-3.5 w-3.5 text-[#858585]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search transcript..."
              className="w-32 bg-transparent text-[13px] text-[#F5F5F5] placeholder-[#858585] focus:outline-none sm:w-40"
            />
            {query && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Clear transcript search"
                className="text-[#858585] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {query.trim() && (
            <div className="flex items-center gap-1 text-[12px] text-[#A3A3A3]">
              <span>
                {matchCount > 0 ? `${currentMatchNumber}/${matchCount}` : "0"}
              </span>
              <button
                type="button"
                onClick={prevMatch}
                disabled={matchCount === 0}
                aria-label="Previous match"
                className="rounded border border-[#2A2A2A] bg-[#1B1B1B] p-1 hover:bg-[#242424] disabled:opacity-40"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={nextMatch}
                disabled={matchCount === 0}
                aria-label="Next match"
                className="rounded border border-[#2A2A2A] bg-[#1B1B1B] p-1 hover:bg-[#242424] disabled:opacity-40"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Copy Transcript Button */}
          <button
            type="button"
            onClick={handleCopyTranscript}
            title="Copy transcript"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-2.5 text-[13px] font-medium text-[#D4D4D4] transition hover:bg-[#242424] hover:text-white"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">Copy</span>
          </button>
        </div>
      </div>

      {/* Transcript Rows */}
      <div
        ref={containerRef}
        onScroll={handleUserScroll}
        className="flex-1 space-y-1 overflow-y-auto px-4 py-3"
      >
        {filteredWithOriginalIdx.length === 0 ? (
          <p className="py-12 text-center text-[15px] text-[#858585]">
            No transcript segments match this filter.
          </p>
        ) : (
          filteredWithOriginalIdx.map(({ seg, origIdx }) => (
            <TranscriptRow
              key={seg.id}
              segment={seg}
              isActive={origIdx === activeSegmentIndex}
              isSearchMatch={matchSet.has(origIdx)}
              isCurrentSearchMatch={origIdx === activeMatchSegmentIndex}
              searchQuery={query}
              onSelect={(start) => {
                setAutoFollow(true);
                onSeekToSegment(start);
              }}
              rowRef={(el) => {
                rowRefs.current.set(origIdx, el);
              }}
            />
          ))
        )}
      </div>

      {/* Return to current position button */}
      {!autoFollow && activeSegmentIndex >= 0 && (
        <button
          type="button"
          onClick={() => {
            setAutoFollow(true);
            scrollToSegment(activeSegmentIndex);
          }}
          className="absolute bottom-4 right-5 inline-flex items-center gap-1.5 rounded-full border border-[#713BEB]/60 bg-[#211B3D] px-3.5 py-1.5 text-[13px] font-medium text-[#E5E5E5] shadow-lg transition hover:bg-[#713BEB]"
        >
          <Navigation className="h-3.5 w-3.5" />
          Return to current position
        </button>
      )}
    </div>
  );
}
