"use client";

import { useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { format, parseISO } from "date-fns";
import { useUpdateMeeting } from "@/hooks/use-meetings";
import type { Meeting } from "@/types/api";

interface EditMeetingModalProps {
  meeting: Meeting | null;
  onClose: () => void;
}

export function EditMeetingModal({ meeting, onClose }: EditMeetingModalProps) {
  if (!meeting) return null;
  return (
    <EditMeetingModalInner
      key={meeting.id}
      meeting={meeting}
      onClose={onClose}
    />
  );
}

function getInitialDateParts(iso: string) {
  try {
    const parsed = parseISO(iso);
    return {
      date: format(parsed, "yyyy-MM-dd"),
      time: format(parsed, "HH:mm"),
    };
  } catch {
    return { date: "", time: "" };
  }
}

function EditMeetingModalInner({
  meeting,
  onClose,
}: {
  meeting: Meeting;
  onClose: () => void;
}) {
  const updateMeeting = useUpdateMeeting(meeting.id);
  const initialParts = getInitialDateParts(meeting.meeting_date);

  const [title, setTitle] = useState(meeting.title);
  const [meetingDate, setMeetingDate] = useState(initialParts.date);
  const [meetingTime, setMeetingTime] = useState(initialParts.time);
  const [participants, setParticipants] = useState<string[]>(() =>
    meeting.participants.map((p) => p.name)
  );
  const [participantInput, setParticipantInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  const addParticipant = () => {
    const cleaned = participantInput.trim();
    if (!cleaned) return;
    if (!participants.some((p) => p.toLowerCase() === cleaned.toLowerCase())) {
      setParticipants((prev) => [...prev, cleaned]);
    }
    setParticipantInput("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError("Meeting title is required.");
      return;
    }
    const localDt = new Date(`${meetingDate}T${meetingTime}:00`);
    const isoDate = Number.isNaN(localDt.getTime())
      ? meeting.meeting_date
      : localDt.toISOString();

    try {
      await updateMeeting.mutateAsync({
        title: title.trim(),
        meeting_date: isoDate,
        participants,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update meeting.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-[#2A2A2A] bg-[#1B1B1B] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#2A2A2A] px-6 py-4">
          <h2 className="text-base font-semibold text-[#F5F5F5]">
            Edit Meeting
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[#858585] hover:bg-[#242424] hover:text-[#F5F5F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#A3A3A3]">
              Meeting title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A3A3A3]">
                Date
              </label>
              <input
                type="date"
                value={meetingDate}
                onChange={(e) => setMeetingDate(e.target.value)}
                className="w-full rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A3A3A3]">
                Time
              </label>
              <input
                type="time"
                value={meetingTime}
                onChange={(e) => setMeetingTime(e.target.value)}
                className="w-full rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#A3A3A3]">
              Participants
            </label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {participants.map((name) => (
                <span
                  key={name}
                  className="inline-flex items-center gap-1 rounded-full border border-[#2A2A2A] bg-[#242424] px-2.5 py-1 text-xs text-[#F5F5F5]"
                >
                  {name}
                  <button
                    type="button"
                    onClick={() =>
                      setParticipants((prev) => prev.filter((p) => p !== name))
                    }
                    className="text-[#858585] hover:text-[#F5F5F5]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={participantInput}
                onChange={(e) => setParticipantInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addParticipant();
                  }
                }}
                placeholder="Add participant name"
                className="flex-1 rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 py-1.5 text-sm text-[#F5F5F5] placeholder-[#858585] focus:border-[#713BEB] focus:outline-none"
              />
              <button
                type="button"
                onClick={addParticipant}
                className="inline-flex items-center gap-1 rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 py-1.5 text-xs font-medium text-[#F5F5F5] hover:bg-[#2E2E2E]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2.5 border-t border-[#2A2A2A] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#2A2A2A] bg-[#242424] px-4 py-2 text-xs font-medium text-[#F5F5F5] hover:bg-[#2E2E2E]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={updateMeeting.isPending}
              className="inline-flex items-center gap-2 rounded-lg bg-[#713BEB] px-4 py-2 text-xs font-medium text-white hover:bg-[#814FF4] disabled:opacity-60"
            >
              {updateMeeting.isPending && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
