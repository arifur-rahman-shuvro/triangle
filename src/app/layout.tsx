import { ServiceWorker } from "@/components/pwa/ServiceWorker";
import type { Metadata, Viewport } from "next";
import "@fontsource-variable/noto-sans-bengali";
import "@fontsource-variable/inter";
import { PREFS_SCRIPT } from "@/components/Prefs";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ত্রিভুজ", template: "%s · ত্রিভুজ" },
  description: "SSC ও HSC শিক্ষার্থীদের জন্য সিলেবাসভিত্তিক MCQ অনুশীলন — বুঝি, অনুশীলন করি, আয়ত্ত করি।",
  applicationName: "ত্রিভুজ",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1020" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: PREFS_SCRIPT }} /></head>
      <body>{children}<ServiceWorker /></body>
    </html>
  );
}
