"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  HelpCircle,
  Mail,
  UploadCloud,
  Video,
  Wrench,
} from "lucide-react";
import { AskFredChat } from "@/components/assistant/ask-fred-chat";
import { useUIModals } from "@/providers/app-providers";

function HomePageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawChatId = searchParams.get("chatId");
  const activeChatId = rawChatId ? Number(rawChatId) : null;

  const { openCapture, openComingSoon } = useUIModals();

  return (
    <div className="relative flex h-full w-full flex-col items-center overflow-y-auto px-4 py-8">
      <div className="my-auto flex w-full max-w-[740px] flex-col">
        {!activeChatId && (
          <h2 className="mb-6 text-center text-[28px] font-semibold tracking-tight text-[#F5F5F5] sm:text-[30px]">
            How can I help you today?
          </h2>
        )}

        <div
          className={
            activeChatId
              ? "flex h-[calc(100vh-140px)] w-full flex-col"
              : "w-full"
          }
        >
          <AskFredChat
            context={{ type: "global" }}
            contextLabel="All Accessible Meetings"
            chatId={activeChatId}
            onChatCreated={(newId) => {
              if (newId === 0) {
                router.push("/");
              } else {
                router.replace(`/?chatId=${newId}`);
              }
            }}
            placeholder="Ask, find, or tell me what to do next"
            starterPrompts={
              activeChatId
                ? []
                : [
                    "Summarize my last three meetings",
                    "What are my pending action items?",
                    "What decisions were made about onboarding?",
                  ]
            }
          />
        </div>

        {/* Four Integration Cards (shown on fresh New Chat) */}
        {!activeChatId && (
          <div className="mt-5 grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
        )}
      </div>

      {/* Bottom-right onboarding pill and help button */}
      {!activeChatId && (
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
      )}
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={<div className="p-6 text-sm text-[#858585]">Loading...</div>}
    >
      <HomePageInner />
    </Suspense>
  );
}
