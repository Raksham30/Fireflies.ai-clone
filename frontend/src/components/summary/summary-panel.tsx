"use client";

import { useState } from "react";
import {
  Check,
  CheckCircle2,
  Circle,
  ListChecks,
  ListOrdered,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  useCreateTask,
  useDeleteTask,
  useUpdateTask,
} from "@/hooks/use-tasks";
import { formatTimestamp } from "@/lib/utils";
import type {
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
  onSeekToTime: (seconds: number) => void;
}

type LeftTab = "summary" | "tasks" | "chapters";

export function SummaryPanel({
  meetingId,
  summary,
  chapters,
  tasks,
  participants,
  onSeekToTime,
}: SummaryPanelProps) {
  const createTask = useCreateTask(meetingId);
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();

  const [activeTab, setActiveTab] = useState<LeftTab>("summary");
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskAssignee, setNewTaskAssignee] = useState("");
  const [newTaskDue, setNewTaskDue] = useState("");

  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAssignee, setEditAssignee] = useState("");
  const [editDue, setEditDue] = useState("");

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

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#131313]">
      {/* Section Tabs */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#1F1F1F] px-5 py-2.5">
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
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto px-5 py-5">
        {activeTab === "summary" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[18px] font-semibold text-[#F5F5F5]">
                Meeting Notes & Summary
              </h2>
              {summary && (
                <span className="rounded-full bg-[#1E1E1E] px-2.5 py-0.5 text-[12px] font-medium text-[#A3A3A3]">
                  {summary.is_ai_generated
                    ? "Curated summary"
                    : "Auto-extracted notes"}
                </span>
              )}
            </div>

            {summary ? (
              <div className="space-y-6 text-[15px] leading-relaxed">
                <div>
                  <h3 className="mb-1.5 text-[13px] font-semibold uppercase tracking-wider text-[#858585]">
                    Overview
                  </h3>
                  <p className="text-[#F5F5F5]">{summary.overview}</p>
                </div>

                <div className="border-t border-[#1F1F1F] pt-5">
                  <h3 className="mb-1.5 text-[13px] font-semibold uppercase tracking-wider text-[#858585]">
                    Detailed Summary
                  </h3>
                  <p className="text-[#B5B5B5]">{summary.summary}</p>
                </div>

                {summary.key_points.length > 0 && (
                  <div className="border-t border-[#1F1F1F] pt-5">
                    <h3 className="mb-2.5 text-[13px] font-semibold uppercase tracking-wider text-[#858585]">
                      Key Discussion Points
                    </h3>
                    <ul className="space-y-2 text-[#D4D4D4]">
                      {summary.key_points.map((point, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#713BEB]" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {summary.decisions.length > 0 && (
                  <div className="border-t border-[#1F1F1F] pt-5">
                    <h3 className="mb-2.5 text-[13px] font-semibold uppercase tracking-wider text-[#858585]">
                      Key Decisions
                    </h3>
                    <ul className="space-y-2 text-[#D4D4D4]">
                      {summary.decisions.map((decision, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                          <span>{decision}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[15px] text-[#858585]">No summary available.</p>
            )}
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
