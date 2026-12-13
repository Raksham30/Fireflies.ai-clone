"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart2, Calendar, CheckCircle2, Clock, Users } from "lucide-react";
import { analyticsService } from "@/services/analytics-service";
import { formatDurationCompact } from "@/lib/utils";

export default function WorkspaceAnalyticsPage() {
  const [range, setRange] = useState<"7d" | "30d" | "all">("all");

  const { data, isLoading, isError } = useQuery({
    queryKey: ["analytics", "workspace", range],
    queryFn: () => analyticsService.getWorkspaceAnalytics(range),
  });

  const maxDayCount = Math.max(
    1,
    ...(data?.meetings_by_day.map((d) => d.count) ?? [1])
  );

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-[24px] font-semibold tracking-tight text-[#F5F5F5]">
              Workspace Analytics
            </h2>
            <p className="mt-1 text-[14px] text-[#858585]">
              Real-time metrics calculated from your accessible TechNova meetings and tasks.
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-[#2A2A2A] bg-[#161616] p-1 text-xs">
            {(
              [
                ["7d", "Last 7 days"],
                ["30d", "Last 30 days"],
                ["all", "All time"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setRange(val)}
                className={`rounded-md px-3 py-1.5 font-medium transition ${
                  range === val
                    ? "bg-[#211B3D] text-[#C4B5FD]"
                    : "text-[#A3A3A3] hover:text-[#F5F5F5]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-xl border border-[#222222] bg-[#181818]"
              />
            ))}
          </div>
        ) : isError || !data ? (
          <div className="rounded-xl border border-red-500/20 bg-[#1B1B1B] p-6 text-center text-sm text-red-300">
            Could not load workspace analytics.
          </div>
        ) : (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#262626] bg-[#1B1B1B] p-4">
                <div className="flex items-center justify-between text-xs text-[#858585]">
                  <span>Accessible Meetings</span>
                  <Calendar className="h-4 w-4 text-[#A78BFA]" />
                </div>
                <p className="mt-2 text-2xl font-semibold text-[#F5F5F5]">
                  {data.total_meetings}
                </p>
                <p className="mt-1 text-xs text-[#858585]">
                  {data.meetings_this_week} in the last 7 days
                </p>
              </div>

              <div className="rounded-xl border border-[#262626] bg-[#1B1B1B] p-4">
                <div className="flex items-center justify-between text-xs text-[#858585]">
                  <span>Total Duration</span>
                  <Clock className="h-4 w-4 text-sky-400" />
                </div>
                <p className="mt-2 text-2xl font-semibold text-[#F5F5F5]">
                  {formatDurationCompact(data.total_duration_seconds)}
                </p>
                <p className="mt-1 text-xs text-[#858585]">
                  Avg {formatDurationCompact(data.average_duration_seconds)} / meeting
                </p>
              </div>

              <div className="rounded-xl border border-[#262626] bg-[#1B1B1B] p-4">
                <div className="flex items-center justify-between text-xs text-[#858585]">
                  <span>Task Completion</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                </div>
                <p className="mt-2 text-2xl font-semibold text-[#F5F5F5]">
                  {data.task_completion_rate}%
                </p>
                <p className="mt-1 text-xs text-[#858585]">
                  {data.completed_tasks} completed · {data.pending_tasks} pending
                </p>
              </div>

              <div className="rounded-xl border border-[#262626] bg-[#1B1B1B] p-4">
                <div className="flex items-center justify-between text-xs text-[#858585]">
                  <span>Active Participants</span>
                  <Users className="h-4 w-4 text-amber-400" />
                </div>
                <p className="mt-2 text-2xl font-semibold text-[#F5F5F5]">
                  {data.top_participants.length}
                </p>
                <p className="mt-1 text-xs text-[#858585]">
                  Top collaborators tracked
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Meetings by Day Chart */}
              <div className="rounded-xl border border-[#262626] bg-[#1B1B1B] p-5 lg:col-span-7">
                <div className="mb-4 flex items-center gap-2">
                  <BarChart2 className="h-4 w-4 text-[#A78BFA]" />
                  <h3 className="text-sm font-semibold text-[#F5F5F5]">
                    Meetings by Date
                  </h3>
                </div>
                {data.meetings_by_day.length === 0 ? (
                  <p className="py-10 text-center text-xs text-[#858585]">
                    No meetings in this time range.
                  </p>
                ) : (
                  <div className="flex h-44 items-end gap-2 pt-4">
                    {data.meetings_by_day.map((day) => (
                      <div
                        key={day.date}
                        className="flex flex-1 flex-col items-center gap-1.5"
                      >
                        <span className="text-[11px] font-medium text-[#A3A3A3]">
                          {day.count}
                        </span>
                        <div className="flex h-28 w-full items-end justify-center">
                          <div
                            style={{
                              height: `${Math.max(
                                12,
                                (day.count / maxDayCount) * 100
                              )}%`,
                            }}
                            className="w-full max-w-[32px] rounded-t-md bg-[#713BEB]"
                          />
                        </div>
                        <span className="text-[10px] text-[#858585]">
                          {day.date.slice(5)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Top Participants */}
              <div className="rounded-xl border border-[#262626] bg-[#1B1B1B] p-5 lg:col-span-5">
                <h3 className="mb-4 text-sm font-semibold text-[#F5F5F5]">
                  Most Frequent Participants
                </h3>
                {data.top_participants.length === 0 ? (
                  <p className="py-10 text-center text-xs text-[#858585]">
                    No participant data available.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {data.top_participants.map((p) => (
                      <div key={p.name} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#F5F5F5]">
                            {p.name}
                          </span>
                          <span className="text-[#858585]">
                            {p.meeting_count} meetings
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#242424]">
                          <div
                            style={{
                              width: `${Math.min(
                                100,
                                (p.meeting_count / Math.max(1, data.total_meetings)) * 100
                              )}%`,
                            }}
                            className="h-full rounded-full bg-[#713BEB]"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
