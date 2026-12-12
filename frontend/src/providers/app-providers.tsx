"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, useContext, useState, type ReactNode } from "react";
import { Toaster } from "sonner";

interface UIModalContextValue {
  captureOpen: boolean;
  openCapture: (initialTab?: "upload" | "paste" | "manual") => void;
  closeCapture: () => void;
  captureInitialTab: "upload" | "paste" | "manual";
  comingSoonFeature: string | null;
  openComingSoon: (featureName: string) => void;
  closeComingSoon: () => void;
}

const UIModalContext = createContext<UIModalContextValue | null>(null);

export function useUIModals(): UIModalContextValue {
  const ctx = useContext(UIModalContext);
  if (!ctx) {
    throw new Error("useUIModals must be used inside AppProviders");
  }
  return ctx;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureInitialTab, setCaptureInitialTab] = useState<
    "upload" | "paste" | "manual"
  >("upload");
  const [comingSoonFeature, setComingSoonFeature] = useState<string | null>(
    null
  );

  const openCapture = (tab: "upload" | "paste" | "manual" = "upload") => {
    setCaptureInitialTab(tab);
    setCaptureOpen(true);
  };

  const closeCapture = () => setCaptureOpen(false);
  const openComingSoon = (featureName: string) =>
    setComingSoonFeature(featureName);
  const closeComingSoon = () => setComingSoonFeature(null);

  return (
    <QueryClientProvider client={queryClient}>
      <UIModalContext.Provider
        value={{
          captureOpen,
          openCapture,
          closeCapture,
          captureInitialTab,
          comingSoonFeature,
          openComingSoon,
          closeComingSoon,
        }}
      >
        {children}
        <Toaster
          theme="dark"
          position="bottom-right"
          toastOptions={{
            style: {
              background: "#1B1B1B",
              border: "1px solid #2A2A2A",
              color: "#F5F5F5",
            },
          }}
        />
      </UIModalContext.Provider>
    </QueryClientProvider>
  );
}
