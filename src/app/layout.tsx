import type { Metadata, Viewport } from "next";
import "@/styles/globals.css";
import { InstallApp } from "@/components/premium/InstallApp";
import { Scene } from "@/components/premium/Premium";

export const metadata: Metadata = {
  title: "ToDo — Intelligent Productivity & Routine Platform",
  description:
    "One connected system for planning, tasks, routines, reminders, academic progress and everyday life.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "ToDo" },
  icons: { apple: "/icons/icon-192.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#4f46e5",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-mode="day" suppressHydrationWarning>
      <body className="antialiased selection:bg-indigo-500/20"><Scene /><InstallApp />{children}</body>
    </html>
  );
}
