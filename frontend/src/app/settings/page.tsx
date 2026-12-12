"use client";

import { useCurrentUser } from "@/hooks/use-current-user";
import { getInitials } from "@/lib/utils";
import { useUIModals } from "@/providers/app-providers";

export default function SettingsPage() {
  const { data: user, isLoading } = useCurrentUser();
  const { openComingSoon } = useUIModals();

  const fullName = user?.name ?? "Raksham Sharma";
  const initials = getInitials(fullName);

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

        {/* Account Preferences */}
        <div className="rounded-xl border border-[#262626] bg-[#1B1B1B] p-5">
          <h3 className="text-[18px] font-semibold text-[#F5F5F5]">
            Account Preferences
          </h3>
          <p className="mt-1 text-[14px] text-[#858585]">
            Default meeting visibility, language, and notification settings.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-4 text-[14px] sm:grid-cols-2">
            <div>
              <p className="text-[#858585]">Interface Theme</p>
              <p className="mt-1 font-medium text-[#F5F5F5]">Dark Mode</p>
            </div>
            <div>
              <p className="text-[#858585]">Transcript Language</p>
              <p className="mt-1 font-medium text-[#F5F5F5]">English (US)</p>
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
