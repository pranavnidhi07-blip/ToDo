import type { Metadata, Viewport } from "next";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "ToDo — Intelligent Productivity & Routine Platform",
  description:
    "One connected system for planning, tasks, routines, reminders, academic progress and everyday life.",
  manifest: "/manifest.webmanifest",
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
    <html lang="en" data-mode="day" data-profile="neutral">
      <body className="antialiased selection:bg-indigo-500/20">{children}</body>
    </html>
  );
}
