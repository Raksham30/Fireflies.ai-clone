"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowUp,
  Bot,
  CalendarClock,
  CheckSquare,
  Hash,
  Layers,
  Mail,
  MessageSquare,
  Mic,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useUIModals } from "@/providers/app-providers";

interface AskFredPanelProps {
  contextLabel?: string;
  onClose?: () => void;
}

export function AskFredPanel({
  contextLabel = "# My Meetings",
  onClose,
}: AskFredPanelProps) {
  const { data: user } = useCurrentUser();
  const { openComingSoon } = useUIModals();
  const [showPromo1, setShowPromo1] = useState(true);
  const [showPromo2, setShowPromo2] = useState(true);
  const [input, setInput] = useState("");

  const firstName = user?.name?.split(" ")[0]?.toUpperCase() || "RAKSHAM";

  const handleSend = () => {
    if (!input.trim()) return;
    openComingSoon("Ask Fred AI Assistant");
  };

  return (
    <aside className="flex h-full w-full flex-col justify-between border-l border-[#1F1F1F] bg-[#101010] p-4">
      <div className="space-y-3 overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#211B3D] text-[#A78BFA]">
              <Bot className="h-3.5 w-3.5" />
            </span>
            <span className="text-sm font-semibold text-[#F5F5F5]">
              Ask Fred
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => openComingSoon("Chat History")}
              title="Chat history"
              className="rounded p-1.5 text-[#858585] hover:bg-[#1B1B1B] hover:text-[#F5F5F5]"
            >
              <MessageSquare className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => openComingSoon("New Fred Chat")}
              title="New chat"
              className="rounded p-1.5 text-[#858585] hover:bg-[#1B1B1B] hover:text-[#F5F5F5]"
            >
              <Plus className="h-4 w-4" />
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                title="Collapse panel"
                className="rounded p-1.5 text-[#858585] hover:bg-[#1B1B1B] hover:text-[#F5F5F5] xl:hidden"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Promo Card 1 */}
        {showPromo1 && (
          <div className="relative rounded-xl border border-[#26213F] bg-[#171426] p-3">
            <button
              type="button"
              onClick={() => setShowPromo1(false)}
              className="absolute right-2 top-2 text-[#858585] hover:text-white"
              aria-label="Dismiss card"
            >
              <X className="h-3 w-3" />
            </button>
            <div className="flex items-start gap-2.5 pr-4">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#242424]">
                <Mail className="h-4 w-4 text-rose-400" />
              </div>
              <div className="text-[13px]">
                <p className="leading-relaxed text-[#E5E5E5]">
                  <span className="font-medium">Connect Slack and Gmail</span> —
                  get answers with full context.
                </p>
                <button
                  type="button"
                  onClick={() => openComingSoon("Slack & Gmail Integration")}
                  className="mt-1.5 font-medium text-[#A78BFA] hover:underline"
                >
                  Connect
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Promo Card 2 */}
        {showPromo2 && (
          <div className="relative rounded-xl border border-[#262626] bg-[#171717] p-3">
            <button
              type="button"
              onClick={() => setShowPromo2(false)}
              className="absolute right-2 top-2 text-[#858585] hover:text-white"
              aria-label="Dismiss card"
            >
              <X className="h-3 w-3" />
            </button>
            <div className="flex items-start gap-2.5 pr-4">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#211B3D] text-[#A78BFA]">
                <CalendarClock className="h-4 w-4" />
              </div>
              <div className="text-[13px]">
                <p className="font-medium text-[#F5F5F5]">
                  Fireflies Scheduler
                </p>
                <p className="mt-0.5 text-[#A3A3A3]">
                  Claim your free booking link,{" "}
                  <button
                    type="button"
                    onClick={() => openComingSoon("Fireflies Scheduler")}
                    className="text-[#A78BFA] underline"
                  >
                    Try Now
                  </button>
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Greeting */}
        <div className="pt-4">
          <Sparkles className="mb-2 h-4 w-4 text-emerald-400" />
          <p className="text-base font-semibold text-[#F5F5F5]">
            Hi {firstName}!
          </p>
          <p className="mt-0.5 text-[15px] font-medium text-[#D4D4D4]">
            Get ready for your meeting
          </p>

          <Link
            href="/tasks"
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-3 py-1.5 text-[13px] font-medium text-[#E5E5E5] transition hover:bg-[#242424]"
          >
            <CheckSquare className="h-3.5 w-3.5 text-emerald-400" />
            My action items
          </Link>
        </div>
      </div>

      {/* Composer */}
      <div className="mt-4 rounded-xl border border-[#2A2A2A] bg-[#181818] p-3">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[#A3A3A3]">
          <Hash className="h-3 w-3 text-[#A78BFA]" />
          <span className="truncate">{contextLabel.replace(/^#\s*/, "")}</span>
        </div>

        <textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder="Ask anything. Type / to run AI skills."
          className="w-full resize-none bg-transparent text-[14px] text-[#F5F5F5] placeholder-[#858585] focus:outline-none"
        />

        <div className="mt-2 flex items-center justify-between">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => openComingSoon("Attach Context")}
              className="rounded p-1.5 text-[#858585] hover:bg-[#242424] hover:text-[#F5F5F5]"
              aria-label="Attach"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => openComingSoon("Context Scope")}
              className="rounded p-1.5 text-[#858585] hover:bg-[#242424] hover:text-[#F5F5F5]"
              aria-label="Context"
            >
              <Layers className="h-4 w-4" />
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openComingSoon("Voice Input")}
              className="rounded p-1.5 text-[#858585] hover:bg-[#242424] hover:text-[#F5F5F5]"
              aria-label="Microphone"
            >
              <Mic className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleSend}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#4C3575] text-white hover:bg-[#713BEB]"
              aria-label="Send"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
