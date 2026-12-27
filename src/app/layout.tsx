import { FieldFeedback } from "@/components/FieldFeedback";
import { Toast, ConfirmationHost } from "@/components/Feedback";
import { cache } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { faviconUrl } from "@/lib/branding-identity";
import { getBranding } from "@/lib/branding";
import { BrandingProvider } from "@/components/BrandingProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const requestBranding = cache(getBranding);

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const branding = await requestBranding();
  return {
    title: branding.app_name,
    description: `Sistem Presensi ${branding.app_name}`,
    icons: { icon: faviconUrl(branding) },
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const branding = await requestBranding();
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      style={{ "--brand-primary": branding.primary_color, "--brand-background": branding.background_color } as React.CSSProperties}
    >
      <body className="min-h-full flex flex-col"><BrandingProvider initial={branding}>{children}<Toast /><ConfirmationHost /><FieldFeedback /></BrandingProvider></body>
    </html>
  );
}
