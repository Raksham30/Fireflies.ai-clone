"use client";

import { useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw, RotateCw } from "lucide-react";
import { PLAYBACK_SPEEDS, type PlaybackSpeed } from "@/hooks/use-player";
import { formatTimestamp } from "@/lib/utils";
import type { TranscriptSegment } from "@/types/api";

interface SimulatedPlayerProps {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  playbackRate: PlaybackSpeed;
  segments: TranscriptSegment[];
  onTogglePlay: () => void;
  onSeek: (seconds: number) => void;
  onSkipBy: (delta: number) => void;
  onReplay: () => void;
  onChangeRate: (rate: PlaybackSpeed) => void;
}

const SEGMENT_BAR_COLORS = [
  "#8B5CF6",
  "#38BDF8",
  "#34D399",
  "#FBBF24",
  "#FB7185",
  "#22D3EE",
];

function speakerBarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return SEGMENT_BAR_COLORS[hash % SEGMENT_BAR_COLORS.length];
}

export function SimulatedPlayer({
  currentTime,
  duration,
  isPlaying,
  playbackRate,
  segments,
  onTogglePlay,
  onSeek,
  onSkipBy,
  onReplay,
  onChangeRate,
}: SimulatedPlayerProps) {
  const safeDuration = Math.max(1, duration);
  const progressPct = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));

  const trackRef = useRef<HTMLDivElement | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    time: number;
    pct: number;
  } | null>(null);

  // Sample up to 64 visual bars representing transcript segment activity (not real audio amplitude)
  const bars = useMemo(() => {
    if (segments.length === 0) return [];
    const step = Math.max(1, Math.floor(segments.length / 64));
    const sampled: { id: number; leftPct: number; widthPct: number; heightPct: number; color: string }[] = [];
    for (let i = 0; i < segments.length; i += step) {
      const seg = segments[i];
      const segDur = Math.max(1, seg.end_time - seg.start_time);
      const leftPct = (seg.start_time / safeDuration) * 100;
      const widthPct = Math.max(0.8, (segDur / safeDuration) * 100);
      const wordDensity = Math.min(100, Math.max(28, seg.text.split(/\s+/).length * 4));
      sampled.push({
        id: seg.id,
        leftPct,
        widthPct,
        heightPct: wordDensity,
        color: speakerBarColor(seg.speaker_name),
      });
    }
    return sampled;
  }, [segments, safeDuration]);

  const handleTrackMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverInfo({
      time: ratio * duration,
      pct: ratio * 100,
    });
  };

  return (
    <div className="shrink-0 border-t border-[#1F1F1F] bg-[#101010] px-4 py-3 md:px-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-2.5">
        {/* Transcript Segment Timeline + Hover Preview + Seek Slider */}
        <div className="flex items-center gap-3">
          <span className="w-14 text-right font-mono text-[13px] text-[#D4D4D4]">
            {formatTimestamp(currentTime)}
          </span>

          <div
            ref={trackRef}
            onMouseMove={handleTrackMouseMove}
            onMouseLeave={() => setHoverInfo(null)}
            className="relative flex h-6 flex-1 items-center"
          >
            {/* Hover Timestamp Preview */}
            {hoverInfo && (
              <div
                style={{ left: `${hoverInfo.pct}%` }}
                className="pointer-events-none absolute -top-7 z-20 -translate-x-1/2 rounded bg-[#242424] px-2 py-0.5 font-mono text-[11px] text-[#F5F5F5] shadow"
              >
                {formatTimestamp(hoverInfo.time)}
              </div>
            )}

            {/* Subtle speaker-colored segment activity bars */}
            <div className="pointer-events-none absolute inset-x-0 top-1/2 flex h-3 -translate-y-1/2 items-center overflow-hidden rounded-full bg-[#1C1C1C]">
              {bars.map((bar) => (
                <div
                  key={bar.id}
                  style={{
                    left: `${bar.leftPct}%`,
                    width: `${bar.widthPct}%`,
                    height: `${bar.heightPct}%`,
                    backgroundColor: bar.color,
                    opacity: bar.leftPct <= progressPct ? 0.85 : 0.25,
                  }}
                  className="absolute rounded-full transition-opacity"
                />
              ))}
            </div>

            <input
              type="range"
              aria-label="Seek meeting playback"
              min={0}
              max={duration}
              step={0.5}
              value={Math.min(currentTime, duration)}
              onChange={(e) => onSeek(Number(e.target.value))}
              className="relative z-10 h-4 w-full cursor-pointer appearance-none bg-transparent accent-[#713BEB]"
            />
          </div>

          <span className="w-14 font-mono text-[13px] text-[#858585]">
            {formatTimestamp(duration)}
          </span>
        </div>

        {/* Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span
              title="Playback is driven by a synchronized transcript timer"
              className="rounded bg-[#1B1B1B] px-2.5 py-1 text-[11px] font-medium text-[#858585]"
            >
              Simulated Playback
            </span>
            <span className="hidden text-[12px] text-[#6B6B6B] lg:inline">
              Space: Play/Pause · ←/→: ±10s
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSkipBy(-10)}
              title="Skip back 10 seconds (Left Arrow)"
              aria-label="Skip back 10 seconds"
              className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[13px] text-[#A3A3A3] transition hover:bg-[#1B1B1B] hover:text-[#F5F5F5]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>10s</span>
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              title={isPlaying ? "Pause (Space)" : "Play (Space)"}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#713BEB] text-white shadow-md transition hover:bg-[#814FF4]"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="ml-0.5 h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onSkipBy(10)}
              title="Skip forward 10 seconds (Right Arrow)"
              aria-label="Skip forward 10 seconds"
              className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[13px] text-[#A3A3A3] transition hover:bg-[#1B1B1B] hover:text-[#F5F5F5]"
            >
              <span>10s</span>
              <RotateCw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onReplay}
              title="Replay from start"
              className="rounded-lg px-2.5 py-1.5 text-[13px] text-[#A3A3A3] transition hover:bg-[#1B1B1B] hover:text-[#F5F5F5]"
            >
              Replay
            </button>
          </div>

          <div className="flex items-center gap-1">
            {PLAYBACK_SPEEDS.map((speed) => (
              <button
                key={speed}
                type="button"
                onClick={() => onChangeRate(speed)}
                title={`Playback speed ${speed}x`}
                className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition ${
                  playbackRate === speed
                    ? "bg-[#211B3D] text-[#C4B5FD]"
                    : "text-[#858585] hover:bg-[#1B1B1B] hover:text-[#F5F5F5]"
                }`}
              >
                {speed}x
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
