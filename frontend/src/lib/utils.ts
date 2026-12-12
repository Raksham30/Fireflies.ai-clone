import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { format, parseISO } from "date-fns";
import type { TranscriptSegment } from "@/types/api";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatTimestamp(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(
      2,
      "0"
    )}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function formatDurationCompact(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs}s`;
  if (secs === 0) return `${mins}m`;
  return `${mins}m ${secs}s`;
}

export function formatLocalDate(isoUtc: string): string {
  try {
    return format(parseISO(isoUtc), "MMM d, yyyy");
  } catch {
    return isoUtc;
  }
}

export function formatLocalTime(isoUtc: string): string {
  try {
    return format(parseISO(isoUtc), "h:mm a");
  } catch {
    return "";
  }
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const SPEAKER_PALETTE = [
  { text: "text-violet-300", bg: "bg-violet-500/20", border: "border-violet-500/30" },
  { text: "text-sky-300", bg: "bg-sky-500/20", border: "border-sky-500/30" },
  { text: "text-emerald-300", bg: "bg-emerald-500/20", border: "border-emerald-500/30" },
  { text: "text-amber-300", bg: "bg-amber-500/20", border: "border-amber-500/30" },
  { text: "text-rose-300", bg: "bg-rose-500/20", border: "border-rose-500/30" },
  { text: "text-cyan-300", bg: "bg-cyan-500/20", border: "border-cyan-500/30" },
];

export function getSpeakerColor(speakerName: string) {
  let hash = 0;
  for (let i = 0; i < speakerName.length; i += 1) {
    hash = (hash * 31 + speakerName.charCodeAt(i)) >>> 0;
  }
  return SPEAKER_PALETTE[hash % SPEAKER_PALETTE.length];
}

/**
 * Binary search on sorted transcript segments using half-open [start_time, end_time) intervals.
 * Runs in O(log n) time so playback ticks stay fast even on long transcripts.
 */
export function findActiveSegmentIndex(
  segments: TranscriptSegment[],
  currentTimeSeconds: number
): number {
  if (segments.length === 0) return -1;
  let low = 0;
  let high = segments.length - 1;

  while (low <= high) {
    const mid = (low + high) >> 1;
    const seg = segments[mid];
    if (currentTimeSeconds >= seg.start_time && currentTimeSeconds < seg.end_time) {
      return mid;
    }
    if (currentTimeSeconds < seg.start_time) {
      high = mid - 1;
    } else {
      low = mid + 1;
    }
  }
  return -1;
}
