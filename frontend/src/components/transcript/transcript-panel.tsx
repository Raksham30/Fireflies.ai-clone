"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Highlighter,
  MessageSquare,
  Navigation,
  Pencil,
  Search,
  Send,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useUpdateSegment } from "@/hooks/use-meeting";
import { useTranscriptSearch } from "@/hooks/use-transcript-search";
import { organizationService } from "@/services/organization-service";
import {
  formatTimestamp,
  getInitials,
  getSpeakerColor,
} from "@/lib/utils";
import type {
  TranscriptComment,
  TranscriptHighlight,
  TranscriptSegment,
} from "@/types/api";

const HIGHLIGHT_STYLES: Record<string, string> = {
  yellow: "border-l-4 border-l-amber-400 bg-amber-500/10",
  purple: "border-l-4 border-l-violet-400 bg-violet-500/10",
  green: "border-l-4 border-l-emerald-400 bg-emerald-500/10",
  blue: "border-l-4 border-l-sky-400 bg-sky-500/10",
  rose: "border-l-4 border-l-rose-400 bg-rose-500/10",
};

const HIGHLIGHT_DOTS: { id: string; cls: string }[] = [
  { id: "yellow", cls: "bg-amber-400" },
  { id: "purple", cls: "bg-violet-400" },
  { id: "green", cls: "bg-emerald-400" },
  { id: "blue", cls: "bg-sky-400" },
  { id: "rose", cls: "bg-rose-400" },
];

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
  currentUserId: number;
  canEdit: boolean;
  isEditing: boolean;
  isAnyEditing: boolean;
  isSaving: boolean;
  speakerOptions: string[];
  isActive: boolean;
  isCited: boolean;
  isSearchMatch: boolean;
  isCurrentSearchMatch: boolean;
  highlightColor?: string;
  comments: TranscriptComment[];
  searchQuery: string;
  onSelect: (startTime: number) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: (
    speakerName: string,
    text: string,
    applyToAllMatchingSpeaker: boolean
  ) => Promise<void>;
  onHighlight: (segmentId: number, color: string) => void;
  onRemoveHighlight: (segmentId: number) => void;
  onAddComment: (segmentId: number, content: string) => Promise<void>;
  onEditComment: (commentId: number, content: string) => Promise<void>;
  onDeleteComment: (commentId: number) => Promise<void>;
  rowRef: (el: HTMLDivElement | null) => void;
}

const TranscriptRow = React.memo(function TranscriptRow({
  segment,
  currentUserId,
  canEdit,
  isEditing,
  isAnyEditing,
  isSaving,
  speakerOptions,
  isActive,
  isCited,
  isSearchMatch,
  isCurrentSearchMatch,
  highlightColor,
  comments,
  searchQuery,
  onSelect,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onHighlight,
  onRemoveHighlight,
  onAddComment,
  onEditComment,
  onDeleteComment,
  rowRef,
}: TranscriptRowProps) {
  const color = getSpeakerColor(segment.speaker_name);
  const [hlMenuOpen, setHlMenuOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");

  const [draftSpeaker, setDraftSpeaker] = useState(segment.speaker_name);
  const [draftText, setDraftText] = useState(segment.text);
  const [applyToAllSpeaker, setApplyToAllSpeaker] = useState(false);
  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const handleStartEditClick = () => {
    setDraftSpeaker(segment.speaker_name);
    setDraftText(segment.text);
    setApplyToAllSpeaker(false);
    setConfirmBulkOpen(false);
    setEditError(null);
    onStartEdit();
  };

  useEffect(() => {
    if (isEditing && textareaRef.current) {
      const el = textareaRef.current;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [isEditing, draftText]);

  const speakerChanged =
    draftSpeaker.trim().length > 0 &&
    draftSpeaker.trim() !== segment.speaker_name;

  const handleAttemptSave = async () => {
    const cleanSpeaker = draftSpeaker.trim();
    const cleanText = draftText.trim();
    if (!cleanSpeaker) {
      setEditError("Speaker name cannot be empty.");
      return;
    }
    if (!cleanText) {
      setEditError("Transcript text cannot be empty.");
      return;
    }
    setEditError(null);
    if (applyToAllSpeaker && speakerChanged && !confirmBulkOpen) {
      setConfirmBulkOpen(true);
      return;
    }
    await onSaveEdit(cleanSpeaker, cleanText, applyToAllSpeaker && speakerChanged);
    setConfirmBulkOpen(false);
  };

  const bgClass = isActive
    ? "bg-[#211B3D]/70"
    : isCited
    ? "ring-1 ring-[#713BEB]/70 bg-[#211B3D]/40"
    : isCurrentSearchMatch
    ? "bg-amber-500/15"
    : isSearchMatch
    ? "bg-[#1C1C1C]"
    : "hover:bg-[#191919]";

  const hlClass = highlightColor ? HIGHLIGHT_STYLES[highlightColor] ?? "" : "";

  return (
    <div
      ref={rowRef}
      className={`group rounded-xl px-3.5 py-3 transition ${bgClass} ${hlClass}`}
    >
      <div className="flex items-start gap-3.5">
        <div
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${color.bg} ${color.text}`}
        >
          {getInitials(segment.speaker_name)}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={isAnyEditing}
              onClick={() => {
                if (!isAnyEditing) onSelect(segment.start_time);
              }}
              className={`flex items-center gap-2.5 text-left ${
                isAnyEditing ? "cursor-default" : ""
              }`}
            >
              <span className={`text-[14px] font-semibold ${color.text}`}>
                <HighlightedText
                  text={segment.speaker_name}
                  query={searchQuery}
                />
              </span>
              <span className="rounded bg-[#1F1F1F] px-2 py-0.5 font-mono text-[12px] text-[#A3A3A3] group-hover:text-[#F5F5F5]">
                {formatTimestamp(segment.start_time)}
              </span>
              {segment.is_edited && (
                <span className="rounded bg-[#242424] px-1.5 py-0.5 text-[10px] font-medium text-[#A3A3A3]">
                  Edited
                </span>
              )}
            </button>

            <div className="relative flex items-center gap-1 opacity-80 transition group-hover:opacity-100">
              {canEdit && !isEditing && (
                <button
                  type="button"
                  onClick={handleStartEditClick}
                  title="Edit segment"
                  aria-label="Edit segment"
                  className="rounded p-1 text-[#858585] hover:bg-[#242424] hover:text-white"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setHlMenuOpen((p) => !p)}
                title="Highlight segment"
                className={`rounded p-1 hover:bg-[#242424] ${
                  highlightColor ? "text-amber-400" : "text-[#858585] hover:text-white"
                }`}
              >
                <Highlighter className="h-3.5 w-3.5" />
              </button>

              {hlMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setHlMenuOpen(false)}
                  />
                  <div className="absolute right-8 top-7 z-30 flex items-center gap-1.5 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-2 py-1.5 shadow-xl">
                    {HIGHLIGHT_DOTS.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          onHighlight(segment.id, d.id);
                          setHlMenuOpen(false);
                        }}
                        className={`h-4 w-4 rounded-full ${d.cls} transition hover:scale-110`}
                        aria-label={`Highlight ${d.id}`}
                      />
                    ))}
                    {highlightColor && (
                      <button
                        type="button"
                        onClick={() => {
                          onRemoveHighlight(segment.id);
                          setHlMenuOpen(false);
                        }}
                        className="ml-1 text-[11px] text-[#A3A3A3] hover:text-white"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </>
              )}

              <button
                type="button"
                onClick={() => setCommentsOpen((p) => !p)}
                title="Comments"
                className={`inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] hover:bg-[#242424] ${
                  comments.length > 0
                    ? "text-[#C4B5FD]"
                    : "text-[#858585] hover:text-white"
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                {comments.length > 0 && <span>{comments.length}</span>}
              </button>
            </div>
          </div>

          {isEditing ? (
            <div
              className="mt-2 space-y-2.5 rounded-lg border border-[#713BEB]/60 bg-[#181818] p-3"
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  onCancelEdit();
                } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  void handleAttemptSave();
                }
              }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-[12px] font-medium text-[#A3A3A3]">
                  Speaker:
                </label>
                <input
                  type="text"
                  value={draftSpeaker}
                  onChange={(e) => {
                    setDraftSpeaker(e.target.value);
                    setConfirmBulkOpen(false);
                  }}
                  placeholder="Speaker name"
                  className="h-8 min-w-[160px] flex-1 rounded-md border border-[#2A2A2A] bg-[#242424] px-2.5 text-[13px] text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none"
                />
                {speakerOptions.length > 0 && (
                  <select
                    aria-label="Choose existing participant"
                    value={
                      speakerOptions.includes(draftSpeaker)
                        ? draftSpeaker
                        : "__custom__"
                    }
                    onChange={(e) => {
                      if (e.target.value !== "__custom__") {
                        setDraftSpeaker(e.target.value);
                        setConfirmBulkOpen(false);
                      }
                    }}
                    className="h-8 rounded-md border border-[#2A2A2A] bg-[#242424] px-2 text-[12px] text-[#D4D4D4] focus:border-[#713BEB] focus:outline-none"
                  >
                    <option value="__custom__">Participants...</option>
                    {speakerOptions.map((sp) => (
                      <option key={sp} value={sp}>
                        {sp}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <textarea
                ref={textareaRef}
                rows={2}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                className="w-full resize-none overflow-hidden rounded-md border border-[#2A2A2A] bg-[#242424] px-3 py-2 text-[14px] leading-relaxed text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none"
                placeholder="Edit transcript text..."
              />

              {speakerChanged && (
                <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[#D4D4D4]">
                  <input
                    type="checkbox"
                    checked={applyToAllSpeaker}
                    onChange={(e) => {
                      setApplyToAllSpeaker(e.target.checked);
                      setConfirmBulkOpen(false);
                    }}
                    className="h-3.5 w-3.5 rounded border-[#3A3A3A] bg-[#242424] accent-[#713BEB]"
                  />
                  Apply this speaker correction to all matching segments
                </label>
              )}

              {confirmBulkOpen && (
                <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-[12px] text-amber-200">
                  Replace every segment currently labeled &ldquo;
                  {segment.speaker_name}&rdquo; with &ldquo;{draftSpeaker.trim()}
                  &rdquo;? Click Save again to confirm.
                </div>
              )}

              {editError && (
                <p className="text-[12px] text-red-400">{editError}</p>
              )}

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[11px] text-[#858585]">
                  Ctrl+Enter to save · Esc to cancel
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={onCancelEdit}
                    className="rounded-md border border-[#2A2A2A] px-2.5 py-1 text-[12px] font-medium text-[#D4D4D4] hover:bg-[#242424] disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleAttemptSave()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#713BEB] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#5E2ED0] disabled:opacity-50"
                  >
                    {isSaving
                      ? "Saving..."
                      : confirmBulkOpen
                      ? "Confirm & Save"
                      : "Save"}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={isAnyEditing}
              onClick={() => {
                if (!isAnyEditing) onSelect(segment.start_time);
              }}
              className={`mt-1 block w-full text-left text-[15px] leading-relaxed text-[#E5E5E5] ${
                isAnyEditing ? "cursor-default" : ""
              }`}
            >
              <HighlightedText text={segment.text} query={searchQuery} />
            </button>
          )}

          {(commentsOpen || comments.length > 0) && (
            <div className="mt-2.5 space-y-2 border-t border-[#242424] pt-2">
              {comments.map((c) => (
                <div
                  key={c.id}
                  className="flex items-start justify-between gap-2 rounded-lg bg-[#1A1A1A] px-2.5 py-2 text-xs"
                >
                  {editingCommentId === c.id ? (
                    <div className="flex w-full items-center gap-1.5">
                      <input
                        type="text"
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        className="flex-1 rounded bg-[#242424] px-2 py-1 text-xs text-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!editText.trim()) return;
                          await onEditComment(c.id, editText.trim());
                          setEditingCommentId(null);
                        }}
                        className="text-emerald-400"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCommentId(null)}
                        className="text-[#858585]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0 flex-1">
                        <span className="font-semibold text-[#C4B5FD]">
                          {c.author_name}:{" "}
                        </span>
                        <span className="text-[#D4D4D4]">{c.content}</span>
                      </div>
                      {c.user_id === currentUserId && (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCommentId(c.id);
                              setEditText(c.content);
                            }}
                            className="p-0.5 text-[#858585] hover:text-white"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteComment(c.id)}
                            className="p-0.5 text-[#858585] hover:text-red-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ))}

              {commentsOpen && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!commentText.trim()) return;
                    await onAddComment(segment.id, commentText.trim());
                    setCommentText("");
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Add a comment..."
                    className="flex-1 rounded-lg border border-[#2A2A2A] bg-[#242424] px-2.5 py-1 text-xs text-[#F5F5F5] placeholder-[#858585] focus:border-[#713BEB] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!commentText.trim()}
                    className="rounded-lg bg-[#713BEB] p-1.5 text-white hover:bg-[#814FF4] disabled:opacity-40"
                    aria-label="Post comment"
                  >
                    <Send className="h-3 w-3" />
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

interface TranscriptPanelProps {
  meetingId: number;
  segments: TranscriptSegment[];
  activeSegmentIndex: number;
  citedSegmentId?: number | null;
  isPlaying: boolean;
  canEdit?: boolean;
  participantNames?: string[];
  onSeekToSegment: (startTime: number) => void;
  onPausePlayback?: () => void;
  onEditingChange?: (isEditing: boolean) => void;
}

export function TranscriptPanel({
  meetingId,
  segments,
  activeSegmentIndex,
  citedSegmentId,
  isPlaying,
  canEdit = false,
  participantNames = [],
  onSeekToSegment,
  onPausePlayback,
  onEditingChange,
}: TranscriptPanelProps) {
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const updateSegment = useUpdateSegment(meetingId);
  const [speakerFilter, setSpeakerFilter] = useState<string>("all");
  const [highlightsOnly, setHighlightsOnly] = useState(false);
  const [copied, setCopied] = useState(false);
  const [editingSegmentId, setEditingSegmentId] = useState<number | null>(null);

  useEffect(() => {
    onEditingChange?.(editingSegmentId !== null);
  }, [editingSegmentId, onEditingChange]);

  const { data: highlights = [] } = useQuery({
    queryKey: ["meetings", "highlights", meetingId],
    queryFn: () => organizationService.listHighlights(meetingId),
    enabled: meetingId > 0,
  });

  const { data: comments = [] } = useQuery({
    queryKey: ["meetings", "comments", meetingId],
    queryFn: () => organizationService.listComments(meetingId),
    enabled: meetingId > 0,
  });

  const highlightBySeg = useMemo(() => {
    const map = new Map<number, TranscriptHighlight>();
    for (const h of highlights) map.set(h.segment_id, h);
    return map;
  }, [highlights]);

  const commentsBySeg = useMemo(() => {
    const map = new Map<number, TranscriptComment[]>();
    for (const c of comments) {
      const list = map.get(c.segment_id) ?? [];
      list.push(c);
      map.set(c.segment_id, list);
    }
    return map;
  }, [comments]);

  const upsertHighlight = useMutation({
    mutationFn: ({ segId, color }: { segId: number; color: string }) =>
      organizationService.upsertHighlight(meetingId, segId, color),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: ["meetings", "highlights", meetingId],
      }),
  });

  const removeHighlight = useMutation({
    mutationFn: (segId: number) =>
      organizationService.deleteHighlight(meetingId, segId),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: ["meetings", "highlights", meetingId],
      }),
  });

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

  const speakerOptions = useMemo(() => {
    const seen = new Set<string>(speakers);
    const list = [...speakers];
    for (const name of participantNames) {
      if (name && !seen.has(name)) {
        seen.add(name);
        list.push(name);
      }
    }
    return list;
  }, [speakers, participantNames]);

  const filteredWithOriginalIdx = useMemo(() => {
    return segments
      .map((seg, origIdx) => ({ seg, origIdx }))
      .filter(({ seg }) => {
        if (speakerFilter !== "all" && seg.speaker_name !== speakerFilter) {
          return false;
        }
        if (highlightsOnly && !highlightBySeg.has(seg.id)) {
          return false;
        }
        return true;
      });
  }, [segments, speakerFilter, highlightsOnly, highlightBySeg]);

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
  const rowRefs = useRef<Map<number, HTMLDivElement | null>>(new Map());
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
    if (!autoFollow || activeSegmentIndex < 0 || editingSegmentId !== null) return;
    scrollToSegment(activeSegmentIndex);
  }, [activeSegmentIndex, autoFollow, editingSegmentId]);

  useEffect(() => {
    if (activeMatchSegmentIndex >= 0) {
      scrollToSegment(activeMatchSegmentIndex);
    }
  }, [activeMatchSegmentIndex, currentMatchNumber]);

  useEffect(() => {
    if (!citedSegmentId || segments.length === 0) return;
    const idx = segments.findIndex((s) => s.id === citedSegmentId);
    if (idx >= 0) {
      setTimeout(() => scrollToSegment(idx), 150);
    }
  }, [citedSegmentId, segments]);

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
      {/* Transcript Header */}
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
          <button
            type="button"
            onClick={() => setHighlightsOnly((p) => !p)}
            title="Show highlighted segments only"
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[12px] font-medium transition ${
              highlightsOnly
                ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                : "border-[#2A2A2A] bg-[#1B1B1B] text-[#A3A3A3] hover:text-white"
            }`}
          >
            <Highlighter className="h-3.5 w-3.5" />
            <span>{highlights.length}</span>
          </button>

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
              currentUserId={user?.id ?? 1}
              canEdit={canEdit}
              isEditing={editingSegmentId === seg.id}
              isAnyEditing={editingSegmentId !== null}
              isSaving={
                updateSegment.isPending && editingSegmentId === seg.id
              }
              speakerOptions={speakerOptions}
              isActive={origIdx === activeSegmentIndex}
              isCited={citedSegmentId === seg.id}
              isSearchMatch={matchSet.has(origIdx)}
              isCurrentSearchMatch={origIdx === activeMatchSegmentIndex}
              highlightColor={highlightBySeg.get(seg.id)?.color}
              comments={commentsBySeg.get(seg.id) ?? []}
              searchQuery={query}
              onSelect={(start) => {
                setAutoFollow(true);
                onSeekToSegment(start);
              }}
              onStartEdit={() => {
                onPausePlayback?.();
                setEditingSegmentId(seg.id);
              }}
              onCancelEdit={() => setEditingSegmentId(null)}
              onSaveEdit={async (
                speakerName,
                text,
                applyToAllMatchingSpeaker
              ) => {
                await updateSegment.mutateAsync({
                  segmentId: seg.id,
                  speaker_name: speakerName,
                  text,
                  apply_to_all_matching_speaker: applyToAllMatchingSpeaker,
                });
                setEditingSegmentId(null);
              }}
              onHighlight={(segId, color) =>
                upsertHighlight.mutate({ segId, color })
              }
              onRemoveHighlight={(segId) => removeHighlight.mutate(segId)}
              onAddComment={async (segId, content) => {
                await organizationService.createComment(meetingId, segId, content);
                await queryClient.invalidateQueries({
                  queryKey: ["meetings", "comments", meetingId],
                });
              }}
              onEditComment={async (commentId, content) => {
                await organizationService.updateComment(
                  meetingId,
                  commentId,
                  content
                );
                await queryClient.invalidateQueries({
                  queryKey: ["meetings", "comments", meetingId],
                });
              }}
              onDeleteComment={async (commentId) => {
                await organizationService.deleteComment(meetingId, commentId);
                await queryClient.invalidateQueries({
                  queryKey: ["meetings", "comments", meetingId],
                });
              }}
              rowRef={(el) => {
                rowRefs.current.set(origIdx, el);
              }}
            />
          ))
        )}
      </div>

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
