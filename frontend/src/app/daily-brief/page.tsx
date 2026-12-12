"use client";

import { useState } from "react";
import {
  ArrowUp,
  ChevronDown,
  FileText,
  Mail,
  MessageSquare,
  Pencil,
  Rss,
} from "lucide-react";
import { useUIModals } from "@/providers/app-providers";

export default function DailyBriefPage() {
  const { openComingSoon } = useUIModals();
  const [question, setQuestion] = useState("");

  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-y-auto px-6 py-5">
      <div className="flex justify-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#2A2A2A] bg-[#1B1B1B] px-3.5 py-1 text-xs font-medium text-[#F5F5F5]">
          <Rss className="h-3.5 w-3.5 text-[#A78BFA]" />
          <span>Daily Brief</span>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
        <div className="mt-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white">
              <Rss className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#F5F5F5]">
                Daily Brief
              </h2>
              <button
                type="button"
                onClick={() => openComingSoon("Daily Brief Date Selector")}
                className="inline-flex items-center gap-1 text-xs text-[#858585] hover:text-[#F5F5F5]"
              >
                <span>Today</span>
                <ChevronDown className="h-3 w-3" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openComingSoon("Customize Daily Brief")}
            className="rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] p-2 text-[#A3A3A3] hover:text-[#F5F5F5]"
            aria-label="Edit brief preferences"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="my-auto flex flex-col items-center py-12 text-center">
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#211B3D] text-[#A78BFA]">
            <FileText className="h-5 w-5" />
          </div>
          <h3 className="text-base font-semibold text-[#F5F5F5]">
            No daily brief yet
          </h3>
          <p className="mt-1.5 text-xs text-[#858585]">
            Connect Slack and email for context beyond meetings
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => openComingSoon("Connect Slack")}
              className="inline-flex items-center gap-2 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-3.5 py-2 text-xs font-medium text-[#F5F5F5] transition hover:bg-[#242424]"
            >
              <MessageSquare className="h-3.5 w-3.5 text-sky-400" />
              Connect Slack
            </button>
            <button
              type="button"
              onClick={() => openComingSoon("Connect Gmail")}
              className="inline-flex items-center gap-2 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-3.5 py-2 text-xs font-medium text-[#F5F5F5] transition hover:bg-[#242424]"
            >
              <Mail className="h-3.5 w-3.5 text-rose-400" />
              Connect Gmail
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Composer */}
      <div className="mx-auto w-full max-w-2xl pt-2">
        <div className="flex items-center gap-2 rounded-xl border border-[#2A2A2A] bg-[#1B1B1B] px-3.5 py-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && question.trim()) {
                openComingSoon("Daily Brief AI Chat");
              }
            }}
            placeholder="Ask about this brief"
            className="flex-1 bg-transparent text-[14px] text-[#F5F5F5] placeholder-[#858585] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => openComingSoon("Daily Brief AI Chat")}
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#4C3575] text-white hover:bg-[#713BEB]"
            aria-label="Send"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
