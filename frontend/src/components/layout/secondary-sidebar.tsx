"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  Bot,
  CalendarCheck,
  CalendarClock,
  Check,
  CheckSquare,
  FolderOpen,
  Hash,
  Layers,
  ListTodo,
  Mail,
  MessageSquare,
  Pencil,
  Plus,
  Rss,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { chatService } from "@/services/chat-service";
import { organizationService } from "@/services/organization-service";
import { useUIModals } from "@/providers/app-providers";

export function SecondarySidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { openComingSoon, openChannelModal } = useUIModals();

  const [channelSearch, setChannelSearch] = useState("");
  const [renamingChatId, setRenamingChatId] = useState<number | null>(null);
  const [renameText, setRenameText] = useState("");

  const isMeetingsSection = pathname.startsWith("/meetings");

  const { data: channels = [] } = useQuery({
    queryKey: ["channels", channelSearch],
    queryFn: () => organizationService.listChannels(channelSearch || undefined),
    enabled: isMeetingsSection,
  });

  const { data: chats = [] } = useQuery({
    queryKey: ["chats", "list"],
    queryFn: () => chatService.list(),
    enabled: !isMeetingsSection,
  });

  const deleteChannel = useMutation({
    mutationFn: (id: number) => organizationService.deleteChannel(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["channels"] });
      toast.success("Channel deleted");
    },
  });

  const deleteChat = useMutation({
    mutationFn: (id: number) => chatService.remove(id),
    onSuccess: (_d, deletedId) => {
      queryClient.invalidateQueries({ queryKey: ["chats"] });
      if (searchParams.get("chatId") === String(deletedId)) {
        router.push("/");
      }
      toast.success("Chat deleted");
    },
  });

  const renameChat = useMutation({
    mutationFn: ({ id, title }: { id: number; title: string }) =>
      chatService.rename(id, title),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chats"] });
      setRenamingChatId(null);
    },
  });

  if (isMeetingsSection) {
    const scope = searchParams.get("scope") || "my";
    const source = searchParams.get("source") || "";
    const favorites = searchParams.get("favorites") === "true";
    const activeChannelId = searchParams.get("channelId");

    const isUploads = source === "upload";
    const isFavorites = favorites;
    const isMy = !isUploads && !isFavorites && !activeChannelId && scope === "my";
    const isAll = !isUploads && !isFavorites && !activeChannelId && scope === "all";

    const itemClass = (active: boolean) =>
      `flex items-center justify-between rounded-lg px-3 py-2 text-[15px] font-medium transition ${
        active
          ? "bg-[#211B3D] text-[#C4B5FD]"
          : "text-[#A3A3A3] hover:bg-[#191919] hover:text-[#F5F5F5]"
      }`;

    return (
      <aside className="flex h-full w-[260px] shrink-0 flex-col border-r border-[#1F1F1F] bg-[#101010] p-3 lg:w-[295px]">
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#858585]" />
          <input
            type="text"
            value={channelSearch}
            onChange={(e) => setChannelSearch(e.target.value)}
            placeholder="Search channels"
            className="w-full rounded-lg border border-[#262626] bg-[#181818] py-2 pl-8 pr-3 text-[13px] text-[#F5F5F5] placeholder-[#858585] focus:border-[#713BEB] focus:outline-none"
          />
        </div>

        <nav className="space-y-0.5">
          <Link
            href="/meetings?scope=my"
            onClick={onNavigate}
            className={itemClass(isMy)}
          >
            <span className="flex items-center gap-2.5">
              <Hash className="h-4 w-4" />
              My Meetings
            </span>
          </Link>

          <Link
            href="/meetings?scope=all"
            onClick={onNavigate}
            className={itemClass(isAll)}
          >
            <span className="flex items-center gap-2.5">
              <FolderOpen className="h-4 w-4" />
              All Meetings
            </span>
          </Link>

          <Link
            href="/meetings?favorites=true&scope=all"
            onClick={onNavigate}
            className={itemClass(isFavorites)}
          >
            <span className="flex items-center gap-2.5">
              <Star className="h-4 w-4" />
              Favorites
            </span>
          </Link>

          <button
            type="button"
            onClick={() => openComingSoon("Voice Agent Meetings")}
            className={`${itemClass(false)} w-full text-left`}
          >
            <span className="flex items-center gap-2.5">
              <Bot className="h-4 w-4" />
              Voice Agent Meetings
            </span>
          </button>

          <Link
            href="/meetings?source=upload&scope=all"
            onClick={onNavigate}
            className={itemClass(isUploads)}
          >
            <span className="flex items-center gap-2.5">
              <Upload className="h-4 w-4" />
              Uploads
            </span>
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
              NEW
            </span>
          </Link>
        </nav>

        <div className="my-4 h-px bg-[#1F1F1F]" />

        <div className="flex min-h-0 flex-1 flex-col">
          <div className="mb-2 flex items-center justify-between px-2">
            <p className="text-[13px] font-medium text-[#A3A3A3]">
              All channels
            </p>
            <button
              type="button"
              onClick={() => openChannelModal(null)}
              title="Create channel"
              className="rounded p-1 text-[#858585] hover:bg-[#1E1E1E] hover:text-[#F5F5F5]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {channels.length === 0 ? (
            <div className="mt-6 flex flex-col items-center px-4 text-center">
              <Hash className="mb-2 h-5 w-5 text-[#A78BFA]" />
              <p className="text-[13px] leading-relaxed text-[#858585]">
                Create channels to organize your conversations
              </p>
              <button
                type="button"
                onClick={() => openChannelModal(null)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-3 py-1.5 text-[13px] font-medium text-[#F5F5F5] transition hover:bg-[#242424]"
              >
                <Plus className="h-3.5 w-3.5" />
                Channel
              </button>
            </div>
          ) : (
            <div className="flex-1 space-y-0.5 overflow-y-auto">
              {channels.map((ch) => {
                const isChActive = activeChannelId === String(ch.id);
                return (
                  <div
                    key={ch.id}
                    className={`group flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[14px] transition ${
                      isChActive
                        ? "bg-[#211B3D] text-[#C4B5FD]"
                        : "text-[#A3A3A3] hover:bg-[#191919] hover:text-[#F5F5F5]"
                    }`}
                  >
                    <Link
                      href={`/meetings?channelId=${ch.id}&scope=all`}
                      onClick={onNavigate}
                      className="flex min-w-0 flex-1 items-center gap-2"
                    >
                      <span
                        style={{ backgroundColor: ch.color }}
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                      />
                      <span className="truncate">{ch.name}</span>
                    </Link>

                    <div className="flex shrink-0 items-center gap-1">
                      <span className="text-[11px] text-[#858585] group-hover:hidden">
                        {ch.meeting_count}
                      </span>
                      <button
                        type="button"
                        onClick={() => openChannelModal(ch)}
                        className="hidden rounded p-0.5 text-[#858585] hover:text-white group-hover:inline-flex"
                        aria-label={`Edit ${ch.name}`}
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteChannel.mutate(ch.id)}
                        className="hidden rounded p-0.5 text-[#858585] hover:text-red-400 group-hover:inline-flex"
                        aria-label={`Delete ${ch.name}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    );
  }

  // Home / Daily Brief / Meeting Prep / Task Manager / Analytics secondary sidebar
  const activeChatId = searchParams.get("chatId");

  const homeItemClass = (active: boolean) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-[15px] font-medium transition ${
      active
        ? "bg-[#242424] text-[#F5F5F5]"
        : "text-[#A3A3A3] hover:bg-[#191919] hover:text-[#F5F5F5]"
    }`;

  return (
    <aside className="flex h-full w-[250px] shrink-0 flex-col justify-between border-r border-[#1F1F1F] bg-[#101010] p-3 lg:w-[285px]">
      <div className="flex min-h-0 flex-1 flex-col">
        <nav className="shrink-0 space-y-0.5">
          <Link
            href="/"
            onClick={onNavigate}
            className={homeItemClass(pathname === "/" && !activeChatId)}
          >
            <Plus className="h-4 w-4" />
            New Chat
          </Link>

          <Link
            href="/daily-brief"
            onClick={onNavigate}
            className={homeItemClass(pathname.startsWith("/daily-brief"))}
          >
            <Rss className="h-4 w-4" />
            Daily Brief
          </Link>

          <Link
            href="/meeting-prep"
            onClick={onNavigate}
            className={homeItemClass(pathname.startsWith("/meeting-prep"))}
          >
            <CalendarCheck className="h-4 w-4" />
            Meeting Prep
          </Link>

          <button
            type="button"
            onClick={() => openComingSoon("Fireflies Scheduler")}
            className={`${homeItemClass(false)} w-full text-left`}
          >
            <CalendarClock className="h-4 w-4" />
            Scheduler
          </button>

          <Link
            href="/tasks"
            onClick={onNavigate}
            className={homeItemClass(pathname.startsWith("/tasks"))}
          >
            <ListTodo className="h-4 w-4" />
            Task Manager
          </Link>

          <button
            type="button"
            onClick={() => openComingSoon("Email Assistant")}
            className={`${homeItemClass(false)} w-full text-left`}
          >
            <Mail className="h-4 w-4 text-rose-400" />
            Email Assistant
          </button>

          <button
            type="button"
            onClick={() => openComingSoon("Slack Assistant")}
            className={`${homeItemClass(false)} w-full text-left`}
          >
            <MessageSquare className="h-4 w-4 text-sky-400" />
            Slack Assistant
          </button>
        </nav>

        <div className="mt-5 flex min-h-0 flex-1 flex-col px-2">
          <p className="mb-2 text-[13px] font-medium text-[#A3A3A3]">Chats</p>
          {chats.length === 0 ? (
            <p className="text-[13px] text-[#6B6B6B]">No chats yet</p>
          ) : (
            <div className="flex-1 space-y-0.5 overflow-y-auto">
              {chats.map((chat) => {
                const isActive = activeChatId === String(chat.id);
                return (
                  <div
                    key={chat.id}
                    className={`group flex items-center justify-between rounded-lg px-2 py-1.5 text-[13px] transition ${
                      isActive
                        ? "bg-[#211B3D] text-[#C4B5FD]"
                        : "text-[#A3A3A3] hover:bg-[#191919] hover:text-[#F5F5F5]"
                    }`}
                  >
                    {renamingChatId === chat.id ? (
                      <div className="flex w-full items-center gap-1">
                        <input
                          type="text"
                          value={renameText}
                          onChange={(e) => setRenameText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && renameText.trim()) {
                              renameChat.mutate({
                                id: chat.id,
                                title: renameText.trim(),
                              });
                            }
                          }}
                          className="min-w-0 flex-1 rounded bg-[#242424] px-1.5 py-0.5 text-xs text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (renameText.trim()) {
                              renameChat.mutate({
                                id: chat.id,
                                title: renameText.trim(),
                              });
                            }
                          }}
                          className="text-emerald-400"
                        >
                          <Check className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingChatId(null)}
                          className="text-[#858585]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <Link
                          href={`/?chatId=${chat.id}`}
                          onClick={onNavigate}
                          className="min-w-0 flex-1 truncate"
                        >
                          {chat.title}
                        </Link>
                        <div className="hidden shrink-0 items-center gap-1 group-hover:flex">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingChatId(chat.id);
                              setRenameText(chat.title);
                            }}
                            aria-label="Rename chat"
                            className="p-0.5 text-[#858585] hover:text-white"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteChat.mutate(chat.id)}
                            aria-label="Delete chat"
                            className="p-0.5 text-[#858585] hover:text-red-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 border-t border-[#1F1F1F] pt-2">
        <Link
          href="/integrations"
          onClick={onNavigate}
          className={homeItemClass(pathname.startsWith("/integrations"))}
        >
          <Layers className="h-4 w-4" />
          Connectors
        </Link>
        <Link
          href="/tasks"
          onClick={onNavigate}
          className="mt-0.5 flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] text-[#858585] hover:text-[#F5F5F5]"
        >
          <CheckSquare className="h-3.5 w-3.5" />
          Action Items
        </Link>
      </div>
    </aside>
  );
}
