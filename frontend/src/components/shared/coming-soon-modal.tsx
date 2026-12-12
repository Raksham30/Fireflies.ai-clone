"use client";

import { Sparkles, X } from "lucide-react";
import { useUIModals } from "@/providers/app-providers";

export function ComingSoonModal() {
  const { comingSoonFeature, closeComingSoon } = useUIModals();

  if (!comingSoonFeature) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="coming-soon-title"
      onClick={closeComingSoon}
    >
      <div
        className="w-full max-w-md rounded-xl border border-[#2A2A2A] bg-[#1B1B1B] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#211B3D] text-[#A78BFA]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="coming-soon-title"
                className="text-base font-semibold text-[#F5F5F5]"
              >
                {comingSoonFeature}
              </h2>
              <p className="text-[13px] text-[#858585]">Coming soon</p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeComingSoon}
            className="rounded-md p-1 text-[#858585] transition hover:bg-[#242424] hover:text-[#F5F5F5]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-[15px] leading-relaxed text-[#A3A3A3]">
          <span className="font-medium text-[#F5F5F5]">{comingSoonFeature}</span>{" "}
          is not connected in this workspace yet. Live external integrations,
          automated meeting bots, and interactive AI assistant responses will be
          available in an upcoming update.
        </p>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={closeComingSoon}
            className="rounded-lg bg-[#713BEB] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#814FF4]"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
