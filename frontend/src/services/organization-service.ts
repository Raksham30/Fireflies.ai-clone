import { apiFetch } from "./api-client";
import type {
  Channel,
  SearchResponse,
  TranscriptComment,
  TranscriptHighlight,
} from "@/types/api";

export const organizationService = {
  searchGlobal(q: string, type?: string): Promise<SearchResponse> {
    const params = new URLSearchParams({ q });
    if (type) params.set("type", type);
    return apiFetch<SearchResponse>(`/search?${params.toString()}`);
  },

  listChannels(search?: string): Promise<Channel[]> {
    const qs = search ? `?search=${encodeURIComponent(search)}` : "";
    return apiFetch<Channel[]>(`/channels${qs}`);
  },

  createChannel(payload: {
    name: string;
    description?: string;
    color?: string;
  }): Promise<Channel> {
    return apiFetch<Channel>("/channels", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateChannel(
    channelId: number,
    payload: { name?: string; description?: string; color?: string }
  ): Promise<Channel> {
    return apiFetch<Channel>(`/channels/${channelId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  deleteChannel(channelId: number): Promise<void> {
    return apiFetch<void>(`/channels/${channelId}`, { method: "DELETE" });
  },

  addMeetingToChannel(channelId: number, meetingId: number): Promise<void> {
    return apiFetch<void>(`/channels/${channelId}/meetings`, {
      method: "POST",
      body: JSON.stringify({ meeting_id: meetingId }),
    });
  },

  removeMeetingFromChannel(
    channelId: number,
    meetingId: number
  ): Promise<void> {
    return apiFetch<void>(`/channels/${channelId}/meetings/${meetingId}`, {
      method: "DELETE",
    });
  },

  toggleFavorite(meetingId: number, currentlyFav: boolean): Promise<{ is_favorite: boolean }> {
    return apiFetch<{ is_favorite: boolean }>(`/meetings/${meetingId}/favorite`, {
      method: currentlyFav ? "DELETE" : "POST",
    });
  },

  listTags(): Promise<string[]> {
    return apiFetch<string[]>("/tags");
  },

  addTag(meetingId: number, name: string): Promise<string[]> {
    return apiFetch<string[]>(`/meetings/${meetingId}/tags`, {
      method: "POST",
      body: JSON.stringify({ name }),
    });
  },

  removeTag(meetingId: number, tagName: string): Promise<string[]> {
    return apiFetch<string[]>(
      `/meetings/${meetingId}/tags/${encodeURIComponent(tagName)}`,
      { method: "DELETE" }
    );
  },

  listHighlights(meetingId: number): Promise<TranscriptHighlight[]> {
    return apiFetch<TranscriptHighlight[]>(`/meetings/${meetingId}/highlights`);
  },

  upsertHighlight(
    meetingId: number,
    segmentId: number,
    color: string
  ): Promise<TranscriptHighlight> {
    return apiFetch<TranscriptHighlight>(`/meetings/${meetingId}/highlights`, {
      method: "POST",
      body: JSON.stringify({ segment_id: segmentId, color }),
    });
  },

  deleteHighlight(meetingId: number, segmentId: number): Promise<void> {
    return apiFetch<void>(`/meetings/${meetingId}/highlights/${segmentId}`, {
      method: "DELETE",
    });
  },

  listComments(meetingId: number): Promise<TranscriptComment[]> {
    return apiFetch<TranscriptComment[]>(`/meetings/${meetingId}/comments`);
  },

  createComment(
    meetingId: number,
    segmentId: number,
    content: string
  ): Promise<TranscriptComment> {
    return apiFetch<TranscriptComment>(`/meetings/${meetingId}/comments`, {
      method: "POST",
      body: JSON.stringify({ segment_id: segmentId, content }),
    });
  },

  updateComment(
    meetingId: number,
    commentId: number,
    content: string
  ): Promise<TranscriptComment> {
    return apiFetch<TranscriptComment>(
      `/meetings/${meetingId}/comments/${commentId}`,
      {
        method: "PATCH",
        body: JSON.stringify({ content }),
      }
    );
  },

  deleteComment(meetingId: number, commentId: number): Promise<void> {
    return apiFetch<void>(`/meetings/${meetingId}/comments/${commentId}`, {
      method: "DELETE",
    });
  },
};
