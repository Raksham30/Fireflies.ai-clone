"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Bot,
  ChevronLeft,
  ChevronRight,
  Filter,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { AskFredPanel } from "@/components/assistant/ask-fred-panel";
import { MeetingRow } from "@/components/meetings/meeting-row";
import { EditMeetingModal } from "@/components/modals/edit-meeting-modal";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useDeleteMeeting, useMeetings } from "@/hooks/use-meetings";
import { organizationService } from "@/services/organization-service";
import { useUIModals } from "@/providers/app-providers";
import type { ChatContext, Meeting, MeetingScope, MeetingSort } from "@/types/api";

function MeetingsLibraryContent() {
  const searchParams = useSearchParams();
  const urlScope = (searchParams.get("scope") as MeetingScope | null) || "my";
  const urlSource = searchParams.get("source") || "";
  const urlFavorites = searchParams.get("favorites") === "true";
  const urlChannelId = searchParams.get("channelId")
    ? Number(searchParams.get("channelId"))
    : undefined;

  return (
    <MeetingsLibraryInner
      key={`${urlScope}-${urlSource}-${urlFavorites}-${urlChannelId ?? ""}`}
      urlScope={urlScope}
      urlSource={urlSource}
      urlFavorites={urlFavorites}
      urlChannelId={urlChannelId}
    />
  );
}

function MeetingsLibraryInner({
  urlScope,
  urlSource,
  urlFavorites,
  urlChannelId,
}: {
  urlScope: MeetingScope;
  urlSource: string;
  urlFavorites: boolean;
  urlChannelId?: number;
}) {
  const { data: user } = useCurrentUser();
  const { openCapture } = useUIModals();
  const deleteMeeting = useDeleteMeeting();

  const [subTab, setSubTab] = useState<"all" | "hosted" | "shared">(
    urlScope === "hosted" || urlScope === "shared" ? urlScope : "all"
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [participantFilter, setParticipantFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [sort, setSort] = useState<MeetingSort>("newest");
  const [page, setPage] = useState(1);

  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null);
  const [deletingMeeting, setDeletingMeeting] = useState<Meeting | null>(null);
  const [fredOpenMobile, setFredOpenMobile] = useState(false);

  const { data: channels = [] } = useQuery({
    queryKey: ["channels", ""],
    queryFn: () => organizationService.listChannels(),
  });
  const activeChannel = channels.find((c) => c.id === urlChannelId);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const effectiveScope: MeetingScope =
    subTab === "hosted"
      ? "hosted"
      : subTab === "shared"
      ? "shared"
      : urlScope === "all"
      ? "all"
      : "my";

  const { data, isLoading, isError, error, refetch } = useMeetings({
    scope: effectiveScope,
    source: urlSource || undefined,
    favorites_only: urlFavorites || undefined,
    channel_id: urlChannelId,
    tag: tagFilter.trim() || undefined,
    search: debouncedSearch || undefined,
    participant: participantFilter.trim() || undefined,
    start_date: startDate || undefined,
    end_date: endDate || undefined,
    sort,
    page,
    page_size: 20,
  });

  const hasActiveFilters = Boolean(
    debouncedSearch ||
      participantFilter.trim() ||
      tagFilter.trim() ||
      startDate ||
      endDate ||
      sort !== "newest"
  );

  const clearAllFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setParticipantFilter("");
    setTagFilter("");
    setStartDate("");
    setEndDate("");
    setSort("newest");
    setSubTab("all");
    setPage(1);
  };

  const meetings = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 20));

  const fredContext: ChatContext = urlChannelId
    ? { type: "channel", channel_id: urlChannelId }
    : urlSource === "upload"
    ? { type: "uploads" }
    : subTab === "hosted"
    ? { type: "hosted" }
    : subTab === "shared"
    ? { type: "shared" }
    : urlScope === "all"
    ? { type: "global" }
    : { type: "my" };

  const contextLabel = activeChannel
    ? `# ${activeChannel.name}`
    : urlFavorites
    ? "# Favorites"
    : urlSource === "upload"
    ? "# Uploads"
    : subTab === "hosted"
    ? "# Hosted by me"
    : subTab === "shared"
    ? "# Shared with me"
    : urlScope === "all"
    ? "# All Meetings"
    : "# My Meetings";

  return (
    <div className="flex h-full w-full overflow-hidden">
      {/* Central Meeting Library */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Sub-header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222222] px-5 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-lg border border-[#2A2A2A] bg-[#161616] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setSubTab(subTab === "hosted" ? "all" : "hosted");
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1.5 font-medium transition ${
                  subTab === "hosted"
                    ? "bg-[#242424] text-[#F5F5F5]"
                    : "text-[#A3A3A3] hover:text-[#F5F5F5]"
                }`}
              >
                Hosted by me
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubTab(subTab === "shared" ? "all" : "shared");
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1.5 font-medium transition ${
                  subTab === "shared"
                    ? "bg-[#242424] text-[#F5F5F5]"
                    : "text-[#A3A3A3] hover:text-[#F5F5F5]"
                }`}
              >
                Shared with me
              </button>
            </div>

            <div className="h-4 w-px bg-[#2A2A2A]" />

            <button
              type="button"
              onClick={() => setFiltersOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                filtersOpen || hasActiveFilters
                  ? "border-[#713BEB]/60 bg-[#211B3D] text-[#C4B5FD]"
                  : "border-[#2A2A2A] bg-[#1B1B1B] text-[#A3A3A3] hover:text-[#F5F5F5]"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-xs text-[#A78BFA] hover:underline"
              >
                Clear all
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {searchOpen ? (
              <div className="flex items-center gap-1.5 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-2.5 py-1">
                <Search className="h-3.5 w-3.5 text-[#858585]" />
                <input
                  type="text"
                  autoFocus
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search title, speaker, transcript..."
                  className="w-48 bg-transparent text-xs text-[#F5F5F5] placeholder-[#858585] focus:outline-none sm:w-64"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setSearchOpen(false);
                  }}
                  className="text-[#858585] hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] p-2 text-[#A3A3A3] hover:text-[#F5F5F5]"
                aria-label="Search meetings"
              >
                <Search className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setFredOpenMobile(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-2.5 py-1.5 text-xs text-[#C4B5FD] xl:hidden"
            >
              <Bot className="h-3.5 w-3.5" />
              Ask Fred
            </button>
          </div>
        </div>

        {/* Expandable Filter Panel */}
        {filtersOpen && (
          <div className="grid grid-cols-1 gap-3 border-b border-[#222222] bg-[#161616] px-5 py-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="mb-1 block text-[11px] text-[#858585]">
                Participant
              </label>
              <input
                type="text"
                value={participantFilter}
                onChange={(e) => {
                  setParticipantFilter(e.target.value);
                  setPage(1);
                }}
                placeholder="e.g. Maya Chen"
                className="w-full rounded-lg border border-[#2A2A2A] bg-[#242424] px-2.5 py-1.5 text-xs text-[#F5F5F5] placeholder-[#858585] focus:border-[#713BEB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#858585]">
                Tag
              </label>
              <input
                type="text"
                value={tagFilter}
                onChange={(e) => {
                  setTagFilter(e.target.value);
                  setPage(1);
                }}
                placeholder="e.g. Onboarding"
                className="w-full rounded-lg border border-[#2A2A2A] bg-[#242424] px-2.5 py-1.5 text-xs text-[#F5F5F5] placeholder-[#858585] focus:border-[#713BEB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#858585]">
                Start date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-[#2A2A2A] bg-[#242424] px-2.5 py-1.5 text-xs text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#858585]">
                End date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-[#2A2A2A] bg-[#242424] px-2.5 py-1.5 text-xs text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#858585]">
                Sort order
              </label>
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as MeetingSort);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-[#2A2A2A] bg-[#242424] px-2.5 py-1.5 text-xs text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none"
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </select>
            </div>
          </div>
        )}

        {/* Meeting List Area */}
        <div className="flex-1 overflow-y-auto p-5">
          {isLoading ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <div
                  key={n}
                  className="h-16 animate-pulse rounded-xl border border-[#222222] bg-[#181818]"
                />
              ))}
            </div>
          ) : isError ? (
            <div className="mx-auto mt-16 flex max-w-md flex-col items-center rounded-xl border border-red-500/20 bg-[#1B1B1B] p-6 text-center">
              <p className="text-sm font-medium text-red-300">
                Could not load meetings
              </p>
              <p className="mt-1 text-xs text-[#858585]">
                {error instanceof Error ? error.message : "Network error"}
              </p>
              <button
                type="button"
                onClick={() => refetch()}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#242424] px-3.5 py-2 text-xs font-medium text-[#F5F5F5] hover:bg-[#2E2E2E]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          ) : meetings.length === 0 ? (
            <div className="mx-auto mt-16 flex max-w-sm flex-col items-center text-center">
              {hasActiveFilters || urlFavorites || urlChannelId ? (
                <>
                  <Filter className="mb-3 h-8 w-8 text-[#858585]" />
                  <h3 className="text-sm font-semibold text-[#F5F5F5]">
                    No meetings found
                  </h3>
                  <p className="mt-1 text-xs text-[#858585]">
                    {urlChannelId
                      ? "Add meetings to this channel from any meeting recap page."
                      : "Try adjusting your filters or search query."}
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="mt-4 rounded-lg bg-[#242424] px-4 py-2 text-xs font-medium text-[#F5F5F5] hover:bg-[#2E2E2E]"
                    >
                      Clear all filters
                    </button>
                  )}
                </>
              ) : (
                <>
                  <h3 className="text-sm font-semibold text-[#F5F5F5]">
                    Looks like you haven&apos;t recorded a meeting yet
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#858585]">
                    Once you record or upload your first meeting with Fireflies,
                    it&apos;ll show up right here.
                  </p>
                  <button
                    type="button"
                    onClick={() => openCapture("upload")}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#713BEB] px-4 py-2 text-xs font-medium text-white hover:bg-[#814FF4]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Capture
                  </button>
                </>
              )}
            </div>
          ) : (
            <>
              <div className="mb-3 flex items-center justify-between text-xs text-[#858585]">
                <span>
                  Showing {meetings.length} of {total} meetings
                </span>
              </div>
              <div className="space-y-2.5">
                {meetings.map((meeting) => (
                  <MeetingRow
                    key={meeting.id}
                    meeting={meeting}
                    currentUserId={user?.id ?? 1}
                    onEdit={setEditingMeeting}
                    onDelete={setDeletingMeeting}
                  />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-6 flex items-center justify-center gap-2 text-xs">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-3 py-1.5 text-[#F5F5F5] disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <span className="text-[#858585]">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-3 py-1.5 text-[#F5F5F5] disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Right-side Ask Fred Panel (~28% width on desktop) */}
      <div className="hidden h-full w-[28%] min-w-[290px] max-w-[380px] shrink-0 xl:block">
        <AskFredPanel context={fredContext} contextLabel={contextLabel} />
      </div>

      {fredOpenMobile && (
        <div className="fixed inset-0 z-50 flex justify-end xl:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setFredOpenMobile(false)}
          />
          <div className="relative z-10 h-full w-80 max-w-full">
            <AskFredPanel
              context={fredContext}
              contextLabel={contextLabel}
              onClose={() => setFredOpenMobile(false)}
            />
          </div>
        </div>
      )}

      <EditMeetingModal
        meeting={editingMeeting}
        onClose={() => setEditingMeeting(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingMeeting)}
        title={`Delete "${deletingMeeting?.title ?? ""}"?`}
        description="This action cannot be undone. All associated transcript segments, summary notes, chapters, and action items will be permanently removed."
        isLoading={deleteMeeting.isPending}
        onCancel={() => setDeletingMeeting(null)}
        onConfirm={async () => {
          if (!deletingMeeting) return;
          await deleteMeeting.mutateAsync(deletingMeeting.id);
          setDeletingMeeting(null);
        }}
      />
    </div>
  );
}

export default function MeetingsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-xs text-[#858585]">Loading meetings...</div>
      }
    >
      <MeetingsLibraryContent />
    </Suspense>
  );
}
