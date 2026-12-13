import { apiFetch } from "./api-client";
import type { MeetingAnalytics, WorkspaceAnalytics } from "@/types/api";

export const analyticsService = {
  getMeetingAnalytics(meetingId: number): Promise<MeetingAnalytics> {
    return apiFetch<MeetingAnalytics>(`/meetings/${meetingId}/analytics`);
  },

  getWorkspaceAnalytics(
    range: "7d" | "30d" | "all" = "all"
  ): Promise<WorkspaceAnalytics> {
    return apiFetch<WorkspaceAnalytics>(`/analytics/workspace?range=${range}`);
  },
};
