"use client";

import { useState } from "react";
import {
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
import { toast } from "sonner";
import {
  useCreateTask,
  useDeleteTask,
  useUpdateTask,
} from "@/hooks/use-tasks";
import { formatLocalDate, formatLocalTime, formatTimestamp } from "@/lib/utils";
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
  summary: MeetingSummary | undefined;
  chapters: MeetingChapter[];
  tasks: TaskItem[];
  participants: Participant[];
  aiStatus?: AIStatusResponse;
  onOpenRegenerate?: () => void;
  onSeekToTime: (seconds: number) => void;
}

type LeftTab = "summary" | "tasks" | "chapters";

function TimestampPill({
  timestamp,
  onSeek,
}: {
  timestamp: number | null | undefined;
  onSeek: (s: number) => void;
}) {
  if (timestamp === null || timestamp === undefined) return null;
  return (
    <button
      type="button"
      onClick={() => onSeek(timestamp)}
      title={`Jump to ${formatTimestamp(timestamp)}`}
      className="ml-1.5 inline-flex shrink-0 items-center rounded bg-[#211B3D] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#C4B5FD] transition hover:bg-[#713BEB] hover:text-white"
    >
      {formatTimestamp(timestamp)}
    </button>
  );
}

export function SummaryPanel({
  meetingId,
  summary,
  chapters,
  tasks,
  participants,
  aiStatus,
  onOpenRegenerate,
  onSeekToTime,
}: SummaryPanelProps) {
  const createTask = useCreateTask(meetingId);
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();

  const [activeTab, setActiveTab] = useState<LeftTab>("summary");
  const [questionsOpen, setQuestionsOpen] = useState(true);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskAssignee, setNewTaskAssignee] = useState("");
  const [newTaskDue, setNewTaskDue] = useState("");

  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAssignee, setEditAssignee] = useState("");
  const [editDue, setEditDue] = useState("");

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
    `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[14px] font-medium transition ${
      activeTab === tab
        ? "bg-[#211B3D] text-[#C4B5FD]"
        : "text-[#A3A3A3] hover:bg-[#1E1E1E] hover:text-[#F5F5F5]"
    }`;

  // Normalize key points & decisions to EvidenceItem[]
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

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#131313]">
      {/* Section Tabs */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#1F1F1F] px-5 py-2.5">
        <div className="flex items-center gap-1">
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
            Action Items ({tasks.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("chapters")}
            className={tabClass("chapters")}
          >
            <ListOrdered className="h-3.5 w-3.5" />
            Chapters ({chapters.length})
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {summary && (
            <button
              type="button"
              onClick={handleCopySummary}
              title="Copy summary"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-2.5 text-[13px] font-medium text-[#D4D4D4] transition hover:bg-[#242424] hover:text-white"
            >
              {copiedSummary ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">Copy</span>
            </button>
          )}
          {aiStatus?.can_regenerate && onOpenRegenerate && (
            <button
              type="button"
              onClick={onOpenRegenerate}
              title="Regenerate meeting notes"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-2.5 text-[13px] font-medium text-[#C4B5FD] transition hover:border-[#713BEB]/60 hover:bg-[#211B3D]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Regenerate</span>
            </button>
          )}
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto px-5 py-5">
        {isProcessing && (
          <div className="mb-5 flex items-center gap-3 rounded-xl border border-[#2E264D] bg-[#211B3D]/50 px-4 py-3">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#A78BFA]" />
            <div>
              <p className="text-[14px] font-medium text-[#F5F5F5]">
                Generating meeting notes...
              </p>
              <p className="text-[12px] text-[#A3A3A3]">
                Identifying decisions, chapters, and action items. You can read
                the transcript while this completes.
              </p>
            </div>
          </div>
        )}

        {activeTab === "summary" && (
          <div className="space-y-6">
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
                  {aiStatus?.processed_at && (
                    <span className="text-[12px] text-[#858585]">
                      Updated {formatLocalDate(aiStatus.processed_at)} ·{" "}
                      {formatLocalTime(aiStatus.processed_at)}
                    </span>
                  )}
                </div>
              )}
            </div>

            {summary ? (
              <div className="space-y-6 text-[15px] leading-relaxed">
                {/* 1. AI Overview */}
                <div>
                  <h3 className="mb-1.5 text-[13px] font-semibold uppercase tracking-wider text-[#858585]">
                    AI Overview
                  </h3>
                  <p className="text-[#F5F5F5]">{summary.overview}</p>
                </div>

                {/* 2. Detailed Summary */}
                <div className="border-t border-[#1F1F1F] pt-5">
                  <h3 className="mb-1.5 text-[13px] font-semibold uppercase tracking-wider text-[#858585]">
                    Detailed Summary
                  </h3>
                  <p className="whitespace-pre-line text-[#B5B5B5]">
                    {summary.summary}
                  </p>
                </div>

                {/* 3. Key Discussion Points */}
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
                              onSeek={onSeekToTime}
                            />
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* 4. Key Decisions */}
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
                              onSeek={onSeekToTime}
                            />
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* 7. Topics */}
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

                {/* 8. Open Questions (Collapsible) */}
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
      </div>
    </div>
  );
}
