"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUp,
  Bot,
  Check,
  Clock,
  Copy,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { chatService } from "@/services/chat-service";
import { formatTimestamp } from "@/lib/utils";
import type { ChatCitation, ChatContext, ChatMessage } from "@/types/api";

/** Safe lightweight Markdown renderer without dangerouslySetInnerHTML. */
function SafeMarkdown({ content }: { content: string }) {
  const lines = content.split("\n");
  return (
    <div className="space-y-1.5 text-[14px] leading-relaxed">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        const isBullet = trimmed.startsWith("- ") || trimmed.startsWith("* ");
        const body = isBullet ? trimmed.slice(2) : line;
        const segments = body.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
        const rendered = segments.map((seg, j) => {
          if (seg.startsWith("**") && seg.endsWith("**")) {
            return (
              <strong key={j} className="font-semibold text-[#F5F5F5]">
                {seg.slice(2, -2)}
              </strong>
            );
          }
          if (seg.startsWith("`") && seg.endsWith("`")) {
            return (
              <code
                key={j}
                className="rounded bg-[#242424] px-1 py-0.5 font-mono text-[12px] text-[#C4B5FD]"
              >
                {seg.slice(1, -1)}
              </code>
            );
          }
          return <React.Fragment key={j}>{seg}</React.Fragment>;
        });
        if (isBullet) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#713BEB]" />
              <span>{rendered}</span>
            </div>
          );
        }
        return <p key={i}>{rendered}</p>;
      })}
    </div>
  );
}

interface AskFredChatProps {
  context: ChatContext;
  contextLabel?: string;
  chatId?: number | null;
  onChatCreated?: (chatId: number) => void;
  onSeekInCurrentMeeting?: (segmentId: number | null, timestamp: number | null) => void;
  placeholder?: string;
  compact?: boolean;
  starterPrompts?: string[];
}

export function AskFredChat({
  context,
  contextLabel,
  chatId: controlledChatId,
  onChatCreated,
  onSeekInCurrentMeeting,
  placeholder = "Ask anything about your meetings...",
  compact = false,
  starterPrompts = [],
}: AskFredChatProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const contextKey = `${context.type}:${context.meeting_id ?? ""}:${context.channel_id ?? ""}`;
  const [prevContextKey, setPrevContextKey] = useState(contextKey);
  const [internalChatId, setInternalChatId] = useState<number | null>(null);
  if (prevContextKey !== contextKey) {
    setPrevContextKey(contextKey);
    if (controlledChatId === undefined) {
      setInternalChatId(null);
    }
  }
  const activeChatId =
    controlledChatId !== undefined ? controlledChatId : internalChatId;

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [failedPrompt, setFailedPrompt] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [optimisticUserMsg, setOptimisticUserMsg] = useState<string | null>(
    null
  );
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const { data: sessionDetail } = useQuery({
    queryKey: ["chats", "detail", activeChatId],
    queryFn: () => chatService.get(activeChatId!),
    enabled: Boolean(activeChatId),
  });

  const messages: ChatMessage[] = sessionDetail?.messages ?? [];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending]);

  const handleCitationClick = (cit: ChatCitation) => {
    if (
      context.type === "meeting" &&
      context.meeting_id === cit.meeting_id &&
      onSeekInCurrentMeeting
    ) {
      onSeekInCurrentMeeting(cit.segment_id, cit.timestamp);
      return;
    }
    const params = new URLSearchParams();
    if (cit.segment_id !== null) params.set("segment", String(cit.segment_id));
    if (cit.timestamp !== null) params.set("t", String(cit.timestamp));
    const qs = params.toString();
    router.push(`/meetings/${cit.meeting_id}${qs ? `?${qs}` : ""}`);
  };

  const sendQuestion = async (text: string) => {
    const cleaned = text.trim();
    if (!cleaned || sending) return;
    setSending(true);
    setFailedPrompt(null);
    setOptimisticUserMsg(cleaned);
    setInput("");

    try {
      let targetId = activeChatId;
      if (!targetId) {
        const created = await chatService.create(context);
        targetId = created.id;
        setInternalChatId(targetId);
        onChatCreated?.(targetId);
      }
      await chatService.sendMessage(targetId, cleaned, context);
      await queryClient.invalidateQueries({
        queryKey: ["chats", "detail", targetId],
      });
      await queryClient.invalidateQueries({ queryKey: ["chats", "list"] });
      setOptimisticUserMsg(null);
    } catch (err) {
      setFailedPrompt(cleaned);
      setOptimisticUserMsg(null);
      toast.error(
        err instanceof Error ? err.message : "Failed to get AI response"
      );
    } finally {
      setSending(false);
    }
  };

  const handleNewChat = () => {
    setInternalChatId(null);
    setFailedPrompt(null);
    setOptimisticUserMsg(null);
    onChatCreated?.(0);
  };

  const handleCopy = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      toast.error("Could not copy response");
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col justify-between">
      {/* Messages Area */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
        {messages.length === 0 && !optimisticUserMsg ? (
          <div className="py-4">
            {!compact && (
              <div className="mb-4 flex items-center gap-2 text-sm text-[#A3A3A3]">
                <Sparkles className="h-4 w-4 text-[#A78BFA]" />
                <span>
                  Ask Fred about{" "}
                  <strong className="text-[#F5F5F5]">
                    {contextLabel || "your accessible meetings"}
                  </strong>
                </span>
              </div>
            )}
            {starterPrompts.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {starterPrompts.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => void sendQuestion(p)}
                    className="rounded-lg border border-[#2A2A2A] bg-[#181818] px-3 py-1.5 text-left text-xs text-[#D4D4D4] transition hover:border-[#713BEB]/60 hover:bg-[#211B3D]/40"
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                {msg.role === "user" ? (
                  <div className="max-w-[85%] rounded-2xl bg-[#211B3D] px-3.5 py-2.5 text-[14px] text-[#F5F5F5]">
                    {msg.content}
                  </div>
                ) : (
                  <div className="w-full space-y-2.5 rounded-2xl border border-[#242424] bg-[#171717] p-3.5 text-[#D4D4D4]">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C4B5FD]">
                        <Bot className="h-3.5 w-3.5" />
                        Fred
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopy(msg)}
                        title="Copy answer"
                        className="rounded p-1 text-[#858585] hover:bg-[#242424] hover:text-[#F5F5F5]"
                      >
                        {copiedId === msg.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>

                    <SafeMarkdown content={msg.content} />

                    {msg.citations.length > 0 && (
                      <div className="border-t border-[#242424] pt-2">
                        <p className="mb-1.5 text-[11px] font-medium text-[#858585]">
                          Sources
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.citations.map((cit, idx) => (
                            <button
                              key={`${cit.meeting_id}-${cit.segment_id ?? idx}`}
                              type="button"
                              onClick={() => handleCitationClick(cit)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E264D] bg-[#211B3D]/60 px-2.5 py-1 text-[11px] font-medium text-[#C4B5FD] transition hover:bg-[#713BEB] hover:text-white"
                            >
                              <span className="max-w-[160px] truncate">
                                {cit.meeting_title}
                              </span>
                              {cit.timestamp !== null && (
                                <span className="inline-flex items-center gap-0.5 font-mono">
                                  · <Clock className="h-2.5 w-2.5" />
                                  {formatTimestamp(cit.timestamp)}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {msg.suggested_questions.length > 0 && (
                      <div className="border-t border-[#242424] pt-2">
                        <p className="mb-1.5 text-[11px] font-medium text-[#858585]">
                          Suggested follow-ups
                        </p>
                        <div className="flex flex-col items-start gap-1.5">
                          {msg.suggested_questions.map((sq) => (
                            <button
                              key={sq}
                              type="button"
                              onClick={() => void sendQuestion(sq)}
                              className="w-fit max-w-full rounded-lg border border-[#2A2A2A] bg-[#1E1E1E] px-2.5 py-1.5 text-left text-[12px] text-[#B8B8B8] transition hover:border-[#713BEB]/60 hover:bg-[#242424] hover:text-[#F5F5F5]"
                            >
                              {sq}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {optimisticUserMsg && (
              <div className="flex flex-col items-end">
                <div className="max-w-[85%] rounded-2xl bg-[#211B3D] px-3.5 py-2.5 text-[14px] text-[#F5F5F5]">
                  {optimisticUserMsg}
                </div>
              </div>
            )}

            {sending && (
              <div className="flex items-center gap-2 rounded-xl border border-[#242424] bg-[#171717] px-3.5 py-2.5 text-xs text-[#A3A3A3]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#A78BFA]" />
                <span>Searching meetings and generating grounded answer...</span>
              </div>
            )}

            {failedPrompt && (
              <div className="flex items-center justify-between rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                <span>Could not send message.</span>
                <button
                  type="button"
                  onClick={() => void sendQuestion(failedPrompt)}
                  className="inline-flex items-center gap-1 font-medium text-white hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  Retry
                </button>
              </div>
            )}
          </>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="mt-3 shrink-0 rounded-xl border border-[#2A2A2A] bg-[#181818] p-3">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="truncate text-[11px] font-medium text-[#A78BFA]">
            {contextLabel || "All Workspace Meetings"}
          </span>
          {activeChatId ? (
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1 text-[11px] text-[#858585] hover:text-[#F5F5F5]"
            >
              <Plus className="h-3 w-3" />
              New chat
            </button>
          ) : null}
        </div>
        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendQuestion(input);
              }
            }}
            placeholder={placeholder}
            className="flex-1 resize-none bg-transparent text-[14px] text-[#F5F5F5] placeholder-[#858585] focus:outline-none"
          />
          <button
            type="button"
            disabled={!input.trim() || sending}
            onClick={() => void sendQuestion(input)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#713BEB] text-white transition hover:bg-[#814FF4] disabled:opacity-40"
            aria-label="Send message"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowUp className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
