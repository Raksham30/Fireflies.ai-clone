"use client";

import { useState } from "react";
import { ArrowUp, Calendar, CalendarCheck, ListChecks, Plus } from "lucide-react";
import { useUIModals } from "@/providers/app-providers";

export default function MeetingPrepPage() {
  const { openCapture, openComingSoon } = useUIModals();
  const [talkingPoint, setTalkingPoint] = useState("");

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1">
        {/* Center Empty State */}
        <div className="flex flex-1 flex-col justify-between px-6 py-5">
          <div className="flex justify-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#2A2A2A] bg-[#1B1B1B] px-3.5 py-1 text-xs font-medium text-[#F5F5F5]">
              <Calendar className="h-3.5 w-3.5 text-[#A78BFA]" />
              <span>Upcoming</span>
            </div>
          </div>

          <div className="mx-auto flex max-w-md flex-col items-center text-center">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#211B3D] text-[#A78BFA]">
              <ListChecks className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold text-[#F5F5F5]">
              No upcoming meetings to prepare for
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#858585]">
              Review key takeaways from past meetings and get insights on
              participants.
            </p>
            <button
              type="button"
              onClick={() => openCapture("upload")}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-[#713BEB] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#814FF4]"
            >
              <Plus className="h-3.5 w-3.5" />
              Capture
            </button>
          </div>

          {/* Bottom Composer */}
          <div className="mx-auto w-full max-w-xl">
            <div className="flex items-center gap-2 rounded-xl border border-[#2A2A2A] bg-[#1B1B1B] px-3.5 py-2">
              <input
                type="text"
                value={talkingPoint}
                onChange={(e) => setTalkingPoint(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && talkingPoint.trim()) {
                    openComingSoon("Meeting Prep AI Assistant");
                  }
                }}
                placeholder="Ask about this meeting or add a talking point"
                className="flex-1 bg-transparent text-[14px] text-[#F5F5F5] placeholder-[#858585] focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  openComingSoon("Meeting Prep AI Assistant")
                }
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#4C3575] text-white hover:bg-[#713BEB]"
                aria-label="Send"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right Upcoming Meetings Sidebar */}
        <aside className="hidden w-72 shrink-0 flex-col items-center justify-center border-l border-[#222222] px-6 text-center lg:flex">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#211B3D] text-[#A78BFA]">
            <CalendarCheck className="h-5 w-5" />
          </div>
          <h3 className="text-xs font-semibold text-[#F5F5F5]">
            No upcoming meetings
          </h3>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[#858585]">
            Meetings from your calendar show up here. Turn Fred on for any of
            them to take notes.
          </p>
        </aside>
      </div>
    </div>
  );
}
