export interface UserMe {
  id: number;
  name: string;
  email: string;
  avatar_url: string | null;
  role: string;
  workspace_id: number;
  workspace_name: string;
}

export interface Participant {
  id: number;
  name: string;
  email: string | null;
  avatar_url: string | null;
}

export type MeetingScope = "all" | "my" | "hosted" | "shared";
export type MeetingSort = "newest" | "oldest";

export interface Meeting {
  id: number;
  title: string;
  host_id: number;
  workspace_id: number;
  meeting_date: string;
  duration_seconds: number;
  source: string;
  visibility: "private" | "workspace";
  ai_status?: string;
  ai_provider?: string | null;
  ai_model?: string | null;
  ai_processed_at?: string | null;
  participants: Participant[];
}

export interface MeetingListResponse {
  items: Meeting[];
  total: number;
  page: number;
  page_size: number;
}

export interface MeetingCreatePayload {
  title: string;
  meeting_date: string;
  participants: string[];
  raw_transcript: string;
  source: string;
  visibility?: "private" | "workspace";
}

export interface MeetingUpdatePayload {
  title?: string;
  meeting_date?: string;
  participants?: string[];
}

export interface TranscriptSegment {
  id: number;
  meeting_id: number;
  speaker_name: string;
  start_time: number;
  end_time: number;
  text: string;
}

export interface EvidenceItem {
  text: string;
  source_segment_id: number | null;
  timestamp: number | null;
}

export interface MeetingSummary {
  id: number;
  meeting_id: number;
  overview: string;
  summary: string;
  key_points: string[];
  decisions: string[];
  is_ai_generated: boolean;
  generation_source?: string;
  key_points_evidence?: EvidenceItem[];
  decisions_evidence?: EvidenceItem[];
  topics?: string[];
  open_questions?: EvidenceItem[];
}

export interface AIStatusResponse {
  meeting_id: number;
  status: string;
  provider: string | null;
  model: string | null;
  processed_at: string | null;
  can_regenerate: boolean;
  error_message: string | null;
}

export interface MeetingChapter {
  id: number;
  meeting_id: number;
  title: string;
  description: string;
  start_time: number;
  end_time: number;
}

export interface TaskItem {
  id: number;
  meeting_id: number;
  title: string;
  assignee_name: string | null;
  due_date: string | null;
  is_completed: boolean;
  created_at: string;
}

export interface TaskWithMeeting extends TaskItem {
  meeting_title: string;
}

export interface TaskCreatePayload {
  title: string;
  assignee_name?: string | null;
  due_date?: string | null;
}

export interface TaskUpdatePayload {
  title?: string;
  assignee_name?: string | null;
  due_date?: string | null;
  is_completed?: boolean;
}

export interface MeetingFilters {
  search?: string;
  participant?: string;
  start_date?: string;
  end_date?: string;
  sort?: MeetingSort;
  scope?: MeetingScope;
  source?: string;
  page?: number;
  page_size?: number;
}
