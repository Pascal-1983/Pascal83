import type { Metadata, Viewport } from "next";
import "./globals.css";
import { BackToTop } from "@/components/back-to-top";

export const metadata: Metadata = {
  title: { default: "PASCAL 83", template: "%s | PASCAL 83" },
  description: "Pantheerankave High School Alumni Association — SSLC Batch 1983",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "PASCAL 83" }
};

export const viewport: Viewport = { themeColor: "#102a43", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:`try{const saved=localStorage.getItem('pascal83-theme');const theme=saved||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.dataset.theme=theme}catch(e){}`}} /></head><body>{children}<BackToTop /></body></html>;
}
