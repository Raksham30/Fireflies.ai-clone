"use client";

import { useEffect, useState } from "react";
import {
  BarChart2,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Copy,
  HelpCircle,
  ListChecks,
  ListOrdered,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { AskFredChat } from "@/components/assistant/ask-fred-chat";
import { useUpdateSummary } from "@/hooks/use-meeting";
import {
  useCreateTask,
  useDeleteTask,
  useUpdateTask,
} from "@/hooks/use-tasks";
import { analyticsService } from "@/services/analytics-service";
import {
  formatDurationCompact,
  formatLocalDate,
  formatLocalTime,
  formatTimestamp,
  getInitials,
  getSpeakerColor,
} from "@/lib/utils";
import type {
  AIStatusResponse,
  EvidenceItem,
  MeetingChapter,
  MeetingSummary,
  Participant,
  TaskItem,
} from "@/types/api";

interface SummaryPanelProps {
  meetingId: number;
  meetingTitle: string;
  summary: MeetingSummary | undefined;
  chapters: MeetingChapter[];
  tasks: TaskItem[];
  participants: Participant[];
  aiStatus?: AIStatusResponse;
  canEdit?: boolean;
  onOpenRegenerate?: () => void;
  onSeekToTime: (seconds: number, segmentId?: number | null) => void;
}

type LeftTab = "summary" | "tasks" | "chapters" | "ask" | "analytics";

function TimestampPill({
  timestamp,
  segmentId,
  onSeek,
}: {
  timestamp: number | null | undefined;
  segmentId?: number | null;
  onSeek: (s: number, segId?: number | null) => void;
}) {
  if (timestamp === null || timestamp === undefined) return null;
  return (
    <button
      type="button"
      onClick={() => onSeek(timestamp, segmentId)}
      title={`Jump to ${formatTimestamp(timestamp)}`}
      className="ml-1.5 inline-flex shrink-0 items-center rounded bg-[#211B3D] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#C4B5FD] transition hover:bg-[#713BEB] hover:text-white"
    >
      {formatTimestamp(timestamp)}
    </button>
  );
}

export function SummaryPanel({
  meetingId,
  meetingTitle,
  summary,
  chapters,
  tasks,
  participants,
  aiStatus,
  canEdit = false,
  onOpenRegenerate,
  onSeekToTime,
}: SummaryPanelProps) {
  const createTask = useCreateTask(meetingId);
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const updateSummary = useUpdateSummary(meetingId);

  const [activeTab, setActiveTab] = useState<LeftTab>("summary");
  const [questionsOpen, setQuestionsOpen] = useState(true);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Manual summary editing state
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [notesDirty, setNotesDirty] = useState(false);
  const [draftOverview, setDraftOverview] = useState("");
  const [draftSummary, setDraftSummary] = useState("");
  const [draftKeyPoints, setDraftKeyPoints] = useState<
    Array<{ text: string; source_segment_id: number | null; originalText: string }>
  >([]);
  const [draftDecisions, setDraftDecisions] = useState<
    Array<{ text: string; source_segment_id: number | null; originalText: string }>
  >([]);
  const [draftOpenQuestions, setDraftOpenQuestions] = useState<
    Array<{ text: string; source_segment_id: number | null; originalText: string }>
  >([]);
  const [draftTopics, setDraftTopics] = useState<string[]>([]);
  const [newTopicInput, setNewTopicInput] = useState("");
  const [notesError, setNotesError] = useState<string | null>(null);
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);

  useEffect(() => {
    if (!isEditingNotes || !notesDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isEditingNotes, notesDirty]);

  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskAssignee, setNewTaskAssignee] = useState("");
  const [newTaskDue, setNewTaskDue] = useState("");

  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAssignee, setEditAssignee] = useState("");
  const [editDue, setEditDue] = useState("");

  const { data: analytics } = useQuery({
    queryKey: ["meetings", "analytics", meetingId],
    queryFn: () => analyticsService.getMeetingAnalytics(meetingId),
    enabled: activeTab === "analytics" && meetingId > 0,
  });

  const isProcessing =
    aiStatus?.status === "pending" || aiStatus?.status === "processing";

  const handleCopySummary = async () => {
    if (!summary) return;
    const lines = [
      "OVERVIEW",
      summary.overview,
      "",
      "SUMMARY",
      summary.summary,
    ];
    if (summary.key_points.length > 0) {
      lines.push("", "KEY POINTS", ...summary.key_points.map((p) => `- ${p}`));
    }
    if (summary.decisions.length > 0) {
      lines.push("", "DECISIONS", ...summary.decisions.map((d) => `- ${d}`));
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedSummary(true);
      toast.success("Summary copied to clipboard");
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      toast.error("Could not copy summary");
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim() || createTask.isPending) return;
    await createTask.mutateAsync({
      title: newTaskTitle.trim(),
      assignee_name: newTaskAssignee.trim() || null,
      due_date: newTaskDue || null,
    });
    setNewTaskTitle("");
    setNewTaskAssignee("");
    setNewTaskDue("");
  };

  const startEdit = (task: TaskItem) => {
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditAssignee(task.assignee_name || "");
    setEditDue(task.due_date || "");
  };

  const saveEdit = async (taskId: number) => {
    if (!editTitle.trim()) return;
    await updateTask.mutateAsync({
      taskId,
      payload: {
        title: editTitle.trim(),
        assignee_name: editAssignee.trim() || null,
        due_date: editDue || null,
      },
    });
    setEditingTaskId(null);
  };

  const tabClass = (tab: LeftTab) =>
    `inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition ${
      activeTab === tab
        ? "bg-[#211B3D] text-[#C4B5FD]"
        : "text-[#A3A3A3] hover:bg-[#1E1E1E] hover:text-[#F5F5F5]"
    }`;

  const keyPointItems: EvidenceItem[] =
    summary?.key_points_evidence && summary.key_points_evidence.length > 0
      ? summary.key_points_evidence
      : (summary?.key_points ?? []).map((text) => ({
          text,
          source_segment_id: null,
          timestamp: null,
        }));

  const decisionItems: EvidenceItem[] =
    summary?.decisions_evidence && summary.decisions_evidence.length > 0
      ? summary.decisions_evidence
      : (summary?.decisions ?? []).map((text) => ({
          text,
          source_segment_id: null,
          timestamp: null,
        }));

  const topics = summary?.topics ?? [];
  const openQuestions = summary?.open_questions ?? [];

  const startEditingNotes = () => {
    if (!summary) return;
    setDraftOverview(summary.overview);
    setDraftSummary(summary.summary);
    setDraftKeyPoints(
      keyPointItems.map((item) => ({
        text: item.text,
        source_segment_id: item.source_segment_id ?? null,
        originalText: item.text,
      }))
    );
    setDraftDecisions(
      decisionItems.map((item) => ({
        text: item.text,
        source_segment_id: item.source_segment_id ?? null,
        originalText: item.text,
      }))
    );
    setDraftOpenQuestions(
      openQuestions.map((item) => ({
        text: item.text,
        source_segment_id: item.source_segment_id ?? null,
        originalText: item.text,
      }))
    );
    setDraftTopics([...topics]);
    setNewTopicInput("");
    setNotesError(null);
    setNotesDirty(false);
    setDiscardDialogOpen(false);
    setActiveTab("summary");
    setIsEditingNotes(true);
  };

  const attemptCancelNotes = () => {
    if (notesDirty) {
      setDiscardDialogOpen(true);
      return;
    }
    setIsEditingNotes(false);
    setNotesDirty(false);
    setDiscardDialogOpen(false);
  };

  const saveEditedNotes = async () => {
    if (!draftOverview.trim()) {
      setNotesError("Overview cannot be empty.");
      return;
    }
    if (!draftSummary.trim()) {
      setNotesError("Detailed summary cannot be empty.");
      return;
    }
    setNotesError(null);

    const normalizeList = (
      items: Array<{
        text: string;
        source_segment_id: number | null;
        originalText: string;
      }>
    ) =>
      items
        .map((item) => {
          const cleaned = item.text.trim();
          if (!cleaned) return null;
          // Preserve citation ONLY if text is unchanged
          const segId =
            cleaned === item.originalText.trim()
              ? item.source_segment_id
              : null;
          return { text: cleaned, source_segment_id: segId };
        })
        .filter(
          (x): x is { text: string; source_segment_id: number | null } =>
            x !== null
        );

    await updateSummary.mutateAsync({
      overview: draftOverview.trim(),
      summary: draftSummary.trim(),
      key_points: normalizeList(draftKeyPoints),
      decisions: normalizeList(draftDecisions),
      topics: draftTopics.map((t) => t.trim()).filter(Boolean),
      open_questions: normalizeList(draftOpenQuestions),
    });
    setIsEditingNotes(false);
    setNotesDirty(false);
    setDiscardDialogOpen(false);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#131313]">
      {/* Section Tabs */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#1F1F1F] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab("summary")}
            className={tabClass("summary")}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Summary
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("tasks")}
            className={tabClass("tasks")}
          >
            <ListChecks className="h-3.5 w-3.5" />
            Tasks ({tasks.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("chapters")}
            className={tabClass("chapters")}
          >
            <ListOrdered className="h-3.5 w-3.5" />
            Chapters ({chapters.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("ask")}
            className={tabClass("ask")}
          >
            <Bot className="h-3.5 w-3.5" />
            Ask Fred
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("analytics")}
            className={tabClass("analytics")}
          >
            <BarChart2 className="h-3.5 w-3.5" />
            Analytics
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {summary && activeTab === "summary" && !isEditingNotes && (
            <button
              type="button"
              onClick={handleCopySummary}
              title="Copy summary"
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-2 text-xs font-medium text-[#D4D4D4] transition hover:bg-[#242424] hover:text-white"
            >
              {copiedSummary ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              <span>Copy</span>
            </button>
          )}
          {canEdit && summary && activeTab === "summary" && !isEditingNotes && (
            <button
              type="button"
              onClick={startEditingNotes}
              title="Edit notes"
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-2 text-xs font-medium text-[#D4D4D4] transition hover:bg-[#242424] hover:text-white"
            >
              <Pencil className="h-3 w-3" />
              <span>Edit Notes</span>
            </button>
          )}
          {aiStatus?.can_regenerate &&
            onOpenRegenerate &&
            activeTab === "summary" &&
            !isEditingNotes && (
              <button
                type="button"
                onClick={onOpenRegenerate}
                title="Regenerate meeting notes"
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-2 text-xs font-medium text-[#C4B5FD] transition hover:border-[#713BEB]/60 hover:bg-[#211B3D]"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Regenerate</span>
              </button>
            )}
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto px-5 py-5">
        {isProcessing && activeTab !== "ask" && (
          <div className="mb-5 flex items-center gap-3 rounded-xl border border-[#2E264D] bg-[#211B3D]/50 px-4 py-3">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#A78BFA]" />
            <div>
              <p className="text-[14px] font-medium text-[#F5F5F5]">
                Generating meeting notes...
              </p>
              <p className="text-[12px] text-[#A3A3A3]">
                Identifying decisions, chapters, and action items.
              </p>
            </div>
          </div>
        )}

        {activeTab === "summary" && (
          <div className="space-y-6">
            {summary?.ai_notes_outdated && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-[13px] text-amber-200">
                <span>
                  The transcript has changed since these notes were generated.
                </span>
                {canEdit && onOpenRegenerate && (
                  <button
                    type="button"
                    onClick={onOpenRegenerate}
                    className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 text-[12px] font-medium text-amber-100 hover:bg-amber-500/30"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Regenerate notes
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[18px] font-semibold text-[#F5F5F5]">
                Meeting Notes & Summary
              </h2>
              {summary && (
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[12px] font-medium ${
                      summary.is_ai_generated
                        ? "bg-[#211B3D] text-[#C4B5FD]"
                        : "bg-[#1E1E1E] text-[#A3A3A3]"
                    }`}
                  >
                    {summary.is_ai_generated
                      ? "AI Generated"
                      : "Auto-extracted notes"}
                  </span>
                  {summary.is_manually_edited && (
                    <span className="rounded-full border border-[#713BEB]/40 bg-[#211B3D]/70 px-2.5 py-0.5 text-[12px] font-medium text-[#C4B5FD]">
                      Edited
                    </span>
                  )}
                  {(summary.edited_at || aiStatus?.processed_at) && (
                    <span className="text-[12px] text-[#858585]">
                      Updated{" "}
                      {formatLocalDate(
                        summary.edited_at || aiStatus!.processed_at!
                      )}{" "}
                      ·{" "}
                      {formatLocalTime(
                        summary.edited_at || aiStatus!.processed_at!
                      )}
                    </span>
                  )}
                </div>
              )}
            </div>

            {summary && isEditingNotes ? (
              <div className="space-y-5 rounded-xl border border-[#2A2A2A] bg-[#181818] p-4">
                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                    Executive Overview
                  </label>
                  <textarea
                    rows={3}
                    value={draftOverview}
                    onChange={(e) => {
                      setDraftOverview(e.target.value);
                      setNotesDirty(true);
                    }}
                    className="w-full rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 py-2 text-[14px] text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                    Detailed Summary
                  </label>
                  <textarea
                    rows={6}
                    value={draftSummary}
                    onChange={(e) => {
                      setDraftSummary(e.target.value);
                      setNotesDirty(true);
                    }}
                    className="w-full rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 py-2 text-[14px] leading-relaxed text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none"
                  />
                </div>

                {/* Editable Key Points */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-[12px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                      Key Discussion Points
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftKeyPoints((prev) => [
                          ...prev,
                          { text: "", source_segment_id: null, originalText: "" },
                        ]);
                        setNotesDirty(true);
                      }}
                      className="inline-flex items-center gap-1 text-[12px] text-[#C4B5FD] hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add point
                    </button>
                  </div>
                  <div className="space-y-2">
                    {draftKeyPoints.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={item.text}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftKeyPoints((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, text: val } : it
                              )
                            );
                            setNotesDirty(true);
                          }}
                          className="flex-1 rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 py-1.5 text-[13px] text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none"
                          placeholder="Key point..."
                        />
                        {item.source_segment_id !== null &&
                          item.text.trim() === item.originalText.trim() && (
                            <button
                              type="button"
                              title="Remove citation"
                              onClick={() => {
                                setDraftKeyPoints((prev) =>
                                  prev.map((it, i) =>
                                    i === idx
                                      ? { ...it, source_segment_id: null }
                                      : it
                                  )
                                );
                                setNotesDirty(true);
                              }}
                              className="rounded border border-[#2A2A2A] px-1.5 py-1 text-[10px] text-[#A3A3A3] hover:text-white"
                            >
                              Unlink
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => {
                            setDraftKeyPoints((prev) =>
                              prev.filter((_, i) => i !== idx)
                            );
                            setNotesDirty(true);
                          }}
                          aria-label="Remove key point"
                          className="rounded p-1 text-[#858585] hover:bg-[#242424] hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Editable Decisions */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-[12px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                      Key Decisions
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftDecisions((prev) => [
                          ...prev,
                          { text: "", source_segment_id: null, originalText: "" },
                        ]);
                        setNotesDirty(true);
                      }}
                      className="inline-flex items-center gap-1 text-[12px] text-[#C4B5FD] hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add decision
                    </button>
                  </div>
                  <div className="space-y-2">
                    {draftDecisions.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={item.text}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftDecisions((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, text: val } : it
                              )
                            );
                            setNotesDirty(true);
                          }}
                          className="flex-1 rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 py-1.5 text-[13px] text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none"
                          placeholder="Decision..."
                        />
                        {item.source_segment_id !== null &&
                          item.text.trim() === item.originalText.trim() && (
                            <button
                              type="button"
                              title="Remove citation"
                              onClick={() => {
                                setDraftDecisions((prev) =>
                                  prev.map((it, i) =>
                                    i === idx
                                      ? { ...it, source_segment_id: null }
                                      : it
                                  )
                                );
                                setNotesDirty(true);
                              }}
                              className="rounded border border-[#2A2A2A] px-1.5 py-1 text-[10px] text-[#A3A3A3] hover:text-white"
                            >
                              Unlink
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => {
                            setDraftDecisions((prev) =>
                              prev.filter((_, i) => i !== idx)
                            );
                            setNotesDirty(true);
                          }}
                          aria-label="Remove decision"
                          className="rounded p-1 text-[#858585] hover:bg-[#242424] hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Editable Topics */}
                <div>
                  <label className="mb-2 block text-[12px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                    Topics
                  </label>
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {draftTopics.map((topic, idx) => (
                      <span
                        key={`${topic}-${idx}`}
                        className="inline-flex items-center gap-1 rounded-full border border-[#2A2A2A] bg-[#242424] px-2.5 py-0.5 text-[12px] text-[#E5E5E5]"
                      >
                        {topic}
                        <button
                          type="button"
                          onClick={() => {
                            setDraftTopics((prev) =>
                              prev.filter((_, i) => i !== idx)
                            );
                            setNotesDirty(true);
                          }}
                          aria-label={`Remove topic ${topic}`}
                          className="text-[#858585] hover:text-red-400"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newTopicInput}
                      onChange={(e) => setNewTopicInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && newTopicInput.trim()) {
                          e.preventDefault();
                          setDraftTopics((prev) => [
                            ...prev,
                            newTopicInput.trim(),
                          ]);
                          setNewTopicInput("");
                          setNotesDirty(true);
                        }
                      }}
                      placeholder="Add a topic and press Enter..."
                      className="flex-1 rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 py-1.5 text-[13px] text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newTopicInput.trim()) return;
                        setDraftTopics((prev) => [
                          ...prev,
                          newTopicInput.trim(),
                        ]);
                        setNewTopicInput("");
                        setNotesDirty(true);
                      }}
                      className="rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 py-1.5 text-[12px] font-medium text-[#E5E5E5] hover:bg-[#2E2E2E]"
                    >
                      Add
                    </button>
                  </div>
                </div>

                {/* Editable Open Questions */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-[12px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                      Open Questions
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftOpenQuestions((prev) => [
                          ...prev,
                          { text: "", source_segment_id: null, originalText: "" },
                        ]);
                        setNotesDirty(true);
                      }}
                      className="inline-flex items-center gap-1 text-[12px] text-[#C4B5FD] hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add question
                    </button>
                  </div>
                  <div className="space-y-2">
                    {draftOpenQuestions.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={item.text}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftOpenQuestions((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, text: val } : it
                              )
                            );
                            setNotesDirty(true);
                          }}
                          className="flex-1 rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 py-1.5 text-[13px] text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none"
                          placeholder="Open question..."
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setDraftOpenQuestions((prev) =>
                              prev.filter((_, i) => i !== idx)
                            );
                            setNotesDirty(true);
                          }}
                          aria-label="Remove open question"
                          className="rounded p-1 text-[#858585] hover:bg-[#242424] hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {notesError && (
                  <p className="text-[13px] text-red-400">{notesError}</p>
                )}

                {discardDialogOpen && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[13px] text-amber-200">
                    <span>Discard unsaved changes to these notes?</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDiscardDialogOpen(false)}
                        className="rounded border border-[#2A2A2A] bg-[#242424] px-2.5 py-1 text-xs text-white"
                      >
                        Keep editing
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsEditingNotes(false);
                          setNotesDirty(false);
                          setDiscardDialogOpen(false);
                        }}
                        className="rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-500"
                      >
                        Discard
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 border-t border-[#262626] pt-3">
                  <button
                    type="button"
                    disabled={updateSummary.isPending}
                    onClick={attemptCancelNotes}
                    className="rounded-lg border border-[#2A2A2A] bg-[#242424] px-3.5 py-1.5 text-[13px] font-medium text-[#E5E5E5] hover:bg-[#2E2E2E] disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={updateSummary.isPending}
                    onClick={() => void saveEditedNotes()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#713BEB] px-4 py-1.5 text-[13px] font-medium text-white hover:bg-[#5E2ED0] disabled:opacity-50"
                  >
                    {updateSummary.isPending ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </div>
            ) : summary ? (
              <div className="space-y-6 text-[15px] leading-relaxed">
                <div>
                  <h3 className="mb-1.5 text-[13px] font-semibold uppercase tracking-wider text-[#858585]">
                    AI Overview
                  </h3>
                  <p className="text-[#F5F5F5]">{summary.overview}</p>
                </div>

                <div className="border-t border-[#1F1F1F] pt-5">
                  <h3 className="mb-1.5 text-[13px] font-semibold uppercase tracking-wider text-[#858585]">
                    Detailed Summary
                  </h3>
                  <p className="whitespace-pre-line text-[#B5B5B5]">
                    {summary.summary}
                  </p>
                </div>

                {keyPointItems.length > 0 && (
                  <div className="border-t border-[#1F1F1F] pt-5">
                    <h3 className="mb-2.5 text-[13px] font-semibold uppercase tracking-wider text-[#858585]">
                      Key Discussion Points
                    </h3>
                    <ul className="space-y-2.5 text-[#D4D4D4]">
                      {keyPointItems.map((point, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#713BEB]" />
                          <span className="flex-1">
                            {point.text}
                            <TimestampPill
                              timestamp={point.timestamp}
                              segmentId={point.source_segment_id}
                              onSeek={onSeekToTime}
                            />
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {decisionItems.length > 0 && (
                  <div className="border-t border-[#1F1F1F] pt-5">
                    <h3 className="mb-2.5 text-[13px] font-semibold uppercase tracking-wider text-[#858585]">
                      Key Decisions
                    </h3>
                    <ul className="space-y-2.5 text-[#D4D4D4]">
                      {decisionItems.map((decision, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                          <span className="flex-1">
                            {decision.text}
                            <TimestampPill
                              timestamp={decision.timestamp}
                              segmentId={decision.source_segment_id}
                              onSeek={onSeekToTime}
                            />
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {topics.length > 0 && (
                  <div className="border-t border-[#1F1F1F] pt-5">
                    <h3 className="mb-2.5 text-[13px] font-semibold uppercase tracking-wider text-[#858585]">
                      Topics
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {topics.map((topic) => (
                        <span
                          key={topic}
                          className="rounded-full border border-[#2A2A2A] bg-[#1B1B1B] px-3 py-1 text-[13px] text-[#D4D4D4]"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {openQuestions.length > 0 && (
                  <div className="border-t border-[#1F1F1F] pt-5">
                    <button
                      type="button"
                      onClick={() => setQuestionsOpen((prev) => !prev)}
                      className="flex w-full items-center justify-between text-left"
                    >
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-wider text-[#858585]">
                        <HelpCircle className="h-3.5 w-3.5" />
                        Open Questions ({openQuestions.length})
                      </span>
                      {questionsOpen ? (
                        <ChevronDown className="h-4 w-4 text-[#858585]" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-[#858585]" />
                      )}
                    </button>

                    {questionsOpen && (
                      <ul className="mt-2.5 space-y-2 text-[#D4D4D4]">
                        {openQuestions.map((q, idx) => (
                          <li key={idx} className="flex items-start gap-2.5">
                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                            <span className="flex-1">
                              {q.text}
                              <TimestampPill
                                timestamp={q.timestamp}
                                segmentId={q.source_segment_id}
                                onSeek={onSeekToTime}
                              />
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            ) : !isProcessing ? (
              <p className="text-[15px] text-[#858585]">
                No summary available yet.
              </p>
            ) : null}
          </div>
        )}

        {activeTab === "tasks" && (
          <div className="space-y-4">
            <h2 className="text-[18px] font-semibold text-[#F5F5F5]">
              Action Items
            </h2>

            <div className="space-y-1.5">
              {tasks.length === 0 ? (
                <p className="py-4 text-[15px] text-[#858585]">
                  No action items yet. Add one below.
                </p>
              ) : (
                tasks.map((task) => (
                  <div
                    key={task.id}
                    className="rounded-lg bg-[#181818] px-3.5 py-3 transition hover:bg-[#1E1E1E]"
                  >
                    {editingTaskId === task.id ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 py-1.5 text-[14px] text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none"
                        />
                        <div className="flex flex-wrap gap-2">
                          <input
                            type="text"
                            value={editAssignee}
                            onChange={(e) => setEditAssignee(e.target.value)}
                            placeholder="Assignee"
                            list="meeting-participants-list"
                            className="flex-1 rounded-lg border border-[#2A2A2A] bg-[#242424] px-2.5 py-1.5 text-[13px] text-[#F5F5F5] focus:outline-none"
                          />
                          <input
                            type="date"
                            value={editDue}
                            onChange={(e) => setEditDue(e.target.value)}
                            className="rounded-lg border border-[#2A2A2A] bg-[#242424] px-2.5 py-1.5 text-[13px] text-[#F5F5F5] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => saveEdit(task.id)}
                            className="rounded-lg bg-[#713BEB] p-1.5 text-white hover:bg-[#814FF4]"
                            aria-label="Save task"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTaskId(null)}
                            className="rounded-lg bg-[#242424] p-1.5 text-[#A3A3A3] hover:text-white"
                            aria-label="Cancel edit"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            updateTask.mutate({
                              taskId: task.id,
                              payload: { is_completed: !task.is_completed },
                            })
                          }
                          className="mt-0.5 shrink-0 text-[#858585] hover:text-[#A78BFA]"
                          aria-label={
                            task.is_completed
                              ? "Reopen action item"
                              : "Complete action item"
                          }
                        >
                          {task.is_completed ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          ) : (
                            <Circle className="h-4 w-4" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-[15px] ${
                              task.is_completed
                                ? "text-[#858585] line-through"
                                : "text-[#F5F5F5]"
                            }`}
                          >
                            {task.title}
                          </p>
                          {(task.assignee_name || task.due_date) && (
                            <div className="mt-1.5 flex flex-wrap gap-2 text-[12px] text-[#858585]">
                              {task.assignee_name && (
                                <span className="rounded bg-[#242424] px-2 py-0.5 text-[#A3A3A3]">
                                  {task.assignee_name}
                                </span>
                              )}
                              {task.due_date && (
                                <span className="rounded bg-[#242424] px-2 py-0.5">
                                  Due {task.due_date}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEdit(task)}
                            className="rounded p-1.5 text-[#858585] hover:bg-[#242424] hover:text-[#F5F5F5]"
                            aria-label="Edit task"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteTask.mutate(task.id)}
                            className="rounded p-1.5 text-[#858585] hover:bg-red-500/10 hover:text-red-400"
                            aria-label="Delete task"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleCreateTask}
              className="space-y-2.5 border-t border-[#1F1F1F] pt-4"
            >
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Add new action item..."
                className="h-10 w-full rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 text-[14px] text-[#F5F5F5] placeholder-[#858585] focus:border-[#713BEB] focus:outline-none"
              />
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newTaskAssignee}
                  onChange={(e) => setNewTaskAssignee(e.target.value)}
                  placeholder="Assignee (optional)"
                  list="meeting-participants-list"
                  className="h-9 min-w-[140px] flex-1 rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 text-[13px] text-[#F5F5F5] placeholder-[#858585] focus:outline-none"
                />
                <input
                  type="date"
                  value={newTaskDue}
                  onChange={(e) => setNewTaskDue(e.target.value)}
                  className="h-9 rounded-lg border border-[#2A2A2A] bg-[#242424] px-2.5 text-[13px] text-[#F5F5F5] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!newTaskTitle.trim() || createTask.isPending}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#713BEB] px-3.5 text-[13px] font-medium text-white hover:bg-[#814FF4] disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
              <datalist id="meeting-participants-list">
                {participants.map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
              </datalist>
            </form>
          </div>
        )}

        {activeTab === "chapters" && (
          <div className="space-y-3">
            <h2 className="text-[18px] font-semibold text-[#F5F5F5]">
              Chapters & Outline
            </h2>
            {chapters.length === 0 ? (
              <p className="text-[15px] text-[#858585]">
                No chapters available.
              </p>
            ) : (
              <div className="space-y-2">
                {chapters.map((chapter) => (
                  <button
                    key={chapter.id}
                    type="button"
                    onClick={() => onSeekToTime(chapter.start_time)}
                    className="flex w-full items-start gap-3 rounded-xl bg-[#181818] p-3.5 text-left transition hover:bg-[#211B3D]/50"
                  >
                    <span className="mt-0.5 rounded bg-[#242424] px-2 py-0.5 font-mono text-[12px] text-[#C4B5FD]">
                      {formatTimestamp(chapter.start_time)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-medium text-[#F5F5F5]">
                        {chapter.title}
                      </p>
                      <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-[#A3A3A3]">
                        {chapter.description}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "ask" && (
          <div className="h-[calc(100vh-300px)] min-h-[360px]">
            <AskFredChat
              context={{ type: "meeting", meeting_id: meetingId }}
              contextLabel={meetingTitle}
              placeholder="Ask about this meeting..."
              onSeekInCurrentMeeting={(segId, ts) => {
                if (ts !== null) onSeekToTime(ts, segId);
              }}
              starterPrompts={[
                "What was the main decision?",
                "What are the next steps?",
                "What questions remained unresolved?",
              ]}
            />
          </div>
        )}

        {activeTab === "analytics" && (
          <div className="space-y-5">
            <div>
              <h2 className="text-[18px] font-semibold text-[#F5F5F5]">
                Speaker Analytics
              </h2>
              <p className="mt-0.5 text-xs text-[#858585]">
                Estimated from transcript segment intervals and word counts.
              </p>
            </div>

            {analytics ? (
              <>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-lg bg-[#181818] p-3">
                    <p className="text-[11px] text-[#858585]">Total Words</p>
                    <p className="mt-1 text-base font-semibold text-[#F5F5F5]">
                      {analytics.total_words}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#181818] p-3">
                    <p className="text-[11px] text-[#858585]">Speakers</p>
                    <p className="mt-1 text-base font-semibold text-[#F5F5F5]">
                      {analytics.speaker_count}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#181818] p-3">
                    <p className="text-[11px] text-[#858585]">Turns</p>
                    <p className="mt-1 text-base font-semibold text-[#F5F5F5]">
                      {analytics.segment_count}
                    </p>
                  </div>
                </div>

                <div className="space-y-3.5">
                  {analytics.speakers.map((sp) => {
                    const color = getSpeakerColor(sp.speaker_name);
                    return (
                      <div
                        key={sp.speaker_name}
                        className="rounded-xl bg-[#181818] p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-semibold ${color.bg} ${color.text}`}
                            >
                              {getInitials(sp.speaker_name)}
                            </span>
                            <span className="text-sm font-medium text-[#F5F5F5]">
                              {sp.speaker_name}
                            </span>
                          </div>
                          <span className="text-sm font-semibold text-[#C4B5FD]">
                            {sp.speaking_percentage}%
                          </span>
                        </div>

                        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#242424]">
                          <div
                            style={{ width: `${sp.speaking_percentage}%` }}
                            className="h-full rounded-full bg-[#713BEB]"
                          />
                        </div>

                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#858585]">
                          <span>
                            Est. time: {formatDurationCompact(sp.speaking_seconds)}
                          </span>
                          <span>{sp.word_count} words</span>
                          <span>{sp.turn_count} turns</span>
                          {sp.estimated_wpm && <span>{sp.estimated_wpm} wpm</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="text-sm text-[#858585]">Loading analytics...</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
