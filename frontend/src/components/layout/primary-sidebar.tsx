"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart2,
  Bot,
  Calendar,
  Download,
  HelpCircle,
  Home,
  Layers,
  Settings,
  Sparkles,
  UserPlus,
  Video,
  Zap,
} from "lucide-react";
import { useCurrentUser } from "@/hooks/use-current-user";
import { getInitials } from "@/lib/utils";
import { useUIModals } from "@/providers/app-providers";

export function PrimarySidebar() {
  const pathname = usePathname();
  const { data: user } = useCurrentUser();
  const { openComingSoon } = useUIModals();
  const [profileOpen, setProfileOpen] = useState(false);

  const isHomeActive =
    pathname === "/" ||
    pathname.startsWith("/daily-brief") ||
    pathname.startsWith("/meeting-prep") ||
    pathname.startsWith("/tasks");
  const isMeetingsActive = pathname.startsWith("/meetings");
  const isAnalyticsActive = pathname.startsWith("/analytics");
  const isIntegrationsActive = pathname.startsWith("/integrations");
  const isSettingsActive = pathname.startsWith("/settings");

  const initials = user ? getInitials(user.name).slice(0, 1) : "R";

  const navBtnClass = (active: boolean) =>
    `group relative flex h-9 w-9 items-center justify-center rounded-lg transition ${
      active
        ? "bg-[#222222] text-[#F5F5F5]"
        : "text-[#858585] hover:bg-[#1A1A1A] hover:text-[#F5F5F5]"
    }`;

  return (
    <aside className="relative z-30 flex h-full w-[62px] shrink-0 flex-col items-center justify-between border-r border-[#1F1F1F] bg-[#0D0D0D] py-3">
      <div className="flex flex-col items-center gap-1.5">
        {/* Compact Workspace Avatar + Profile Dropdown */}
        <div className="relative mb-2">
          <button
            type="button"
            onClick={() => setProfileOpen((prev) => !prev)}
            title={user ? `${user.name} (${user.workspace_name})` : "TechNova"}
            className="flex h-7 w-7 items-center justify-center rounded-md bg-[#6366F1] text-xs font-bold text-white shadow-sm transition hover:opacity-90"
          >
            {initials}
          </button>

          {profileOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setProfileOpen(false)}
              />
              <div className="absolute left-10 top-0 z-50 w-64 rounded-xl border border-[#2A2A2A] bg-[#1B1B1B] p-3.5 shadow-2xl">
                <div className="border-b border-[#2A2A2A] pb-2.5">
                  <p className="text-sm font-semibold text-[#F5F5F5]">
                    {user?.name ?? "Raksham Sharma"}
                  </p>
                  <p className="text-[13px] text-[#858585]">
                    {user?.email ?? "raksham@technova.com"}
                  </p>
                  <span className="mt-1.5 inline-block rounded bg-[#211B3D] px-2 py-0.5 text-[11px] font-medium capitalize text-[#C4B5FD]">
                    {user?.workspace_name ?? "TechNova"} · {user?.role ?? "admin"}
                  </span>
                </div>
                <div className="mt-2 space-y-1">
                  <Link
                    href="/settings"
                    onClick={() => setProfileOpen(false)}
                    className="block rounded-lg px-2.5 py-1.5 text-[13px] text-[#A3A3A3] hover:bg-[#242424] hover:text-[#F5F5F5]"
                  >
                    Workspace & Account Settings
                  </Link>
                  <Link
                    href="/integrations"
                    onClick={() => setProfileOpen(false)}
                    className="block rounded-lg px-2.5 py-1.5 text-[13px] text-[#A3A3A3] hover:bg-[#242424] hover:text-[#F5F5F5]"
                  >
                    Integrations & Connectors
                  </Link>
                </div>
              </div>
            </>
          )}
        </div>

        <Link href="/" title="Home" className={navBtnClass(isHomeActive)}>
          <Home className="h-[18px] w-[18px]" />
        </Link>

        <Link
          href="/meetings"
          title="Meetings"
          className={navBtnClass(isMeetingsActive)}
        >
          <Video className="h-[18px] w-[18px]" />
        </Link>

        <button
          type="button"
          title="Calendar"
          onClick={() => openComingSoon("Calendar Sync")}
          className={navBtnClass(false)}
        >
          <Calendar className="h-[18px] w-[18px]" />
        </button>

        <button
          type="button"
          title="AI Apps"
          onClick={() => openComingSoon("AI Apps")}
          className={navBtnClass(false)}
        >
          <Sparkles className="h-[18px] w-[18px]" />
        </button>

        <div className="my-1.5 h-px w-5 bg-[#222222]" />

        <Link
          href="/analytics"
          title="Analytics"
          className={navBtnClass(isAnalyticsActive)}
        >
          <BarChart2 className="h-[18px] w-[18px]" />
        </Link>

        <button
          type="button"
          title="Voice Agents"
          onClick={() => openComingSoon("Voice Agents")}
          className={navBtnClass(false)}
        >
          <Bot className="h-[18px] w-[18px]" />
        </button>

        <div className="my-1.5 h-px w-5 bg-[#222222]" />

        <Link
          href="/integrations"
          title="Integrations"
          className={navBtnClass(isIntegrationsActive)}
        >
          <Zap className="h-[18px] w-[18px]" />
          <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-emerald-400" />
        </Link>
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          title="Invite Members"
          onClick={() => openComingSoon("Invite Team Members")}
          className={navBtnClass(false)}
        >
          <UserPlus className="h-[17px] w-[17px]" />
        </button>

        <button
          type="button"
          title="Downloads"
          onClick={() => openComingSoon("Desktop & Mobile Apps")}
          className={navBtnClass(false)}
        >
          <Download className="h-[17px] w-[17px]" />
        </button>

        <Link
          href="/integrations"
          title="Connectors"
          className={navBtnClass(isIntegrationsActive)}
        >
          <Layers className="h-[17px] w-[17px]" />
        </Link>

        <Link
          href="/settings"
          title="Settings"
          className={navBtnClass(isSettingsActive)}
        >
          <Settings className="h-[17px] w-[17px]" />
        </Link>

        <button
          type="button"
          title="Help"
          onClick={() => openComingSoon("Help & Documentation")}
          className={navBtnClass(false)}
        >
          <HelpCircle className="h-[17px] w-[17px]" />
        </button>
      </div>
    </aside>
  );
}
