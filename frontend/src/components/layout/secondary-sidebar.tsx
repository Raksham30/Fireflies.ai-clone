"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Bot,
  CalendarCheck,
  CalendarClock,
  CheckSquare,
  FolderOpen,
  Hash,
  Layers,
  ListTodo,
  Mail,
  MessageSquare,
  Plus,
  Rss,
  Search,
  Upload,
} from "lucide-react";
import { useUIModals } from "@/providers/app-providers";

export function SecondarySidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { openComingSoon } = useUIModals();

  const isMeetingsSection = pathname.startsWith("/meetings");

  if (isMeetingsSection) {
    const scope = searchParams.get("scope") || "my";
    const source = searchParams.get("source") || "";
    const isUploads = source === "upload";
    const isMy = !isUploads && scope === "my";
    const isAll = !isUploads && scope === "all";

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
            readOnly
            onClick={() => openComingSoon("Channel Search")}
            placeholder="Search channels"
            className="w-full cursor-pointer rounded-lg border border-[#262626] bg-[#181818] py-2 pl-8 pr-3 text-[13px] text-[#F5F5F5] placeholder-[#858585] focus:outline-none"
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

        <div className="flex flex-1 flex-col">
          <p className="px-2 text-[13px] font-medium text-[#A3A3A3]">
            All channels
          </p>
          <div className="mt-8 flex flex-col items-center px-4 text-center">
            <Hash className="mb-2 h-5 w-5 text-[#A78BFA]" />
            <p className="text-[13px] leading-relaxed text-[#858585]">
              Create channels to organize your conversations
            </p>
            <button
              type="button"
              onClick={() => openComingSoon("Meeting Channels")}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#2A2A2A] bg-[#1B1B1B] px-3 py-1.5 text-[13px] font-medium text-[#F5F5F5] transition hover:bg-[#242424]"
            >
              <Plus className="h-3.5 w-3.5" />
              Channel
            </button>
          </div>
        </div>
      </aside>
    );
  }

  // Home / Daily Brief / Meeting Prep / Task Manager secondary sidebar
  const homeItemClass = (active: boolean) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-[15px] font-medium transition ${
      active
        ? "bg-[#242424] text-[#F5F5F5]"
        : "text-[#A3A3A3] hover:bg-[#191919] hover:text-[#F5F5F5]"
    }`;

  return (
    <aside className="flex h-full w-[250px] shrink-0 flex-col justify-between border-r border-[#1F1F1F] bg-[#101010] p-3 lg:w-[285px]">
      <div>
        <nav className="space-y-0.5">
          <Link
            href="/"
            onClick={onNavigate}
            className={homeItemClass(pathname === "/")}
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

        <div className="mt-6 px-3">
          <p className="text-[13px] font-medium text-[#A3A3A3]">Chats</p>
          <p className="mt-2.5 text-[13px] text-[#6B6B6B]">No chats yet</p>
        </div>
      </div>

      <div className="border-t border-[#1F1F1F] pt-2">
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
