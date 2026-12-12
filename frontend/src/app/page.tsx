"use client";

import { useState } from "react";
import {
  ArrowUp,
  HelpCircle,
  Layers,
  Mail,
  Mic,
  Plus,
  UploadCloud,
  Video,
  Wrench,
} from "lucide-react";
import { useUIModals } from "@/providers/app-providers";

export default function HomePage() {
  const { openCapture, openComingSoon } = useUIModals();
  const [prompt, setPrompt] = useState("");

  const handleSend = () => {
    if (!prompt.trim()) return;
    openComingSoon("Ask Fred AI Assistant");
  };

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-y-auto px-4 py-10">
      <div className="flex w-full max-w-[680px] flex-col items-center">
        <h2 className="mb-7 text-center text-[28px] font-semibold tracking-tight text-[#F5F5F5] sm:text-[30px]">
          How can I help you today?
        </h2>

        {/* Chat Composer */}
        <div className="w-full rounded-2xl border border-[#2A2A2A] bg-[#1B1B1B] p-4 shadow-sm">
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Ask, find, or tell me what to do next"
            className="w-full resize-none bg-transparent text-[15px] text-[#F5F5F5] placeholder-[#858585] focus:outline-none"
          />

          <div className="mt-3 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => openCapture("upload")}
                title="Upload transcript"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#A3A3A3] transition hover:bg-[#242424] hover:text-[#F5F5F5]"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => openComingSoon("Context Selection")}
                title="Select context"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#A3A3A3] transition hover:bg-[#242424] hover:text-[#F5F5F5]"
              >
                <Layers className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openComingSoon("Voice Input")}
                title="Voice input"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#A3A3A3] transition hover:bg-[#242424] hover:text-[#F5F5F5]"
              >
                <Mic className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleSend}
                title="Send message"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#4C3575] text-white transition hover:bg-[#713BEB]"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Four Integration Cards */}
        <div className="mt-4 grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => openComingSoon("Connect Gmail")}
            className="flex flex-col items-start rounded-xl border border-[#262626] bg-[#191919] p-3.5 text-left transition hover:border-[#3A3A3A] hover:bg-[#1F1F1F]"
          >
            <span className="mb-3 flex h-7 w-7 items-center justify-center rounded-lg bg-[#242424]">
              <Mail className="h-4 w-4 text-rose-400" />
            </span>
            <span className="text-[14px] font-medium text-[#F5F5F5]">
              Connect Gmail
            </span>
            <span className="mt-0.5 text-[12px] text-[#858585]">
              Sort & draft replies
            </span>
          </button>

          <button
            type="button"
            onClick={() => openComingSoon("Connect Workspace Tools")}
            className="flex flex-col items-start rounded-xl border border-[#262626] bg-[#191919] p-3.5 text-left transition hover:border-[#3A3A3A] hover:bg-[#1F1F1F]"
          >
            <span className="mb-3 flex h-7 w-7 items-center justify-center rounded-lg bg-[#242424]">
              <Wrench className="h-4 w-4 text-amber-400" />
            </span>
            <span className="text-[14px] font-medium text-[#F5F5F5]">
              Connect your tools
            </span>
            <span className="mt-0.5 text-[12px] text-[#858585]">
              Let Fred do more
            </span>
          </button>

          <button
            type="button"
            onClick={() => openComingSoon("Connect Zoom")}
            className="flex flex-col items-start rounded-xl border border-[#262626] bg-[#191919] p-3.5 text-left transition hover:border-[#3A3A3A] hover:bg-[#1F1F1F]"
          >
            <span className="mb-3 flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/15">
              <Video className="h-4 w-4 text-sky-400" />
            </span>
            <span className="text-[14px] font-medium text-[#F5F5F5]">
              Connect Zoom
            </span>
            <span className="mt-0.5 text-[12px] text-[#858585]">
              Capture every call
            </span>
          </button>

          <button
            type="button"
            onClick={() => openCapture("upload")}
            className="flex flex-col items-start rounded-xl border border-[#262626] bg-[#191919] p-3.5 text-left transition hover:border-[#713BEB]/60 hover:bg-[#1F1F1F]"
          >
            <span className="mb-3 flex h-7 w-7 items-center justify-center rounded-lg bg-[#211B3D]">
              <UploadCloud className="h-4 w-4 text-[#A78BFA]" />
            </span>
            <span className="text-[14px] font-medium text-[#F5F5F5]">
              Upload recording
            </span>
            <span className="mt-0.5 text-[12px] text-[#858585]">
              Get instant AI notes
            </span>
          </button>
        </div>
      </div>

      {/* Bottom-right onboarding pill and help button */}
      <div className="fixed bottom-4 right-5 flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => openComingSoon("Onboarding Checklist")}
          className="flex items-center gap-2 rounded-full border border-[#2A2A2A] bg-[#1B1B1B] px-3.5 py-1.5 text-[13px] font-medium text-[#A3A3A3] shadow-lg transition hover:text-[#F5F5F5]"
        >
          <span className="h-3.5 w-3.5 rounded-full border-2 border-[#3A3A3A]" />
          <span>Get started · 0/7</span>
        </button>
        <button
          type="button"
          onClick={() => openComingSoon("Help & Keyboard Shortcuts")}
          aria-label="Help"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5F5F5] text-[#131313] shadow-lg transition hover:opacity-90"
        >
          <HelpCircle className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
