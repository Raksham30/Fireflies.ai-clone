import { apiFetch } from "./api-client";
import type {
  TaskCreatePayload,
  TaskItem,
  TaskUpdatePayload,
  TaskWithMeeting,
} from "@/types/api";

export const taskService = {
  listAll(status: "all" | "pending" | "completed" = "all"): Promise<TaskWithMeeting[]> {
    return apiFetch<TaskWithMeeting[]>(`/tasks?status=${status}`);
  },

  listForMeeting(meetingId: number): Promise<TaskItem[]> {
    return apiFetch<TaskItem[]>(`/meetings/${meetingId}/tasks`);
  },

  createForMeeting(meetingId: number, payload: TaskCreatePayload): Promise<TaskItem> {
    return apiFetch<TaskItem>(`/meetings/${meetingId}/tasks`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  update(taskId: number, payload: TaskUpdatePayload): Promise<TaskItem> {
    return apiFetch<TaskItem>(`/tasks/${taskId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  remove(taskId: number): Promise<void> {
    return apiFetch<void>(`/tasks/${taskId}`, {
      method: "DELETE",
    });
  },
};
