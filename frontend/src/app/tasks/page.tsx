"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Check,
  CheckCircle2,
  Circle,
  ExternalLink,
  ListTodo,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useMeetings } from "@/hooks/use-meetings";
import {
  useAllTasks,
  useDeleteTask,
  useUpdateTask,
} from "@/hooks/use-tasks";
import { taskService } from "@/services/task-service";
import { useQueryClient } from "@tanstack/react-query";
import { taskKeys } from "@/hooks/use-tasks";
import { toast } from "sonner";
import type { TaskWithMeeting } from "@/types/api";

export default function TaskManagerPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "completed"
  >("all");
  const { data: tasks = [], isLoading, isError, refetch } = useAllTasks(statusFilter);
  const { data: meetingsData } = useMeetings({ scope: "all", page_size: 50 });
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();

  const [newTitle, setNewTitle] = useState("");
  const [selectedMeetingId, setSelectedMeetingId] = useState<string>("");
  const [newAssignee, setNewAssignee] = useState("");
  const [newDue, setNewDue] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAssignee, setEditAssignee] = useState("");
  const [editDue, setEditDue] = useState("");

  const meetings = meetingsData?.items ?? [];
  const effectiveMeetingId =
    selectedMeetingId || (meetings[0] ? String(meetings[0].id) : "");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !effectiveMeetingId || isCreating) return;
    setIsCreating(true);
    try {
      await taskService.createForMeeting(Number(effectiveMeetingId), {
        title: newTitle.trim(),
        assignee_name: newAssignee.trim() || null,
        due_date: newDue || null,
      });
      await queryClient.invalidateQueries({ queryKey: taskKeys.all });
      setNewTitle("");
      setNewAssignee("");
      setNewDue("");
      toast.success("Action item added");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create task");
    } finally {
      setIsCreating(false);
    }
  };

  const startEdit = (task: TaskWithMeeting) => {
    setEditingId(task.id);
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
    setEditingId(null);
  };

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#F5F5F5]">
              Task Manager
            </h2>
            <p className="mt-1 text-xs text-[#858585]">
              Action items across all accessible TechNova meetings. Updates
              sync automatically with each Meeting Recap.
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-[#2A2A2A] bg-[#161616] p-0.5 text-xs">
            {(["all", "pending", "completed"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-md px-3 py-1.5 capitalize font-medium transition ${
                  statusFilter === tab
                    ? "bg-[#211B3D] text-[#C4B5FD]"
                    : "text-[#A3A3A3] hover:text-[#F5F5F5]"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* Create Task Form */}
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-[#262626] bg-[#171717] p-4"
        >
          <p className="mb-3 text-xs font-medium text-[#A3A3A3]">
            Create Action Item
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Action item description..."
              className="rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 py-2 text-xs text-[#F5F5F5] placeholder-[#858585] focus:border-[#713BEB] focus:outline-none sm:col-span-4"
            />
            <select
              value={effectiveMeetingId}
              onChange={(e) => setSelectedMeetingId(e.target.value)}
              className="rounded-lg border border-[#2A2A2A] bg-[#242424] px-2.5 py-2 text-xs text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none sm:col-span-3"
            >
              {meetings.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newAssignee}
              onChange={(e) => setNewAssignee(e.target.value)}
              placeholder="Assignee"
              className="rounded-lg border border-[#2A2A2A] bg-[#242424] px-2.5 py-2 text-xs text-[#F5F5F5] placeholder-[#858585] focus:outline-none sm:col-span-2"
            />
            <input
              type="date"
              value={newDue}
              onChange={(e) => setNewDue(e.target.value)}
              className="rounded-lg border border-[#2A2A2A] bg-[#242424] px-2.5 py-2 text-xs text-[#F5F5F5] focus:outline-none sm:col-span-2"
            />
            <button
              type="submit"
              disabled={!newTitle.trim() || !effectiveMeetingId || isCreating}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#713BEB] px-3 py-2 text-xs font-medium text-white hover:bg-[#814FF4] disabled:opacity-50 sm:col-span-1"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        </form>

        {/* Task List */}
        {isLoading ? (
          <div className="space-y-2.5">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-14 animate-pulse rounded-xl border border-[#222222] bg-[#181818]"
              />
            ))}
          </div>
        ) : isError ? (
          <div className="rounded-xl border border-red-500/20 bg-[#1B1B1B] p-6 text-center">
            <p className="text-xs text-red-300">Failed to load tasks.</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-3 rounded-lg bg-[#242424] px-3 py-1.5 text-xs text-[#F5F5F5]"
            >
              Retry
            </button>
          </div>
        ) : tasks.length === 0 ? (
          <div className="flex flex-col items-center rounded-xl border border-[#222222] bg-[#161616] py-12 text-center">
            <ListTodo className="mb-3 h-8 w-8 text-[#858585]" />
            <p className="text-sm font-medium text-[#F5F5F5]">
              No {statusFilter === "all" ? "" : statusFilter} action items
            </p>
            <p className="mt-1 text-xs text-[#858585]">
              Create an action item above or inside any meeting recap.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {tasks.map((task) => (
              <div
                key={task.id}
                className="rounded-xl border border-[#222222] bg-[#161616] px-4 py-3 transition hover:border-[#333333]"
              >
                {editingId === task.id ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="min-w-[200px] flex-1 rounded border border-[#2A2A2A] bg-[#242424] px-2.5 py-1.5 text-xs text-[#F5F5F5]"
                    />
                    <input
                      type="text"
                      value={editAssignee}
                      onChange={(e) => setEditAssignee(e.target.value)}
                      placeholder="Assignee"
                      className="w-36 rounded border border-[#2A2A2A] bg-[#242424] px-2.5 py-1.5 text-xs text-[#F5F5F5]"
                    />
                    <input
                      type="date"
                      value={editDue}
                      onChange={(e) => setEditDue(e.target.value)}
                      className="rounded border border-[#2A2A2A] bg-[#242424] px-2.5 py-1.5 text-xs text-[#F5F5F5]"
                    />
                    <button
                      type="button"
                      onClick={() => saveEdit(task.id)}
                      className="rounded bg-[#713BEB] p-1.5 text-white"
                      aria-label="Save task"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded bg-[#242424] p-1.5 text-[#A3A3A3]"
                      aria-label="Cancel"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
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
                        task.is_completed ? "Reopen task" : "Complete task"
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
                        className={`text-sm ${
                          task.is_completed
                            ? "text-[#858585] line-through"
                            : "text-[#F5F5F5]"
                        }`}
                      >
                        {task.title}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#858585]">
                        <Link
                          href={`/meetings/${task.meeting_id}`}
                          className="inline-flex items-center gap-1 rounded bg-[#211B3D] px-2 py-0.5 font-medium text-[#C4B5FD] hover:underline"
                        >
                          {task.meeting_title}
                          <ExternalLink className="h-2.5 w-2.5" />
                        </Link>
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
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
