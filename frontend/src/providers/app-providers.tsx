"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Toaster } from "sonner";
import type { Channel } from "@/types/api";

export type ThemeMode = "dark" | "light" | "system";

interface UIModalContextValue {
  captureOpen: boolean;
  openCapture: (initialTab?: "upload" | "paste" | "manual") => void;
  closeCapture: () => void;
  captureInitialTab: "upload" | "paste" | "manual";
  comingSoonFeature: string | null;
  openComingSoon: (featureName: string) => void;
  closeComingSoon: () => void;
  globalSearchOpen: boolean;
  openGlobalSearch: () => void;
  closeGlobalSearch: () => void;
  channelModalOpen: boolean;
  editingChannel: Channel | null;
  openChannelModal: (channel?: Channel | null) => void;
  closeChannelModal: () => void;
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
}

const UIModalContext = createContext<UIModalContextValue | null>(null);

export function useUIModals(): UIModalContextValue {
  const ctx = useContext(UIModalContext);
  if (!ctx) {
    throw new Error("useUIModals must be used inside AppProviders");
  }
  return ctx;
}

function applyThemeClass(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  let resolved: "dark" | "light" = "dark";
  if (mode === "light") {
    resolved = "light";
  } else if (mode === "system") {
    resolved = window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark";
  }
  root.classList.remove("dark", "light");
  root.classList.add(resolved);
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
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [channelModalOpen, setChannelModalOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<Channel | null>(null);
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof window === "undefined") return "dark";
    const saved = window.localStorage.getItem("ff_theme");
    return saved === "light" || saved === "system" || saved === "dark"
      ? saved
      : "dark";
  });

  useEffect(() => {
    applyThemeClass(theme);
    if (theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: light)");
      const listener = () => applyThemeClass("system");
      mq.addEventListener("change", listener);
      return () => mq.removeEventListener("change", listener);
    }
  }, [theme]);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
    window.localStorage.setItem("ff_theme", mode);
    applyThemeClass(mode);
  }, []);

  // Global Ctrl+K / Cmd+K shortcut for Global Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setGlobalSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const openCapture = (tab: "upload" | "paste" | "manual" = "upload") => {
    setCaptureInitialTab(tab);
    setCaptureOpen(true);
  };

  const closeCapture = () => setCaptureOpen(false);
  const openComingSoon = (featureName: string) =>
    setComingSoonFeature(featureName);
  const closeComingSoon = () => setComingSoonFeature(null);
  const openGlobalSearch = () => setGlobalSearchOpen(true);
  const closeGlobalSearch = () => setGlobalSearchOpen(false);
  const openChannelModal = (channel: Channel | null = null) => {
    setEditingChannel(channel);
    setChannelModalOpen(true);
  };
  const closeChannelModal = () => {
    setChannelModalOpen(false);
    setEditingChannel(null);
  };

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
          globalSearchOpen,
          openGlobalSearch,
          closeGlobalSearch,
          channelModalOpen,
          editingChannel,
          openChannelModal,
          closeChannelModal,
          theme,
          setTheme,
        }}
      >
        {children}
        <Toaster
          theme={theme === "light" ? "light" : "dark"}
          position="bottom-right"
          toastOptions={{
            style: {
              background: "var(--ff-bg-elevated)",
              border: "1px solid var(--ff-border)",
              color: "var(--ff-text-primary)",
            },
          }}
        />
      </UIModalContext.Provider>
    </QueryClientProvider>
  );
}
