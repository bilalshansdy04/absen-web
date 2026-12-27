"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { directoryCache, type Snapshot } from "@/lib/directory-cache";
import {
  activateSession,
  resetSession,
  invalidateResource,
} from "@/lib/session-cache";
import { Problem, Skeleton } from "@/components/Feedback";
import { Workspace } from "./organization";

export function Directory({
  scope,
  version,
  area,
  ...props
}: {
  scope: string;
  version: string;
  area: string;
  enabled: boolean;
  params: Record<string, string | undefined>;
}) {
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const seq = useRef({ value: 0 });
  const load = useCallback(
    async (mode: "auto" | "workers" | "all" = "auto") => {
      activateSession(scope);
      const id = ++seq.current.value;
      if (mode !== "auto") {
        directoryCache.clear(mode === "all");
        invalidateResource("calendar");
      }
      setError("");
      if (mode !== "auto") setRefreshing(true);
      try {
        const next = await directoryCache.get(scope, version, area);
        if (id === seq.current.value) setData(next);
      } catch (e) {
        if (id !== seq.current.value) return;
        const denied = e instanceof Error && ["401", "403"].includes(e.message);
        if (denied) {
          resetSession();
          setData(null);
          location.replace("/login");
          return;
        }
        setError("Data belum dapat diperbarui. Periksa koneksi dan coba lagi.");
      } finally {
        if (id === seq.current.value) setRefreshing(false);
      }
    },
    [scope, version, area],
  );
  useEffect(() => {
    const requests = seq.current;
    const timer = window.setTimeout(() => void load(), 0);
    const focus = () => {
      if (!document.querySelector("dialog[open]")) void load();
    };
    window.addEventListener("focus", focus);
    return () => {
      window.clearTimeout(timer);
      requests.value++;
      window.removeEventListener("focus", focus);
    };
  }, [load]);
  return (
    <>
      {error && <Problem text={error} retry={() => void load("all")} />}
      {data ? (
        <Workspace
          {...props}
          {...data}
          area={area}
          refreshing={refreshing}
          loadError={error}
          reload={load}
        />
      ) : (
        !error && <Skeleton label="Memuat struktur dan karyawan" />
      )}
    </>
  );
}
