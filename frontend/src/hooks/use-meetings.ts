import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { meetingService } from "@/services/meeting-service";
import type {
  MeetingCreatePayload,
  MeetingFilters,
  MeetingUpdatePayload,
} from "@/types/api";
import { taskKeys } from "./use-tasks";

export const meetingKeys = {
  all: ["meetings"] as const,
  list: (filters: MeetingFilters) => ["meetings", "list", filters] as const,
  detail: (id: number) => ["meetings", "detail", id] as const,
  transcript: (id: number) => ["meetings", "transcript", id] as const,
  summary: (id: number) => ["meetings", "summary", id] as const,
  chapters: (id: number) => ["meetings", "chapters", id] as const,
};

export function useMeetings(filters: MeetingFilters) {
  return useQuery({
    queryKey: meetingKeys.list(filters),
    queryFn: () => meetingService.list(filters),
    placeholderData: keepPreviousData,
  });
}

export function useCreateMeeting() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: MeetingCreatePayload) => meetingService.create(payload),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
      queryClient.invalidateQueries({ queryKey: taskKeys.all });
      toast.success(`Created "${created.title}"`);
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to create meeting");
    },
  });
}

export function useUpdateMeeting(meetingId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: MeetingUpdatePayload) =>
      meetingService.update(meetingId, payload),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(meetingId) });
      toast.success(`Updated "${updated.title}"`);
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to update meeting");
    },
  });
}

export function useDeleteMeeting() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (meetingId: number) => meetingService.remove(meetingId),
    onSuccess: (_data, meetingId) => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
      queryClient.removeQueries({ queryKey: meetingKeys.detail(meetingId) });
      queryClient.invalidateQueries({ queryKey: taskKeys.all });
      toast.success("Meeting deleted");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to delete meeting");
    },
  });
}
