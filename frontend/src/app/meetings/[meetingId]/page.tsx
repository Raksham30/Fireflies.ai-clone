"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  Clock,
  Download,
  Hash,
  Pencil,
  Plus,
  Share2,
  Star,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { meetingKeys, useDeleteMeeting } from "@/hooks/use-meetings";
import { usePlayer } from "@/hooks/use-player";
import { useMeetingTasks } from "@/hooks/use-tasks";
import { meetingService } from "@/services/meeting-service";
import { organizationService } from "@/services/organization-service";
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
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const meetingId = Number(params.meetingId);

  const deepSegmentId = searchParams.get("segment")
    ? Number(searchParams.get("segment"))
    : null;
  const deepTime = searchParams.get("t") ? Number(searchParams.get("t")) : null;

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

  const { data: channels = [] } = useQuery({
    queryKey: ["channels", ""],
    queryFn: () => organizationService.listChannels(),
  });

  const [mobileTab, setMobileTab] = useState<"notes" | "transcript">("notes");
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [regenerateOpen, setRegenerateOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [channelMenuOpen, setChannelMenuOpen] = useState(false);
  const [tagInputOpen, setTagInputOpen] = useState(false);
  const [newTag, setNewTag] = useState("");
  const [citedSegmentId, setCitedSegmentId] = useState<number | null>(
    deepSegmentId
  );
  const [isEditingTranscript, setIsEditingTranscript] = useState(false);

  const [leftPct, setLeftPct] = useState(44);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const isDraggingRef = useRef(false);
  const deepLinkedRef = useRef(false);

  const player = usePlayer(meeting?.duration_seconds ?? 0, meetingId);
  const { togglePlay, skipBy, seek } = player;

  // Apply deep link (?segment=...&t=...) once meeting duration is loaded (without auto-playing)
  useEffect(() => {
    if (
      !deepLinkedRef.current &&
      meeting &&
      deepTime !== null &&
      Number.isFinite(deepTime)
    ) {
      deepLinkedRef.current = true;
      seek(deepTime);
      setMobileTab("transcript");
    }
  }, [meeting, deepTime, seek]);

  const toggleFav = useMutation({
    mutationFn: () =>
      organizationService.toggleFavorite(
        meetingId,
        Boolean(meeting?.is_favorite)
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(meetingId) });
    },
  });

  const addTag = useMutation({
    mutationFn: (name: string) => organizationService.addTag(meetingId, name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(meetingId) });
      setNewTag("");
      setTagInputOpen(false);
    },
  });

  const removeTag = useMutation({
    mutationFn: (name: string) => organizationService.removeTag(meetingId, name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(meetingId) });
    },
  });

  const toggleChannel = useMutation({
    mutationFn: ({
      channelId,
      isMember,
    }: {
      channelId: number;
      isMember: boolean;
    }) =>
      isMember
        ? organizationService.removeMeetingFromChannel(channelId, meetingId)
        : organizationService.addMeetingToChannel(channelId, meetingId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["channels"] });
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(meetingId) });
    },
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditingTranscript) return;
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
  }, [togglePlay, skipBy, isEditingTranscript]);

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
  const memberChannels = new Set(meeting.channel_ids ?? []);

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
                <div className="flex items-center gap-2">
                  <h1 className="truncate text-[20px] font-semibold tracking-tight text-[#F5F5F5]">
                    {meeting.title}
                  </h1>
                  <button
                    type="button"
                    onClick={() => toggleFav.mutate()}
                    aria-label={
                      meeting.is_favorite ? "Unstar meeting" : "Star meeting"
                    }
                    className={`rounded p-1 transition hover:bg-[#1B1B1B] ${
                      meeting.is_favorite
                        ? "text-amber-400"
                        : "text-[#6B6B6B] hover:text-[#F5F5F5]"
                    }`}
                  >
                    <Star
                      className="h-4 w-4"
                      fill={meeting.is_favorite ? "currentColor" : "none"}
                    />
                  </button>
                </div>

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

                {/* Tags Row */}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {meeting.tags?.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full bg-[#211B3D] px-2 py-0.5 text-[11px] font-medium text-[#C4B5FD]"
                    >
                      {tag}
                      <button
                        type="button"
                        onClick={() => removeTag.mutate(tag)}
                        className="hover:text-white"
                        aria-label={`Remove tag ${tag}`}
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  ))}
                  {tagInputOpen ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (newTag.trim()) addTag.mutate(newTag.trim());
                      }}
                      className="inline-flex items-center gap-1"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={newTag}
                        onChange={(e) => setNewTag(e.target.value)}
                        placeholder="Tag name"
                        className="h-6 w-24 rounded border border-[#2A2A2A] bg-[#242424] px-2 text-[11px] text-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setTagInputOpen(false)}
                        className="text-[#858585] hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setTagInputOpen(true)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#2A2A2A] bg-[#1B1B1B] px-2 py-0.5 text-[11px] text-[#858585] hover:text-[#F5F5F5]"
                    >
                      <Tag className="h-2.5 w-2.5" />
                      <Plus className="h-2.5 w-2.5" />
                      Tag
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap shrink-0 items-center gap-2">
            {/* Channels Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setChannelMenuOpen((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-3 py-1.5 text-[13px] font-medium text-[#F5F5F5] hover:bg-[#242424]"
              >
                <Hash className="h-3.5 w-3.5 text-[#A78BFA]" />
                Channels
              </button>
              {channelMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setChannelMenuOpen(false)}
                  />
                  <div className="absolute right-0 top-10 z-40 w-52 rounded-xl border border-[#2A2A2A] bg-[#1B1B1B] p-1.5 shadow-2xl">
                    {channels.length === 0 ? (
                      <p className="px-2.5 py-2 text-xs text-[#858585]">
                        No channels yet. Create one in the Meetings sidebar.
                      </p>
                    ) : (
                      channels.map((ch) => {
                        const checked = memberChannels.has(ch.id);
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() =>
                              toggleChannel.mutate({
                                channelId: ch.id,
                                isMember: checked,
                              })
                            }
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-[#F5F5F5] hover:bg-[#242424]"
                          >
                            <span className="flex items-center gap-2 truncate">
                              <span
                                style={{ backgroundColor: ch.color }}
                                className="h-2 w-2 rounded-full"
                              />
                              {ch.name}
                            </span>
                            {checked && (
                              <span className="text-[10px] text-emerald-400">
                                Added
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Export Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setExportOpen((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-3 py-1.5 text-[13px] font-medium text-[#F5F5F5] hover:bg-[#242424]"
              >
                <Download className="h-3.5 w-3.5" />
                Export
                <ChevronDown className="h-3 w-3 opacity-80" />
              </button>
              {exportOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setExportOpen(false)}
                  />
                  <div className="absolute right-0 top-10 z-40 w-44 rounded-xl border border-[#2A2A2A] bg-[#1B1B1B] p-1 shadow-2xl">
                    {(
                      [
                        ["txt", "Transcript (.txt)"],
                        ["markdown", "Notes (.md)"],
                        ["pdf", "Full Report (.pdf)"],
                      ] as const
                    ).map(([fmt, label]) => (
                      <a
                        key={fmt}
                        href={meetingService.getExportUrl(meeting.id, fmt)}
                        download
                        onClick={() => setExportOpen(false)}
                        className="block rounded-lg px-2.5 py-1.5 text-xs text-[#F5F5F5] hover:bg-[#242424]"
                      >
                        {label}
                      </a>
                    ))}
                  </div>
                </>
              )}
            </div>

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
            Notes & Ask Fred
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

      {/* Multi-panel Workspace */}
      <div
        ref={splitContainerRef}
        className="flex min-h-0 flex-1 overflow-hidden"
      >
        <div
          style={{ "--left-pct": `${leftPct}%` } as React.CSSProperties}
          className={`min-h-0 min-w-0 flex-1 border-r border-[#1F1F1F] lg:w-[var(--left-pct)] lg:min-w-[340px] lg:flex-none ${
            mobileTab === "notes" ? "block" : "hidden lg:block"
          }`}
        >
          <SummaryPanel
            meetingId={meetingId}
            meetingTitle={meeting.title}
            summary={summary}
            chapters={chapters}
            tasks={tasks}
            participants={meeting.participants}
            aiStatus={aiStatus}
            canEdit={isHost}
            onOpenRegenerate={() => setRegenerateOpen(true)}
            onSeekToTime={(seconds, segId) => {
              player.seek(seconds);
              if (segId) setCitedSegmentId(segId);
              setMobileTab("transcript");
            }}
          />
        </div>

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
            meetingId={meetingId}
            segments={segments}
            activeSegmentIndex={activeSegmentIndex}
            citedSegmentId={citedSegmentId}
            isPlaying={player.isPlaying}
            canEdit={isHost}
            participantNames={meeting.participants.map((p) => p.name)}
            onSeekToSegment={(start) => player.seek(start)}
            onPausePlayback={() => {
              if (player.isPlaying) {
                player.togglePlay();
              }
            }}
            onEditingChange={setIsEditingTranscript}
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
        hasManualEdits={Boolean(summary?.is_manually_edited)}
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
