"use client";

import { Wrench } from "lucide-react";
import { useUIModals } from "@/providers/app-providers";

function BrandIcon({ id }: { id: string }) {
  switch (id) {
    case "gcal":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <rect x="3" y="4" width="18" height="17" rx="3" fill="#4285F4" fillOpacity="0.2" stroke="#60A5FA" strokeWidth="1.6" />
          <path d="M8 2v4M16 2v4M3 9h18" stroke="#60A5FA" strokeWidth="1.6" strokeLinecap="round" />
          <text x="12" y="17" textAnchor="middle" fill="#93C5FD" fontSize="7" fontWeight="700">31</text>
        </svg>
      );
    case "zoom":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-[#2D8CFF] fill-current" aria-hidden="true">
          <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h7A2.5 2.5 0 0 1 16 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 4 17.5v-11Zm13.5 3.1 3.7-2.4a.8.8 0 0 1 1.3.65v8.3a.8.8 0 0 1-1.3.65l-3.7-2.4V9.6Z" />
        </svg>
      );
    case "meet":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-emerald-400 fill-current" aria-hidden="true">
          <path d="M4 7a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Zm14.2 2.2 3.3-2.5A.9.9 0 0 1 23 7.4v9.2a.9.9 0 0 1-1.5.7l-3.3-2.5V9.2Z" />
        </svg>
      );
    case "teams":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-[#8B8FF8] fill-current" aria-hidden="true">
          <path d="M15.5 7.5a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5ZM19 9h-5a1.5 1.5 0 0 0-1.5 1.5v5a3.5 3.5 0 0 0 7 0v-5A1.5 1.5 0 0 0 19 9ZM9.5 8A2.5 2.5 0 1 0 9.5 3a2.5 2.5 0 0 0 0 5ZM4 10.5A1.5 1.5 0 0 1 5.5 9h6a1.5 1.5 0 0 1 1.5 1.5v5.25a4.5 4.5 0 0 1-9 0V10.5Z" />
        </svg>
      );
    case "gmail":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11Z" fill="#EF4444" fillOpacity="0.18" stroke="#F87171" strokeWidth="1.5" />
          <path d="m4 7 8 5.5L20 7" stroke="#F87171" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
    case "slack":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path d="M6 15a1.5 1.5 0 1 1 0-3h1.5v1.5A1.5 1.5 0 0 1 6 15Zm3 0v-4.5a1.5 1.5 0 1 1 3 0V15a1.5 1.5 0 1 1-3 0Z" fill="#38BDF8" />
          <path d="M9 6a1.5 1.5 0 1 1 3 0v1.5H10.5A1.5 1.5 0 0 1 9 6Zm0 3h4.5a1.5 1.5 0 1 1 0 3H9a1.5 1.5 0 1 1 0-3Z" fill="#34D399" />
          <path d="M18 9a1.5 1.5 0 1 1 0 3h-1.5V10.5A1.5 1.5 0 0 1 18 9Zm-3 0v4.5a1.5 1.5 0 1 1-3 0V9a1.5 1.5 0 1 1 3 0Z" fill="#FBBF24" />
          <path d="M15 18a1.5 1.5 0 1 1-3 0v-1.5h1.5A1.5 1.5 0 0 1 15 18Zm0-3h-4.5a1.5 1.5 0 1 1 0-3H15a1.5 1.5 0 1 1 0 3Z" fill="#FB7185" />
        </svg>
      );
    default:
      return <Wrench className="h-5 w-5 text-violet-400" />;
  }
}

const INTEGRATIONS = [
  {
    id: "gcal",
    name: "Google Calendar",
    description: "Automatically detect upcoming meetings and attach Fred to take notes.",
  },
  {
    id: "zoom",
    name: "Zoom",
    description: "Capture and transcribe every Zoom call with speaker attribution.",
  },
  {
    id: "meet",
    name: "Google Meet",
    description: "Join Google Meet sessions and generate instant summaries and tasks.",
  },
  {
    id: "teams",
    name: "Microsoft Teams",
    description: "Sync Teams recordings, chapters, and follow-up action items.",
  },
  {
    id: "gmail",
    name: "Gmail",
    description: "Draft personalized follow-up emails directly from meeting recaps.",
  },
  {
    id: "slack",
    name: "Slack",
    description: "Post meeting highlights and assigned tasks to team Slack channels.",
  },
  {
    id: "crm",
    name: "CRM & Project Tools",
    description: "Sync action items with Jira, Linear, Asana, and HubSpot.",
  },
];

export default function IntegrationsPage() {
  const { openComingSoon } = useUIModals();

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-4xl">
        <h2 className="text-[24px] font-semibold tracking-tight text-[#F5F5F5]">
          Integrations & Connectors
        </h2>
        <p className="mt-1 text-[15px] text-[#858585]">
          Connect calendars, video conferencing, and collaboration apps to streamline your meeting workflow.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {INTEGRATIONS.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-xl border border-[#262626] bg-[#1B1B1B] p-4"
            >
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#242424]">
                    <BrandIcon id={item.id} />
                  </div>
                  <span className="rounded-full border border-[#2E2E2E] bg-[#242424] px-2.5 py-0.5 text-[11px] font-medium text-[#A3A3A3]">
                    Coming Soon
                  </span>
                </div>
                <h3 className="text-[16px] font-medium text-[#F5F5F5]">
                  {item.name}
                </h3>
                <p className="mt-1 text-[14px] leading-relaxed text-[#858585]">
                  {item.description}
                </p>
              </div>

              <button
                type="button"
                onClick={() => openComingSoon(item.name)}
                className="mt-4 w-full rounded-lg border border-[#2A2A2A] bg-[#242424] py-2 text-[14px] font-medium text-[#F5F5F5] transition hover:bg-[#2E2E2E]"
              >
                Connect
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
