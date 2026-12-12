"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];

/**
 * Single-source-of-truth simulated media player clock.
 * Uses performance.now() + requestAnimationFrame so playback stays drift-free
 * across speed changes and pauses without requiring an actual audio file.
 */
export function usePlayer(durationSeconds: number, resetKey?: number | string) {
  const safeDuration = Math.max(0, durationSeconds);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<PlaybackSpeed>(1);

  const rafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number | null>(null);
  const currentTimeRef = useRef(0);
  const rateRef = useRef<PlaybackSpeed>(1);
  const durationRef = useRef(safeDuration);

  useEffect(() => {
    rateRef.current = playbackRate;
  }, [playbackRate]);

  useEffect(() => {
    durationRef.current = safeDuration;
  }, [safeDuration]);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    lastTickRef.current = null;
  }, []);

  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey);
    setCurrentTime(0);
    setIsPlaying(false);
  }

  useEffect(() => {
    stopLoop();
    currentTimeRef.current = 0;
  }, [resetKey, stopLoop]);

  useEffect(() => {
    if (!isPlaying) {
      stopLoop();
      return;
    }

    lastTickRef.current = performance.now();

    const tick = (now: number) => {
      const prev = lastTickRef.current ?? now;
      lastTickRef.current = now;
      const elapsedSec = ((now - prev) / 1000) * rateRef.current;
      const next = Math.min(durationRef.current, currentTimeRef.current + elapsedSec);

      currentTimeRef.current = next;
      setCurrentTime(next);

      if (next >= durationRef.current) {
        setIsPlaying(false);
        stopLoop();
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return stopLoop;
  }, [isPlaying, stopLoop]);

  const seek = useCallback(
    (seconds: number) => {
      const clamped = Math.max(0, Math.min(safeDuration, seconds));
      currentTimeRef.current = clamped;
      setCurrentTime(clamped);
    },
    [safeDuration]
  );

  const play = useCallback(() => {
    if (safeDuration <= 0) return;
    if (currentTimeRef.current >= safeDuration) {
      currentTimeRef.current = 0;
      setCurrentTime(0);
    }
    setIsPlaying(true);
  }, [safeDuration]);

  const pause = useCallback(() => {
    setIsPlaying(false);
  }, []);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      pause();
    } else {
      play();
    }
  }, [isPlaying, pause, play]);

  const skipBy = useCallback(
    (deltaSeconds: number) => {
      seek(currentTimeRef.current + deltaSeconds);
    },
    [seek]
  );

  const replay = useCallback(() => {
    seek(0);
    setIsPlaying(true);
  }, [seek]);

  return {
    currentTime,
    duration: safeDuration,
    isPlaying,
    playbackRate,
    setPlaybackRate,
    play,
    pause,
    togglePlay,
    seek,
    skipBy,
    replay,
  };
}
