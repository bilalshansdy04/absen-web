"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { Branding } from "@/lib/branding";
import { DEFAULT_PRIMARY_COLOR } from "@/lib/branding-colors";

const BrandingContext = createContext<Branding>({ app_name: "CN Presensi", primary_color: DEFAULT_PRIMARY_COLOR, background_color: "#F8FAFC", logo_url: null, updated_at: null });

export function BrandingProvider({ initial, children }: { initial: Branding; children: React.ReactNode }) {
  const [branding, setBranding] = useState(initial);
  useEffect(() => {
    const refresh = async (event: Event) => {
      if (event instanceof CustomEvent && event.detail) return setBranding(event.detail);
      try {
        const response = await fetch("/api/v1/branding", { cache: "no-store" });
        if (response.ok) setBranding(await response.json());
      } catch { /* Keep the last visible branding. */ }
    };
    window.addEventListener("branding-updated", refresh);
    return () => window.removeEventListener("branding-updated", refresh);
  }, []);
  useEffect(() => {
    document.documentElement.style.setProperty("--brand-primary", branding.primary_color);
    document.documentElement.style.setProperty("--brand-background", branding.background_color);
    document.title = branding.app_name;
  }, [branding]);
  return <BrandingContext.Provider value={branding}>{children}</BrandingContext.Provider>;
}

export function useBranding() { return useContext(BrandingContext); }
