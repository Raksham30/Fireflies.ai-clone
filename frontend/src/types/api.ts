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
  is_favorite?: boolean;
  tags?: string[];
  channel_ids?: number[];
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
  format?: "txt" | "vtt" | "json";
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
  is_edited?: boolean;
  edited_at?: string | null;
  edited_by?: number | null;
}

export interface SegmentUpdatePayload {
  speaker_name: string;
  text: string;
  apply_to_all_matching_speaker?: boolean;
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
  is_manually_edited?: boolean;
  edited_at?: string | null;
  edited_by?: number | null;
  ai_notes_outdated?: boolean;
}

export interface SummaryEvidenceUpdateItem {
  text: string;
  source_segment_id?: number | null;
}

export interface SummaryUpdatePayload {
  overview?: string;
  summary?: string;
  key_points?: Array<string | SummaryEvidenceUpdateItem>;
  decisions?: Array<string | SummaryEvidenceUpdateItem>;
  topics?: string[];
  open_questions?: Array<string | SummaryEvidenceUpdateItem>;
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
  favorites_only?: boolean;
  tag?: string;
  channel_id?: number;
  sort?: MeetingSort;
  scope?: MeetingScope;
  source?: string;
  page?: number;
  page_size?: number;
}

export type ChatContextType =
  | "global"
  | "my"
  | "hosted"
  | "shared"
  | "uploads"
  | "meeting"
  | "channel";

export interface ChatContext {
  type: ChatContextType;
  meeting_id?: number | null;
  channel_id?: number | null;
}

export interface ChatCitation {
  id?: number | null;
  meeting_id: number;
  meeting_title: string;
  segment_id: number | null;
  timestamp: number | null;
  speaker_name: string | null;
  source_type: string;
}

export interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  citations: ChatCitation[];
  suggested_questions: string[];
  created_at: string;
}

export interface ChatSession {
  id: number;
  title: string;
  context_type: string;
  meeting_id: number | null;
  channel_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface ChatSessionDetail extends ChatSession {
  messages: ChatMessage[];
}

export interface Channel {
  id: number;
  name: string;
  description: string;
  color: string;
  meeting_count: number;
  created_at: string;
  updated_at: string;
}

export interface SearchResultItem {
  meeting_id: number;
  meeting_title: string;
  meeting_date: string;
  source_type: string;
  source_id: number | null;
  segment_id: number | null;
  timestamp: number | null;
  speaker_name: string | null;
  snippet: string;
}

export interface SearchResponse {
  query: string;
  total: number;
  items: SearchResultItem[];
}

export interface TranscriptHighlight {
  id: number;
  meeting_id: number;
  segment_id: number;
  user_id: number;
  color: string;
  created_at: string;
}

export interface TranscriptComment {
  id: number;
  meeting_id: number;
  segment_id: number;
  user_id: number;
  author_name: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface SpeakerStat {
  speaker_name: string;
  speaking_seconds: number;
  speaking_percentage: number;
  word_count: number;
  turn_count: number;
  longest_turn_seconds: number;
  estimated_wpm: number | null;
}

export interface MeetingAnalytics {
  meeting_id: number;
  duration_seconds: number;
  total_words: number;
  speaker_count: number;
  segment_count: number;
  is_estimated: boolean;
  speakers: SpeakerStat[];
}

export interface WorkspaceAnalytics {
  range: string;
  total_meetings: number;
  total_duration_seconds: number;
  average_duration_seconds: number;
  meetings_this_week: number;
  completed_tasks: number;
  pending_tasks: number;
  task_completion_rate: number;
  meetings_by_day: { date: string; count: number }[];
  top_participants: { name: string; meeting_count: number }[];
}
