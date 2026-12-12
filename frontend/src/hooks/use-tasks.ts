import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { taskService } from "@/services/task-service";
import type { TaskCreatePayload, TaskUpdatePayload } from "@/types/api";

export const taskKeys = {
  all: ["tasks"] as const,
  list: (status: "all" | "pending" | "completed") =>
    ["tasks", "list", status] as const,
  byMeeting: (meetingId: number) => ["tasks", "meeting", meetingId] as const,
};

export function useAllTasks(status: "all" | "pending" | "completed" = "all") {
  return useQuery({
    queryKey: taskKeys.list(status),
    queryFn: () => taskService.listAll(status),
  });
}

export function useMeetingTasks(meetingId: number) {
  return useQuery({
    queryKey: taskKeys.byMeeting(meetingId),
    queryFn: () => taskService.listForMeeting(meetingId),
    enabled: Number.isFinite(meetingId) && meetingId > 0,
  });
}

export function useCreateTask(meetingId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: TaskCreatePayload) =>
      taskService.createForMeeting(meetingId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.all });
      toast.success("Action item added");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to add action item");
    },
  });
}

export function useUpdateTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      taskId,
      payload,
    }: {
      taskId: number;
      payload: TaskUpdatePayload;
    }) => taskService.update(taskId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.all });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to update action item");
    },
  });
}

export function useDeleteTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (taskId: number) => taskService.remove(taskId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.all });
      toast.success("Action item deleted");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to delete action item");
    },
  });
}
