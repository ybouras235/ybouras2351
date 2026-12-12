import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import { AppShell } from "@/components/shell";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Project Hub",
  description: "Collaborative project & task management for product teams.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Project Hub", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#6366F1" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} antialiased`}>
      <body>
        <Suspense>
          <AppShell>{children}</AppShell>
        </Suspense>
      </body>
    </html>
  );
}
