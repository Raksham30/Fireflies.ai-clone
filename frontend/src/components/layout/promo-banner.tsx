"use client";

import { useSyncExternalStore } from "react";
import { ArrowRight, X } from "lucide-react";
import { useUIModals } from "@/providers/app-providers";

const STORAGE_KEY = "ff_promo_banner_dismissed";
const BANNER_EVENT = "ff-promo-banner-change";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(BANNER_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(BANNER_EVENT, callback);
  };
}

function getSnapshot(): boolean {
  return window.localStorage.getItem(STORAGE_KEY) === "true";
}

function getServerSnapshot(): boolean {
  return true;
}

export function PromoBanner() {
  const dismissed = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );
  const { openComingSoon } = useUIModals();

  const handleDismiss = () => {
    window.localStorage.setItem(STORAGE_KEY, "true");
    window.dispatchEvent(new Event(BANNER_EVENT));
  };

  if (dismissed) return null;

  return (
    <div className="relative flex h-9 w-full shrink-0 items-center justify-center border-b border-[#2D234A] bg-gradient-to-r from-[#17122B] via-[#21183D] to-[#17122B] px-10 text-xs">
      <div className="flex items-center gap-2 truncate">
        <span className="truncate text-[#E5E5E5]">
          You are eligible for 7 days business plan free trial.
        </span>
        <button
          type="button"
          onClick={() => openComingSoon("Business Plan Free Trial")}
          className="inline-flex shrink-0 items-center gap-1 font-medium text-[#A78BFA] transition hover:text-[#C4B5FD]"
        >
          Start free trial
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss promotional banner"
        className="absolute right-3 rounded p-1 text-[#A3A3A3] transition hover:bg-white/10 hover:text-white"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
