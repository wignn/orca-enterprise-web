"use client";
import { useEffect, useRef, useState } from "react";

type Result<T> = { url: string; data?: T; error?: string };
export function useMarket<T>(url: string | null, refreshMs: number) {
  const [result, setResult] = useState<Result<T>>();
  const [attempt, setAttempt] = useState(0);
  const refreshRef = useRef(refreshMs);
  useEffect(() => {
    refreshRef.current = refreshMs;
  }, [refreshMs]);
  useEffect(() => {
    if (!url) return;
    let timer: number | undefined;
    let active = true,
      blocked = false,
      busy = false,
      resumeAt = 0;
    const controller = new AbortController();
    async function load() {
      window.clearTimeout(timer);
      if (!active || busy || blocked || document.hidden || !url) return;
      if (resumeAt > Date.now()) {
        timer = window.setTimeout(load, resumeAt - Date.now());
        return;
      }
      busy = true;
      let code = "network";
      try {
        const response = await fetch(url, { signal: controller.signal });
        const value = await response.json();
        if (!response.ok) {
          code = value.code || "network";
          blocked =
            code === "auth" || code === "configuration" || code === "invalid";
          if (code === "quota")
            resumeAt =
              Date.now() +
              Math.max(1, Number(response.headers.get("Retry-After")) || 60) *
                1000;
          throw Error(code);
        }
        if (active) setResult({ url, data: value });
      } catch {
        if (active)
          setResult((old) => ({
            url,
            error: code,
            data: old?.url === url ? old.data : undefined,
          }));
      } finally {
        busy = false;
        if (active && !blocked && !document.hidden)
          timer = window.setTimeout(
            load,
            Math.max(refreshRef.current, resumeAt - Date.now()),
          );
      }
    }
    void load();
    document.addEventListener("visibilitychange", load);
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [url, attempt]);
  const current = result?.url === url ? result : undefined;
  return {
    data: current?.data,
    loading: !!url && !current,
    error: current?.error,
    retry: () => setAttempt((n) => n + 1),
  };
}
