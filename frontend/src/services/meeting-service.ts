import { apiFetch } from "./api-client";
import type {
  AIStatusResponse,
  Meeting,
  MeetingChapter,
  MeetingCreatePayload,
  MeetingFilters,
  MeetingListResponse,
  MeetingSummary,
  MeetingUpdatePayload,
  TranscriptSegment,
} from "@/types/api";

function buildQuery(filters: MeetingFilters): string {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.participant) params.set("participant", filters.participant);
  if (filters.start_date) params.set("start_date", filters.start_date);
  if (filters.end_date) params.set("end_date", filters.end_date);
  if (filters.sort) params.set("sort", filters.sort);
  if (filters.scope) params.set("scope", filters.scope);
  if (filters.source) params.set("source", filters.source);
  if (filters.page) params.set("page", String(filters.page));
  if (filters.page_size) params.set("page_size", String(filters.page_size));
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export const meetingService = {
  list(filters: MeetingFilters = {}): Promise<MeetingListResponse> {
    return apiFetch<MeetingListResponse>(`/meetings${buildQuery(filters)}`);
  },

  getById(meetingId: number): Promise<Meeting> {
    return apiFetch<Meeting>(`/meetings/${meetingId}`);
  },

  create(payload: MeetingCreatePayload): Promise<Meeting> {
    return apiFetch<Meeting>("/meetings", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  update(meetingId: number, payload: MeetingUpdatePayload): Promise<Meeting> {
    return apiFetch<Meeting>(`/meetings/${meetingId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  remove(meetingId: number): Promise<void> {
    return apiFetch<void>(`/meetings/${meetingId}`, {
      method: "DELETE",
    });
  },

  getTranscript(meetingId: number): Promise<TranscriptSegment[]> {
    return apiFetch<TranscriptSegment[]>(`/meetings/${meetingId}/transcript`);
  },

  getSummary(meetingId: number): Promise<MeetingSummary> {
    return apiFetch<MeetingSummary>(`/meetings/${meetingId}/summary`);
  },

  getChapters(meetingId: number): Promise<MeetingChapter[]> {
    return apiFetch<MeetingChapter[]>(`/meetings/${meetingId}/chapters`);
  },

  getAIStatus(meetingId: number): Promise<AIStatusResponse> {
    return apiFetch<AIStatusResponse>(`/meetings/${meetingId}/ai/status`);
  },

  regenerateAI(
    meetingId: number,
    extractActionItems: boolean
  ): Promise<AIStatusResponse> {
    return apiFetch<AIStatusResponse>(`/meetings/${meetingId}/ai/regenerate`, {
      method: "POST",
      body: JSON.stringify({ extract_action_items: extractActionItems }),
    });
  },
};
