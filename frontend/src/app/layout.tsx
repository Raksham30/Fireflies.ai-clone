import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { AppProviders } from "@/providers/app-providers";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = {
  title: "Fireflies.ai · TechNova Meeting Workspace",
  description:
    "AI-powered meeting transcription, summary, and action item workspace.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="h-full overflow-hidden bg-[#131313] font-sans text-[#F5F5F5]">
        <AppProviders>
          <AppShell>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  );
}
