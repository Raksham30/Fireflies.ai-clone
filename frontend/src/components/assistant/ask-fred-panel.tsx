"use client";

import Link from "next/link";
import { useState } from "react";
import { Bot, CheckSquare, Plus, Sparkles, X } from "lucide-react";
import { useCurrentUser } from "@/hooks/use-current-user";
import { AskFredChat } from "./ask-fred-chat";
import type { ChatContext } from "@/types/api";

interface AskFredPanelProps {
  context?: ChatContext;
  contextLabel?: string;
  onClose?: () => void;
}

export function AskFredPanel({
  context = { type: "my" },
  contextLabel = "# My Meetings",
  onClose,
}: AskFredPanelProps) {
  const { data: user } = useCurrentUser();
  const [chatId, setChatId] = useState<number | null>(null);

  const firstName = user?.name?.split(" ")[0]?.toUpperCase() || "RAKSHAM";

  return (
    <aside className="flex h-full w-full flex-col border-l border-[#1F1F1F] bg-[#101010] p-4">
      {/* Header */}
      <div className="mb-3 flex shrink-0 items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#211B3D] text-[#A78BFA]">
            <Bot className="h-3.5 w-3.5" />
          </span>
          <span className="text-sm font-semibold text-[#F5F5F5]">Ask Fred</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setChatId(null)}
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

      {!chatId && (
        <div className="mb-3 shrink-0 border-b border-[#1F1F1F] pb-3">
          <Sparkles className="mb-1.5 h-4 w-4 text-emerald-400" />
          <p className="text-sm font-semibold text-[#F5F5F5]">
            Hi {firstName}!
          </p>
          <p className="text-xs text-[#A3A3A3]">
            Ask questions across {contextLabel.replace(/^#\s*/, "")}
          </p>
          <Link
            href="/tasks"
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-2.5 py-1 text-xs font-medium text-[#E5E5E5] transition hover:bg-[#242424]"
          >
            <CheckSquare className="h-3.5 w-3.5 text-emerald-400" />
            My action items
          </Link>
        </div>
      )}

      <div className="min-h-0 flex-1">
        <AskFredChat
          key={`${context.type}-${context.channel_id ?? ""}`}
          context={context}
          contextLabel={contextLabel}
          chatId={chatId}
          onChatCreated={(id) => setChatId(id === 0 ? null : id)}
          compact
          starterPrompts={[
            "Summarize my last three meetings",
            "What are my pending action items?",
          ]}
        />
      </div>
    </aside>
  );
}
