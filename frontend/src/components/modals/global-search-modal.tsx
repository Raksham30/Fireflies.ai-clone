"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, FileText, Loader2, Search, Trash2, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { organizationService } from "@/services/organization-service";
import { formatLocalDate, formatTimestamp } from "@/lib/utils";
import { useUIModals } from "@/providers/app-providers";
import type { SearchResultItem } from "@/types/api";

const HISTORY_KEY = "ff_recent_searches";

function HighlightSnippet({ snippet }: { snippet: string }) {
  const parts = snippet.split(/(<<.*?>>)/g);
  return (
    <>
      {parts.map((part, idx) =>
        part.startsWith("<<") && part.endsWith(">>") ? (
          <mark
            key={idx}
            className="rounded bg-[#713BEB]/40 px-0.5 font-medium text-white"
          >
            {part.slice(2, -2)}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

export function GlobalSearchModal() {
  const router = useRouter();
  const { globalSearchOpen, closeGlobalSearch } = useUIModals();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(HISTORY_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(query.trim());
      setSelectedIndex(0);
    }, 220);
    return () => clearTimeout(t);
  }, [query]);

  const { data, isFetching } = useQuery({
    queryKey: ["global-search", debounced],
    queryFn: () => organizationService.searchGlobal(debounced),
    enabled: globalSearchOpen && debounced.length > 0,
  });

  const items = data?.items ?? [];

  const saveRecent = (term: string) => {
    const cleaned = term.trim();
    if (!cleaned) return;
    const next = [cleaned, ...recentSearches.filter((r) => r !== cleaned)].slice(
      0,
      6
    );
    setRecentSearches(next);
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  };

  const openItem = (item: SearchResultItem) => {
    saveRecent(debounced || query);
    closeGlobalSearch();
    const params = new URLSearchParams();
    if (item.segment_id !== null) params.set("segment", String(item.segment_id));
    if (item.timestamp !== null) params.set("t", String(item.timestamp));
    const qs = params.toString();
    router.push(`/meetings/${item.meeting_id}${qs ? `?${qs}` : ""}`);
  };

  if (!globalSearchOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-16 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Global Search"
      onClick={closeGlobalSearch}
    >
      <div
        className="flex max-h-[75vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#2A2A2A] bg-[#1B1B1B] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            closeGlobalSearch();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setSelectedIndex((i) => Math.min(items.length - 1, i + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setSelectedIndex((i) => Math.max(0, i - 1));
          } else if (e.key === "Enter" && items[selectedIndex]) {
            e.preventDefault();
            openItem(items[selectedIndex]);
          }
        }}
      >
        <div className="flex items-center gap-3 border-b border-[#2A2A2A] px-4 py-3">
          <Search className="h-4 w-4 text-[#A78BFA]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search meetings, transcripts, decisions, action items, channels..."
            className="flex-1 bg-transparent text-[15px] text-[#F5F5F5] placeholder-[#858585] focus:outline-none"
          />
          {isFetching && (
            <Loader2 className="h-4 w-4 animate-spin text-[#A78BFA]" />
          )}
          <button
            type="button"
            onClick={closeGlobalSearch}
            className="rounded-md p-1 text-[#858585] hover:bg-[#242424] hover:text-[#F5F5F5]"
            aria-label="Close search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {!debounced ? (
            <div className="space-y-3 p-2">
              {recentSearches.length > 0 ? (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-medium text-[#858585]">
                      Recent searches
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setRecentSearches([]);
                        window.localStorage.removeItem(HISTORY_KEY);
                      }}
                      className="inline-flex items-center gap-1 text-xs text-[#858585] hover:text-[#F5F5F5]"
                    >
                      <Trash2 className="h-3 w-3" />
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setQuery(term)}
                        className="rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 py-1.5 text-xs text-[#E5E5E5] hover:border-[#713BEB]/60"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="py-6 text-center text-sm text-[#858585]">
                  Type to search across all accessible meetings, transcripts,
                  summaries, and tasks.
                </p>
              )}
            </div>
          ) : items.length === 0 && !isFetching ? (
            <p className="py-10 text-center text-sm text-[#858585]">
              No results found for &ldquo;{debounced}&rdquo;.
            </p>
          ) : (
            <div className="space-y-1">
              <p className="px-2 pb-1 text-xs text-[#858585]">
                {items.length} {items.length === 1 ? "result" : "results"}
              </p>
              {items.map((item, idx) => (
                <button
                  key={`${item.meeting_id}-${item.source_type}-${item.source_id ?? idx}`}
                  type="button"
                  onClick={() => openItem(item)}
                  className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    idx === selectedIndex
                      ? "bg-[#211B3D] text-white"
                      : "hover:bg-[#242424]"
                  }`}
                >
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#A78BFA]" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium text-[#F5F5F5]">
                        {item.meeting_title}
                      </span>
                      <span className="rounded bg-[#242424] px-1.5 py-0.5 text-[10px] font-medium uppercase text-[#A3A3A3]">
                        {item.source_type.replace("_", " ")}
                      </span>
                      {item.timestamp !== null && (
                        <span className="inline-flex items-center gap-1 rounded bg-[#211B3D] px-1.5 py-0.5 font-mono text-[11px] text-[#C4B5FD]">
                          <Clock className="h-3 w-3" />
                          {formatTimestamp(item.timestamp)}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-[#A3A3A3]">
                      {item.speaker_name && (
                        <span className="mr-1.5 font-medium text-[#D4D4D4]">
                          {item.speaker_name}:
                        </span>
                      )}
                      <HighlightSnippet snippet={item.snippet} />
                    </p>
                    <p className="mt-1 text-[11px] text-[#6B6B6B]">
                      {formatLocalDate(item.meeting_date)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#2A2A2A] bg-[#161616] px-4 py-2 text-[11px] text-[#858585]">
          <span>↑↓ Navigate · Enter Open · Esc Close</span>
          <span>Ctrl+K / Cmd+K</span>
        </div>
      </div>
    </div>
  );
}
