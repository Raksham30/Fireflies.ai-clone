"use client";

import { getInitials } from "@/lib/utils";
import type { Participant } from "@/types/api";

const AVATAR_COLORS = [
  "bg-violet-600 text-white",
  "bg-sky-600 text-white",
  "bg-emerald-600 text-white",
  "bg-amber-600 text-white",
  "bg-rose-600 text-white",
];

function colorForName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function AvatarGroup({
  participants,
  maxVisible = 3,
}: {
  participants: Participant[];
  maxVisible?: number;
}) {
  const visible = participants.slice(0, maxVisible);
  const extra = participants.length - visible.length;

  return (
    <div className="flex items-center -space-x-1.5">
      {visible.map((p) => (
        <div
          key={p.id}
          title={p.name}
          className={`flex h-6 w-6 items-center justify-center rounded-full ring-2 ring-[#161616] text-[10px] font-semibold tracking-tight ${colorForName(
            p.name
          )}`}
        >
          {getInitials(p.name)}
        </div>
      ))}
      {extra > 0 && (
        <div
          title={participants
            .slice(maxVisible)
            .map((p) => p.name)
            .join(", ")}
          className="flex h-6 w-6 items-center justify-center rounded-full bg-[#242424] ring-2 ring-[#161616] text-[10px] font-medium text-[#A3A3A3]"
        >
          +{extra}
        </div>
      )}
    </div>
  );
}
