"use client";

import { Suspense, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { CaptureModal } from "@/components/modals/capture-modal";
import { ChannelModal } from "@/components/modals/channel-modal";
import { GlobalSearchModal } from "@/components/modals/global-search-modal";
import { ComingSoonModal } from "@/components/shared/coming-soon-modal";
import { PrimarySidebar } from "./primary-sidebar";
import { PromoBanner } from "./promo-banner";
import { SecondarySidebar } from "./secondary-sidebar";
import { TopNavbar } from "./top-navbar";

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#131313] text-[#F5F5F5]">
      <PromoBanner />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Primary + Secondary Sidebars */}
        <div className="hidden h-full shrink-0 md:flex">
          <Suspense fallback={<div className="w-[62px] bg-[#0D0D0D]" />}>
            <PrimarySidebar />
          </Suspense>
          <Suspense fallback={<div className="w-[240px] bg-[#101010]" />}>
            <SecondarySidebar />
          </Suspense>
        </div>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden">
            <div
              className="fixed inset-0 bg-black/70"
              onClick={() => setMobileNavOpen(false)}
            />
            <div className="relative z-10 flex h-full bg-[#101010]">
              <Suspense fallback={<div className="w-[62px] bg-[#0D0D0D]" />}>
                <PrimarySidebar />
              </Suspense>
              <Suspense fallback={<div className="w-[240px] bg-[#101010]" />}>
                <SecondarySidebar onNavigate={() => setMobileNavOpen(false)} />
              </Suspense>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="absolute right-2 top-2 rounded-md p-1.5 text-[#858585] hover:bg-[#242424] hover:text-white"
                aria-label="Close navigation"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <Suspense fallback={<div className="h-16 border-b border-[#222222] bg-[#131313]" />}>
            <TopNavbar onToggleMobileNav={() => setMobileNavOpen(true)} />
          </Suspense>
          <main className="min-h-0 flex-1 overflow-hidden">{children}</main>
        </div>
      </div>

      <CaptureModal />
      <ChannelModal />
      <GlobalSearchModal />
      <ComingSoonModal />
    </div>
  );
}
