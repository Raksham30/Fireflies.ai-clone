"use client";

import { useCurrentUser } from "@/hooks/use-current-user";
import { getInitials } from "@/lib/utils";
import { useUIModals, type ThemeMode } from "@/providers/app-providers";
import { Monitor, Moon, Sun } from "lucide-react";

export default function SettingsPage() {
  const { data: user, isLoading } = useCurrentUser();
  const { openComingSoon, theme, setTheme } = useUIModals();

  const fullName = user?.name ?? "Raksham Sharma";
  const initials = getInitials(fullName);

  const themeOptions: { value: ThemeMode; label: string; icon: typeof Moon }[] = [
    { value: "dark", label: "Dark", icon: Moon },
    { value: "light", label: "Light", icon: Sun },
    { value: "system", label: "System", icon: Monitor },
  ];

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <h2 className="text-[24px] font-semibold tracking-tight text-[#F5F5F5]">
            Workspace & Account Settings
          </h2>
          <p className="mt-1 text-[15px] text-[#858585]">
            Manage your workspace and account preferences.
          </p>
        </div>

        {/* Profile */}
        <div className="rounded-xl border border-[#262626] bg-[#1B1B1B] p-5">
          <div className="flex items-center gap-4 border-b border-[#262626] pb-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#6366F1] text-base font-semibold text-white">
              {initials}
            </div>
            <div>
              <h3 className="text-[18px] font-semibold text-[#F5F5F5]">
                {fullName}
              </h3>
              <p className="text-[14px] text-[#858585]">
                {user?.email ?? "raksham@technova.com"}
              </p>
            </div>
          </div>

          {isLoading ? (
            <p className="mt-4 text-[14px] text-[#858585]">Loading profile...</p>
          ) : (
            <dl className="mt-4 grid grid-cols-1 gap-4 text-[14px] sm:grid-cols-2">
              <div>
                <dt className="text-[#858585]">Full Name</dt>
                <dd className="mt-1 font-medium text-[#F5F5F5]">{fullName}</dd>
              </div>
              <div>
                <dt className="text-[#858585]">Email</dt>
                <dd className="mt-1 font-medium text-[#F5F5F5]">
                  {user?.email ?? "raksham@technova.com"}
                </dd>
              </div>
              <div>
                <dt className="text-[#858585]">Workspace</dt>
                <dd className="mt-1 font-medium text-[#F5F5F5]">
                  {user?.workspace_name ?? "TechNova"}
                </dd>
              </div>
              <div>
                <dt className="text-[#858585]">Role</dt>
                <dd className="mt-1 capitalize font-medium text-[#F5F5F5]">
                  {user?.role ?? "admin"}
                </dd>
              </div>
            </dl>
          )}
        </div>

        {/* Account Preferences & Theme */}
        <div className="rounded-xl border border-[#262626] bg-[#1B1B1B] p-5">
          <h3 className="text-[18px] font-semibold text-[#F5F5F5]">
            Account Preferences
          </h3>
          <p className="mt-1 text-[14px] text-[#858585]">
            Choose your appearance theme and workspace defaults.
          </p>

          <div className="mt-4 space-y-4">
            <div>
              <p className="mb-2 text-[13px] font-medium text-[#858585]">
                Appearance Theme
              </p>
              <div className="inline-flex rounded-lg border border-[#2A2A2A] bg-[#161616] p-1">
                {themeOptions.map((opt) => {
                  const Icon = opt.icon;
                  const active = theme === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTheme(opt.value)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-[13px] font-medium transition ${
                        active
                          ? "bg-[#211B3D] text-[#C4B5FD]"
                          : "text-[#A3A3A3] hover:text-[#F5F5F5]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[#262626] pt-4 text-[14px] sm:grid-cols-2">
              <div>
                <p className="text-[#858585]">Transcript Language</p>
                <p className="mt-1 font-medium text-[#F5F5F5]">English (US)</p>
              </div>
              <div>
                <p className="text-[#858585]">Default Visibility</p>
                <p className="mt-1 font-medium text-[#F5F5F5]">Private</p>
              </div>
            </div>
          </div>
        </div>

        {/* Organization & Billing */}
        <div className="rounded-xl border border-[#262626] bg-[#1B1B1B] p-5">
          <h3 className="text-[18px] font-semibold text-[#F5F5F5]">
            Organization & Team
          </h3>
          <p className="mt-1 text-[14px] text-[#858585]">
            Manage {user?.workspace_name ?? "TechNova"} subscription plan and team members.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => openComingSoon("Subscription & Billing")}
              className="rounded-lg border border-[#2A2A2A] bg-[#242424] px-4 py-2 text-[14px] font-medium text-[#F5F5F5] transition hover:bg-[#2E2E2E]"
            >
              Manage Billing
            </button>
            <button
              type="button"
              onClick={() => openComingSoon("Invite Team Members")}
              className="rounded-lg border border-[#2A2A2A] bg-[#242424] px-4 py-2 text-[14px] font-medium text-[#F5F5F5] transition hover:bg-[#2E2E2E]"
            >
              Manage Members
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
