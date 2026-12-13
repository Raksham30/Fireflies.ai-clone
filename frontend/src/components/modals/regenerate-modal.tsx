"use client";

import { useState } from "react";
import { RefreshCw, X } from "lucide-react";

interface RegenerateModalProps {
  open: boolean;
  isLoading: boolean;
  hasManualEdits?: boolean;
  onConfirm: (extractActionItems: boolean) => void;
  onCancel: () => void;
}

export function RegenerateModal({
  open,
  isLoading,
  hasManualEdits = false,
  onConfirm,
  onCancel,
}: RegenerateModalProps) {
  const [extractTasks, setExtractTasks] = useState(false);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="regenerate-title"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-xl border border-[#2A2A2A] bg-[#1B1B1B] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#211B3D] text-[#A78BFA]">
              <RefreshCw className="h-5 w-5" />
            </div>
            <h2
              id="regenerate-title"
              className="text-base font-semibold text-[#F5F5F5]"
            >
              Regenerate meeting notes?
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md p-1 text-[#858585] hover:bg-[#242424] hover:text-[#F5F5F5]"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-[14px] leading-relaxed text-[#A3A3A3]">
          Existing AI-generated notes, key points, decisions, and chapters will
          be refreshed from the transcript. Your manual and edited action items
          will always be preserved.
        </p>

        {hasManualEdits && (
          <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-[13px] text-amber-200">
            These notes contain manual edits. Regenerating may replace your
            changes.
          </div>
        )}

        <label className="mt-4 flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#262626] bg-[#161616] px-3 py-2.5 text-[14px] text-[#E5E5E5]">
          <input
            type="checkbox"
            checked={extractTasks}
            onChange={(e) => setExtractTasks(e.target.checked)}
            className="h-4 w-4 rounded border-[#3A3A3A] accent-[#713BEB]"
          />
          <span>Also extract additional action items</span>
        </label>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="rounded-lg border border-[#2A2A2A] bg-[#242424] px-3.5 py-2 text-sm font-medium text-[#F5F5F5] transition hover:bg-[#2E2E2E] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(extractTasks)}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#713BEB] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#814FF4] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            {hasManualEdits ? "Regenerate Notes" : "Regenerate"}
          </button>
        </div>
      </div>
    </div>
  );
}
