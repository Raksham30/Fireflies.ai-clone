import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { meetingService } from "@/services/meeting-service";
import { meetingKeys } from "./use-meetings";
import { taskKeys } from "./use-tasks";

export function useMeeting(meetingId: number) {
  return useQuery({
    queryKey: meetingKeys.detail(meetingId),
    queryFn: () => meetingService.getById(meetingId),
    enabled: Number.isFinite(meetingId) && meetingId > 0,
  });
}

export function useMeetingTranscript(meetingId: number) {
  return useQuery({
    queryKey: meetingKeys.transcript(meetingId),
    queryFn: () => meetingService.getTranscript(meetingId),
    enabled: Number.isFinite(meetingId) && meetingId > 0,
  });
}

export function useMeetingSummary(meetingId: number) {
  return useQuery({
    queryKey: meetingKeys.summary(meetingId),
    queryFn: () => meetingService.getSummary(meetingId),
    enabled: Number.isFinite(meetingId) && meetingId > 0,
    retry: false,
  });
}

export function useMeetingChapters(meetingId: number) {
  return useQuery({
    queryKey: meetingKeys.chapters(meetingId),
    queryFn: () => meetingService.getChapters(meetingId),
    enabled: Number.isFinite(meetingId) && meetingId > 0,
  });
}

export function useMeetingAIStatus(meetingId: number) {
  const queryClient = useQueryClient();
  const prevStatusRef = useRef<string | undefined>(undefined);

  const query = useQuery({
    queryKey: ["meetings", "ai-status", meetingId] as const,
    queryFn: () => meetingService.getAIStatus(meetingId),
    enabled: Number.isFinite(meetingId) && meetingId > 0,
    refetchInterval: (q) => {
      const status = q.state.data?.status;
      return status === "pending" || status === "processing" ? 2500 : false;
    },
  });

  useEffect(() => {
    const current = query.data?.status;
    const prev = prevStatusRef.current;
    if (
      (prev === "pending" || prev === "processing") &&
      (current === "completed" || current === "fallback")
    ) {
      queryClient.invalidateQueries({ queryKey: meetingKeys.summary(meetingId) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.chapters(meetingId) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(meetingId) });
      queryClient.invalidateQueries({ queryKey: taskKeys.all });
      if (query.data?.error_message) {
        toast.info(query.data.error_message);
      } else if (current === "completed") {
        toast.success("Meeting notes are ready");
      }
    }
    prevStatusRef.current = current;
  }, [query.data?.status, query.data?.error_message, meetingId, queryClient]);

  return query;
}

export function useRegenerateAI(meetingId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (extractActionItems: boolean) =>
      meetingService.regenerateAI(meetingId, extractActionItems),
    onSuccess: (data) => {
      queryClient.setQueryData(["meetings", "ai-status", meetingId], data);
      toast.info("Regenerating meeting notes...");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Could not start regeneration");
    },
  });
}

export function useUpdateSegment(meetingId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      segmentId,
      speaker_name,
      text,
      apply_to_all_matching_speaker,
    }: {
      segmentId: number;
      speaker_name: string;
      text: string;
      apply_to_all_matching_speaker?: boolean;
    }) =>
      meetingService.updateSegment(meetingId, segmentId, {
        speaker_name,
        text,
        apply_to_all_matching_speaker,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.transcript(meetingId) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.summary(meetingId) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(meetingId) });
      queryClient.invalidateQueries({ queryKey: ["meeting-analytics", meetingId] });
      queryClient.invalidateQueries({ queryKey: ["global-search"] });
      queryClient.invalidateQueries({ queryKey: ["chats"] });
      toast.success("Transcript segment updated");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to update transcript segment");
    },
  });
}

export function useUpdateSummary(meetingId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Parameters<typeof meetingService.updateSummary>[1]) =>
      meetingService.updateSummary(meetingId, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(meetingKeys.summary(meetingId), updated);
      queryClient.invalidateQueries({ queryKey: meetingKeys.summary(meetingId) });
      queryClient.invalidateQueries({ queryKey: ["global-search"] });
      queryClient.invalidateQueries({ queryKey: ["chats"] });
      toast.success("Meeting notes saved");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to update meeting notes");
    },
  });
}
