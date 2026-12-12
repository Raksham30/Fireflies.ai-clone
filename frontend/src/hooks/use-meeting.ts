import { useQuery } from "@tanstack/react-query";
import { meetingService } from "@/services/meeting-service";
import { meetingKeys } from "./use-meetings";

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
  });
}

export function useMeetingChapters(meetingId: number) {
  return useQuery({
    queryKey: meetingKeys.chapters(meetingId),
    queryFn: () => meetingService.getChapters(meetingId),
    enabled: Number.isFinite(meetingId) && meetingId > 0,
  });
}
