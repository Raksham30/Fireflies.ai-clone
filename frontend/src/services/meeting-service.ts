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
  if (filters.favorites_only) params.set("favorites_only", "true");
  if (filters.tag) params.set("tag", filters.tag);
  if (filters.channel_id) params.set("channel_id", String(filters.channel_id));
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

  updateSegment(
    meetingId: number,
    segmentId: number,
    payload: {
      speaker_name: string;
      text: string;
      apply_to_all_matching_speaker?: boolean;
    }
  ): Promise<TranscriptSegment> {
    return apiFetch<TranscriptSegment>(
      `/meetings/${meetingId}/transcript/${segmentId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    );
  },

  getSummary(meetingId: number): Promise<MeetingSummary> {
    return apiFetch<MeetingSummary>(`/meetings/${meetingId}/summary`);
  },

  updateSummary(
    meetingId: number,
    payload: {
      overview?: string;
      summary?: string;
      key_points?: Array<string | { text: string; source_segment_id?: number | null }>;
      decisions?: Array<string | { text: string; source_segment_id?: number | null }>;
      topics?: string[];
      open_questions?: Array<string | { text: string; source_segment_id?: number | null }>;
    }
  ): Promise<MeetingSummary> {
    return apiFetch<MeetingSummary>(`/meetings/${meetingId}/summary`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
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

  getExportUrl(meetingId: number, format: "txt" | "markdown" | "pdf"): string {
    const base =
      process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api";
    return `${base}/meetings/${meetingId}/export/${format}`;
  },
};
