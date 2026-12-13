"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Calendar,
  Clock,
  ExternalLink,
  MoreHorizontal,
  Pencil,
  Star,
  Trash2,
} from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AvatarGroup } from "@/components/shared/avatar-group";
import { SourceBadge } from "@/components/shared/source-icon";
import { meetingKeys } from "@/hooks/use-meetings";
import { organizationService } from "@/services/organization-service";
import {
  formatDurationCompact,
  formatLocalDate,
  formatLocalTime,
} from "@/lib/utils";
import type { Meeting } from "@/types/api";

interface MeetingRowProps {
  meeting: Meeting;
  currentUserId: number;
  onEdit: (meeting: Meeting) => void;
  onDelete: (meeting: Meeting) => void;
}

export function MeetingRow({
  meeting,
  currentUserId,
  onEdit,
  onDelete,
}: MeetingRowProps) {
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const isHost = meeting.host_id === currentUserId;

  const toggleFav = useMutation({
    mutationFn: () =>
      organizationService.toggleFavorite(
        meeting.id,
        Boolean(meeting.is_favorite)
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
    },
  });

  const participantNames = meeting.participants.map((p) => p.name);
  const participantSummary =
    participantNames.length > 3
      ? `${participantNames.slice(0, 3).join(", ")} +${
          participantNames.length - 3
        } more`
      : participantNames.join(", ");

  return (
    <div className="group relative flex items-center justify-between gap-4 rounded-xl border border-[#222222] bg-[#161616] px-4 py-3.5 transition hover:border-[#343434] hover:bg-[#1B1B1B]">
      <Link
        href={`/meetings/${meeting.id}`}
        className="flex min-w-0 flex-1 items-center gap-3.5"
      >
        <SourceBadge source={meeting.source} />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-[16px] font-medium text-[#F5F5F5] group-hover:text-white">
              {meeting.title}
            </h3>
            <span className="hidden shrink-0 rounded bg-[#242424] px-2 py-0.5 text-[11px] font-medium capitalize text-[#A3A3A3] sm:inline-block">
              {meeting.source}
            </span>
            {meeting.tags?.slice(0, 2).map((tag) => (
              <span
                key={tag}
                className="hidden rounded-full bg-[#211B3D] px-2 py-0.5 text-[10px] font-medium text-[#C4B5FD] md:inline-block"
              >
                {tag}
              </span>
            ))}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#A3A3A3]">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-[#858585]" />
              {formatLocalDate(meeting.meeting_date)} ·{" "}
              {formatLocalTime(meeting.meeting_date)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#858585]" />
              {formatDurationCompact(meeting.duration_seconds)}
            </span>
            {participantSummary && (
              <span className="hidden truncate text-[#858585] md:inline">
                {participantSummary}
              </span>
            )}
          </div>
        </div>
      </Link>

      <div className="flex shrink-0 items-center gap-2.5">
        <div className="hidden sm:block">
          <AvatarGroup participants={meeting.participants} maxVisible={3} />
        </div>

        <button
          type="button"
          onClick={() => toggleFav.mutate()}
          aria-label={meeting.is_favorite ? "Unstar meeting" : "Star meeting"}
          className={`rounded-lg p-1.5 transition hover:bg-[#242424] ${
            meeting.is_favorite
              ? "text-amber-400"
              : "text-[#6B6B6B] hover:text-[#F5F5F5]"
          }`}
        >
          <Star
            className="h-4 w-4"
            fill={meeting.is_favorite ? "currentColor" : "none"}
          />
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={`Options for ${meeting.title}`}
            className="rounded-lg p-1.5 text-[#858585] transition hover:bg-[#242424] hover:text-[#F5F5F5]"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute right-0 top-9 z-40 w-44 rounded-xl border border-[#2A2A2A] bg-[#1B1B1B] p-1 shadow-2xl">
                <Link
                  href={`/meetings/${meeting.id}`}
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] text-[#F5F5F5] hover:bg-[#242424]"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-[#A3A3A3]" />
                  Open meeting
                </Link>

                {isHost && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onEdit(meeting);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-[#F5F5F5] hover:bg-[#242424]"
                    >
                      <Pencil className="h-3.5 w-3.5 text-[#A3A3A3]" />
                      Edit meeting
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onDelete(meeting);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-red-400 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete meeting
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
