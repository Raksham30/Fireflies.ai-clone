"use client";

import { FileText, Video } from "lucide-react";

export function SourceBadge({ source }: { source: string }) {
  const normalized = source.toLowerCase();

  if (normalized === "upload") {
    return (
      <span
        title="Uploaded transcript"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#211B3D] text-[#A78BFA]"
      >
        <FileText className="h-4 w-4" />
      </span>
    );
  }

  if (normalized === "zoom") {
    return (
      <span
        title="Zoom"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2D8CFF]/15 text-[#2D8CFF]"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
          <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h7A2.5 2.5 0 0 1 16 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 4 17.5v-11Zm13.5 3.1 3.7-2.4a.8.8 0 0 1 1.3.65v8.3a.8.8 0 0 1-1.3.65l-3.7-2.4V9.6Z" />
        </svg>
      </span>
    );
  }

  if (normalized === "meet") {
    return (
      <span
        title="Google Meet"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
          <path d="M4 7a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Zm14.2 2.2 3.3-2.5A.9.9 0 0 1 23 7.4v9.2a.9.9 0 0 1-1.5.7l-3.3-2.5V9.2Z" />
        </svg>
      </span>
    );
  }

  if (normalized === "teams") {
    return (
      <span
        title="Microsoft Teams"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5B5FC7]/20 text-[#8B8FF8]"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
          <path d="M15.5 7.5a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5ZM19 9h-5a1.5 1.5 0 0 0-1.5 1.5v5a3.5 3.5 0 0 0 7 0v-5A1.5 1.5 0 0 0 19 9ZM9.5 8A2.5 2.5 0 1 0 9.5 3a2.5 2.5 0 0 0 0 5ZM4 10.5A1.5 1.5 0 0 1 5.5 9h6a1.5 1.5 0 0 1 1.5 1.5v5.25a4.5 4.5 0 0 1-9 0V10.5Z" />
        </svg>
      </span>
    );
  }

  return (
    <span
      title={source}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#242424] text-[#A3A3A3]"
    >
      <Video className="h-4 w-4" />
    </span>
  );
}
