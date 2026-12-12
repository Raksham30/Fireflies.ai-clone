"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  Clock,
  Pencil,
  Share2,
  Trash2,
} from "lucide-react";
import { EditMeetingModal } from "@/components/modals/edit-meeting-modal";
import { RegenerateModal } from "@/components/modals/regenerate-modal";
import { SimulatedPlayer } from "@/components/player/simulated-player";
import { AvatarGroup } from "@/components/shared/avatar-group";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { SourceBadge } from "@/components/shared/source-icon";
import { SummaryPanel } from "@/components/summary/summary-panel";
import { TranscriptPanel } from "@/components/transcript/transcript-panel";
import { useCurrentUser } from "@/hooks/use-current-user";
import {
  useMeeting,
  useMeetingAIStatus,
  useMeetingChapters,
  useMeetingSummary,
  useMeetingTranscript,
  useRegenerateAI,
} from "@/hooks/use-meeting";
import { useDeleteMeeting } from "@/hooks/use-meetings";
import { usePlayer } from "@/hooks/use-player";
import { useMeetingTasks } from "@/hooks/use-tasks";
import {
  findActiveSegmentIndex,
  formatDurationCompact,
  formatLocalDate,
  formatLocalTime,
} from "@/lib/utils";
import { useUIModals } from "@/providers/app-providers";

export default function MeetingDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-[#858585]">Loading meeting...</div>
      }
    >
      <MeetingDetailContent />
    </Suspense>
  );
}

function MeetingDetailContent() {
  const params = useParams<{ meetingId: string }>();
  const router = useRouter();
  const meetingId = Number(params.meetingId);

  const { data: user } = useCurrentUser();
  const { openComingSoon } = useUIModals();
  const deleteMeeting = useDeleteMeeting();

  const {
    data: meeting,
    isLoading: meetingLoading,
    isError: meetingError,
    error,
  } = useMeeting(meetingId);
  const { data: segments = [] } = useMeetingTranscript(meetingId);
  const { data: summary } = useMeetingSummary(meetingId);
  const { data: chapters = [] } = useMeetingChapters(meetingId);
  const { data: tasks = [] } = useMeetingTasks(meetingId);
  const { data: aiStatus } = useMeetingAIStatus(meetingId);
  const regenerateAI = useRegenerateAI(meetingId);

  const [mobileTab, setMobileTab] = useState<"notes" | "transcript">("notes");
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [regenerateOpen, setRegenerateOpen] = useState(false);

  // Draggable split pane percentage for desktop (left panel width %)
  const [leftPct, setLeftPct] = useState(42);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const isDraggingRef = useRef(false);

  const player = usePlayer(meeting?.duration_seconds ?? 0, meetingId);
  const { togglePlay, skipBy } = player;

  // Global keyboard shortcuts (Space, ArrowLeft, ArrowRight) when not typing
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          target.isContentEditable
        ) {
          return;
        }
      }
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        skipBy(-10);
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        skipBy(10);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [togglePlay, skipBy]);

  // Draggable divider mouse handlers
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!isDraggingRef.current || !splitContainerRef.current) return;
      const rect = splitContainerRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setLeftPct(Math.max(30, Math.min(60, pct)));
    };
    const onMouseUp = () => {
      isDraggingRef.current = false;
      document.body.style.cursor = "";
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, []);

  const activeSegmentIndex = useMemo(
    () => findActiveSegmentIndex(segments, player.currentTime),
    [segments, player.currentTime]
  );

  if (meetingLoading) {
    return (
      <div className="space-y-4 p-6">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-[#1B1B1B]" />
        <div className="grid h-[70vh] grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="animate-pulse rounded-xl bg-[#1B1B1B]" />
          <div className="animate-pulse rounded-xl bg-[#1B1B1B]" />
        </div>
      </div>
    );
  }

  if (meetingError || !meeting) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-6 text-center">
        <h2 className="text-lg font-semibold text-[#F5F5F5]">
          Meeting unavailable
        </h2>
        <p className="mt-1 text-[14px] text-[#858585]">
          {error instanceof Error
            ? error.message
            : "This meeting does not exist or you do not have access."}
        </p>
        <Link
          href="/meetings"
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#242424] px-4 py-2 text-sm font-medium text-[#F5F5F5] hover:bg-[#2E2E2E]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Meetings
        </Link>
      </div>
    );
  }

  const isHost = meeting.host_id === (user?.id ?? 1);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Meeting Header */}
      <div className="shrink-0 border-b border-[#1F1F1F] bg-[#131313] px-4 py-3 md:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <Link
              href="/meetings"
              className="mb-1.5 inline-flex items-center gap-1.5 text-[13px] text-[#858585] transition hover:text-[#F5F5F5]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Meetings
            </Link>

            <div className="flex items-center gap-3">
              <SourceBadge source={meeting.source} />
              <div className="min-w-0">
                <h1 className="truncate text-[20px] font-semibold tracking-tight text-[#F5F5F5]">
                  {meeting.title}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#A3A3A3]">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#858585]" />
                    {formatLocalDate(meeting.meeting_date)} ·{" "}
                    {formatLocalTime(meeting.meeting_date)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[#858585]" />
                    {formatDurationCompact(meeting.duration_seconds)}
                  </span>
                  <div className="flex items-center gap-2">
                    <AvatarGroup participants={meeting.participants} maxVisible={4} />
                    <span className="hidden truncate text-[#858585] sm:inline">
                      {meeting.participants.map((p) => p.name).join(", ")}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => openComingSoon("Share Meeting Recap")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-3 py-1.5 text-[13px] font-medium text-[#F5F5F5] hover:bg-[#242424]"
            >
              <Share2 className="h-3.5 w-3.5" />
              Share
            </button>

            {isHost && (
              <>
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-3 py-1.5 text-[13px] font-medium text-[#F5F5F5] hover:bg-[#242424]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-[13px] font-medium text-red-400 hover:bg-red-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </>
            )}
          </div>
        </div>

        {/* Mobile Tab Switcher */}
        <div className="mt-3 flex gap-2 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileTab("notes")}
            className={`rounded-lg px-3 py-1.5 text-[13px] font-medium ${
              mobileTab === "notes"
                ? "bg-[#211B3D] text-[#C4B5FD]"
                : "bg-[#1B1B1B] text-[#A3A3A3]"
            }`}
          >
            Notes & Tasks
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("transcript")}
            className={`rounded-lg px-3 py-1.5 text-[13px] font-medium ${
              mobileTab === "transcript"
                ? "bg-[#211B3D] text-[#C4B5FD]"
                : "bg-[#1B1B1B] text-[#A3A3A3]"
            }`}
          >
            Transcript ({segments.length})
          </button>
        </div>
      </div>

      {/* Multi-panel Workspace with Desktop Draggable Split */}
      <div
        ref={splitContainerRef}
        className="flex min-h-0 flex-1 overflow-hidden"
      >
        <div
          style={{ "--left-pct": `${leftPct}%` } as React.CSSProperties}
          className={`min-h-0 min-w-0 flex-1 border-r border-[#1F1F1F] lg:w-[var(--left-pct)] lg:min-w-[320px] lg:flex-none ${
            mobileTab === "notes" ? "block" : "hidden lg:block"
          }`}
        >
          <SummaryPanel
            meetingId={meetingId}
            summary={summary}
            chapters={chapters}
            tasks={tasks}
            participants={meeting.participants}
            aiStatus={aiStatus}
            onOpenRegenerate={() => setRegenerateOpen(true)}
            onSeekToTime={(seconds) => {
              player.seek(seconds);
              setMobileTab("transcript");
            }}
          />
        </div>

        {/* Desktop Draggable Divider */}
        <div
          role="separator"
          aria-orientation="vertical"
          title="Drag to resize panels"
          onMouseDown={() => {
            isDraggingRef.current = true;
            document.body.style.cursor = "col-resize";
          }}
          className="hidden w-1 shrink-0 cursor-col-resize bg-transparent transition hover:bg-[#713BEB]/60 lg:block"
        />

        <div
          className={`min-h-0 min-w-0 flex-1 ${
            mobileTab === "transcript" ? "block" : "hidden lg:block"
          }`}
        >
          <TranscriptPanel
            segments={segments}
            activeSegmentIndex={activeSegmentIndex}
            isPlaying={player.isPlaying}
            onSeekToSegment={(start) => player.seek(start)}
          />
        </div>
      </div>

      {/* Persistent Simulated Media Player */}
      <SimulatedPlayer
        currentTime={player.currentTime}
        duration={player.duration}
        isPlaying={player.isPlaying}
        playbackRate={player.playbackRate}
        segments={segments}
        onTogglePlay={player.togglePlay}
        onSeek={player.seek}
        onSkipBy={player.skipBy}
        onReplay={player.replay}
        onChangeRate={player.setPlaybackRate}
      />

      <EditMeetingModal
        meeting={editOpen ? meeting : null}
        onClose={() => setEditOpen(false)}
      />

      <RegenerateModal
        open={regenerateOpen}
        isLoading={regenerateAI.isPending}
        onCancel={() => setRegenerateOpen(false)}
        onConfirm={async (extractActionItems) => {
          await regenerateAI.mutateAsync(extractActionItems);
          setRegenerateOpen(false);
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        title={`Delete "${meeting.title}"?`}
        description="This action cannot be undone. All associated transcript segments, summary notes, chapters, and action items will be permanently removed."
        isLoading={deleteMeeting.isPending}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={async () => {
          await deleteMeeting.mutateAsync(meeting.id);
          setDeleteOpen(false);
          router.push("/meetings");
        }}
      />
    </div>
  );
}
