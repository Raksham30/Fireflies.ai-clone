"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import {
  Bell,
  ChevronDown,
  FileText,
  Menu,
  Mic,
  Radio,
  Search,
  Upload,
  Video,
} from "lucide-react";
import { useUIModals } from "@/providers/app-providers";

function getPageTitle(pathname: string): string {
  if (pathname.startsWith("/meetings/")) return "Meeting Recap";
  if (pathname.startsWith("/meetings")) return "Meetings";
  if (pathname.startsWith("/tasks")) return "Task Manager";
  if (pathname.startsWith("/analytics")) return "Workspace Analytics";
  if (pathname.startsWith("/integrations")) return "Integrations";
  if (pathname.startsWith("/settings")) return "Settings";
  return "";
}

export function TopNavbar({
  onToggleMobileNav,
}: {
  onToggleMobileNav: () => void;
}) {
  const pathname = usePathname();
  const { openCapture, openComingSoon, openGlobalSearch } = useUIModals();
  const [captureMenuOpen, setCaptureMenuOpen] = useState(false);

  const title = getPageTitle(pathname);

  return (
    <header className="flex h-[58px] shrink-0 items-center justify-between border-b border-[#1F1F1F] bg-[#131313] px-4 md:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleMobileNav}
          className="rounded-lg p-2 text-[#A3A3A3] hover:bg-[#1B1B1B] hover:text-[#F5F5F5] md:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        {title && (
          <h1 className="text-[18px] font-semibold tracking-tight text-[#F5F5F5]">
            {title}
          </h1>
        )}
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={openGlobalSearch}
          title="Search meetings (Ctrl+K)"
          className="inline-flex items-center gap-2 rounded-lg border border-[#262626] bg-[#181818] px-2.5 py-1.5 text-xs text-[#A3A3A3] transition hover:border-[#3A3A3A] hover:text-[#F5F5F5]"
          aria-label="Global Search"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Search</span>
          <kbd className="hidden rounded bg-[#242424] px-1.5 py-0.5 text-[10px] text-[#858585] lg:inline">
            Ctrl K
          </kbd>
        </button>

        <div className="hidden items-center gap-2 text-[13px] sm:flex">
          <span className="flex h-5 w-5 items-center justify-center rounded bg-emerald-500/20 text-[11px] font-semibold text-emerald-400">
            3
          </span>
          <span className="text-[#A3A3A3]">Free meetings</span>
        </div>

        <button
          type="button"
          onClick={() => openComingSoon("Workspace Upgrade & Billing")}
          className="hidden rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[13px] font-medium text-emerald-400 transition hover:bg-emerald-500/20 sm:inline-flex"
        >
          Upgrade
        </button>

        <div className="hidden h-4 w-px bg-[#2A2A2A] sm:block" />

        <button
          type="button"
          onClick={() => openComingSoon("Notifications")}
          title="Notifications"
          className="relative rounded-lg p-2 text-[#A3A3A3] transition hover:bg-[#1B1B1B] hover:text-[#F5F5F5]"
          aria-label="Notifications"
        >
          <Bell className="h-4 w-4" />
          <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-red-500" />
        </button>

        {/* Purple Capture Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setCaptureMenuOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#713BEB] px-3.5 py-1.5 text-sm font-medium text-white transition hover:bg-[#814FF4]"
          >
            <Video className="h-4 w-4" />
            <span>Capture</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-80" />
          </button>

          {captureMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setCaptureMenuOpen(false)}
              />
              <div className="absolute right-0 top-11 z-50 w-60 rounded-xl border border-[#2A2A2A] bg-[#1B1B1B] p-1.5 shadow-2xl">
                <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#858585]">
                  Add a meeting
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCaptureMenuOpen(false);
                    openCapture("upload");
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[14px] text-[#F5F5F5] hover:bg-[#242424]"
                >
                  <Upload className="h-4 w-4 text-[#A78BFA]" />
                  Upload transcript
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCaptureMenuOpen(false);
                    openCapture("paste");
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[14px] text-[#F5F5F5] hover:bg-[#242424]"
                >
                  <FileText className="h-4 w-4 text-[#A78BFA]" />
                  Paste transcript
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCaptureMenuOpen(false);
                    openCapture("manual");
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[14px] text-[#F5F5F5] hover:bg-[#242424]"
                >
                  <Video className="h-4 w-4 text-[#A78BFA]" />
                  Create manually
                </button>

                <div className="my-1.5 h-px bg-[#2A2A2A]" />
                <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#858585]">
                  Coming soon
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setCaptureMenuOpen(false);
                    openComingSoon("Join Live Meeting Bot");
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[14px] text-[#A3A3A3] hover:bg-[#242424]"
                >
                  <Radio className="h-4 w-4" />
                  Join live meeting
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCaptureMenuOpen(false);
                    openComingSoon("Live Browser Recording");
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[14px] text-[#A3A3A3] hover:bg-[#242424]"
                >
                  <Mic className="h-4 w-4" />
                  Record meeting
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
