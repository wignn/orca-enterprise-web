"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { validSymbol } from "@/lib/market";
import {
  parseWsMessage,
  type LiveTick,
  type RealtimeStatus,
} from "@/lib/realtime";

type TickListener = (tick: LiveTick) => void;

type RealtimeSnapshot = {
  quotes: ReadonlyMap<string, LiveTick>;
  directions: ReadonlyMap<string, "up" | "down">;
  lastTickAt: number;
};

const EMPTY_QUOTES: ReadonlyMap<string, LiveTick> = new Map();
const EMPTY_DIRS: ReadonlyMap<string, "up" | "down"> = new Map();
const INITIAL_SNAPSHOT: RealtimeSnapshot = {
  quotes: EMPTY_QUOTES,
  directions: EMPTY_DIRS,
  lastTickAt: 0,
};

const FLUSH_INTERVAL_MS = 250;
const AUTH_TIMEOUT_MS = 8000;
const PING_INTERVAL_MS = 25000;
const STALE_SOCKET_MS = 55000;
const HIDDEN_CLOSE_MS = 15000;

export function useRealtime() {
  const [status, setStatus] = useState<RealtimeStatus>("connecting");
  const [snapshot, setSnapshot] = useState<RealtimeSnapshot>(INITIAL_SNAPSHOT);

  const latestRef = useRef<Map<string, LiveTick>>(new Map());
  const dirRef = useRef<Map<string, "up" | "down">>(new Map());
  const listenersRef = useRef<Map<string, Set<TickListener>>>(new Map());
  const subscribedRef = useRef<Set<string>>(new Set());
  const wsRef = useRef<WebSocket | null>(null);
  const authedRef = useRef(false);

  const getLatestTick = useCallback(
    (symbol: string) => latestRef.current.get(symbol.trim().toUpperCase()),
    [],
  );

  const ensureSubscribed = useCallback((symbols: readonly string[]) => {
    const added: string[] = [];
    for (const raw of symbols) {
      const sym = raw.trim().toUpperCase();
      if (!sym || !validSymbol(sym) || subscribedRef.current.has(sym)) continue;
      subscribedRef.current.add(sym);
      added.push(sym);
    }
    const ws = wsRef.current;
    if (added.length && ws && ws.readyState === WebSocket.OPEN && authedRef.current) {
      try {
        ws.send(JSON.stringify({ action: "subscribe", symbols: added }));
      } catch {
        /* Subscriptions will flush on next auth handshake. */
      }
    }
  }, []);

  const subscribeTicks = useCallback(
    (symbol: string, listener: TickListener) => {
      const sym = symbol.trim().toUpperCase();
      if (!sym || !validSymbol(sym)) return () => {};
      let set = listenersRef.current.get(sym);
      if (!set) {
        set = new Set();
        listenersRef.current.set(sym, set);
      }
      set.add(listener);
      ensureSubscribed([sym]);
      return () => {
        const current = listenersRef.current.get(sym);
        if (!current) return;
        current.delete(listener);
        if (current.size === 0) listenersRef.current.delete(sym);
      };
    },
    [ensureSubscribed],
  );

  useEffect(() => {
    let disposed = false;
    let stopped = false;
    let generation = 0;
    let failures = 0;
    let dirty = false;
    let latestTickAt = 0;
    let lastMessageAt = 0;
    let currentStatus: RealtimeStatus = "connecting";

    let reconnectTimer: number | undefined;
    let authTimer: number | undefined;
    let pingTimer: number | undefined;
    let hiddenCloseTimer: number | undefined;
    let flushTimer: number | undefined;
    let abortCtrl: AbortController | null = null;

    const updateStatus = (next: RealtimeStatus) => {
      if (disposed || currentStatus === next) return;
      currentStatus = next;
      setStatus(next);
    };

    const clearSocketTimers = () => {
      window.clearTimeout(authTimer);
      window.clearInterval(pingTimer);
      authTimer = undefined;
      pingTimer = undefined;
    };

    const closeActiveSocket = () => {
      clearSocketTimers();
      authedRef.current = false;
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
        try {
          ws.close(1000, "Client reset");
        } catch {
          /* Ignore socket close race. */
        }
      }
    };

    const scheduleFlush = () => {
      if (flushTimer !== undefined) return;
      flushTimer = window.setTimeout(() => {
        flushTimer = undefined;
        if (disposed || !dirty) return;
        dirty = false;
        setSnapshot({
          quotes: new Map(latestRef.current),
          directions: new Map(dirRef.current),
          lastTickAt: latestTickAt,
        });
      }, FLUSH_INTERVAL_MS);
    };

    const scheduleReconnect = (delayMs?: number) => {
      window.clearTimeout(reconnectTimer);
      if (disposed || stopped || document.hidden) return;
      const baseDelay =
        delayMs ??
        (failures >= 3
          ? 30000
          : Math.round(
              Math.min(1000 * 2 ** Math.max(0, failures - 1), 15000) *
                (0.8 + Math.random() * 0.4),
            ));
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = undefined;
        void connect();
      }, baseDelay);
    };

    async function connect() {
      if (disposed || stopped || document.hidden) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        updateStatus("fallback");
        return;
      }

      const gen = ++generation;
      window.clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
      abortCtrl?.abort();
      const ctrl = new AbortController();
      abortCtrl = ctrl;
      closeActiveSocket();

      if (failures > 0) {
        updateStatus(failures < 3 ? "reconnecting" : "fallback");
      }

      let ticket = "";
      let wsUrl = "";
      try {
        const response = await fetch("/api/market/ws-ticket", {
          method: "POST",
          signal: ctrl.signal,
          cache: "no-store",
        });
        if (!response.ok) {
          let code = "upstream";
          try {
            const errBody = (await response.json()) as { code?: string };
            if (typeof errBody?.code === "string") code = errBody.code;
          } catch {
            /* Keep generic upstream code. */
          }
          if (disposed || gen !== generation) return;
          if (
            code === "auth" ||
            code === "configuration" ||
            code === "forbidden"
          ) {
            stopped = true;
            updateStatus("fallback");
            return;
          }
          if (code === "quota") {
            const retrySec = Math.max(
              30,
              Number(response.headers.get("Retry-After")) || 60,
            );
            updateStatus("fallback");
            scheduleReconnect(retrySec * 1000);
            return;
          }
          failures += 1;
          updateStatus(failures >= 3 ? "fallback" : "reconnecting");
          scheduleReconnect();
          return;
        }
        const body = (await response.json()) as {
          ticket?: unknown;
          wsUrl?: unknown;
        };
        if (
          typeof body?.ticket !== "string" ||
          !body.ticket.trim() ||
          typeof body?.wsUrl !== "string" ||
          !body.wsUrl.startsWith("wss://")
        ) {
          throw new Error("Invalid ticket payload");
        }
        ticket = body.ticket.trim();
        wsUrl = body.wsUrl;
      } catch {
        if (disposed || gen !== generation || ctrl.signal.aborted) return;
        failures += 1;
        updateStatus(failures >= 3 ? "fallback" : "reconnecting");
        scheduleReconnect();
        return;
      }

      if (disposed || gen !== generation || document.hidden) return;

      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        failures += 1;
        updateStatus(failures >= 3 ? "fallback" : "reconnecting");
        scheduleReconnect();
        return;
      }

      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed || gen !== generation) {
          try {
            ws.close(1000);
          } catch {
            /* Ignore stale close. */
          }
          return;
        }
        lastMessageAt = Date.now();
        try {
          ws.send(JSON.stringify({ action: "auth", ticket }));
        } catch {
          ws.close(4000, "Auth send failed");
          return;
        }
        authTimer = window.setTimeout(() => {
          if (gen === generation && !authedRef.current) {
            ws.close(4000, "Auth timeout");
          }
        }, AUTH_TIMEOUT_MS);
      };

      ws.onmessage = (event) => {
        if (disposed || gen !== generation) return;
        lastMessageAt = Date.now();
        if (typeof event.data !== "string") return;
        const msg = parseWsMessage(event.data);

        if (msg.type === "authenticated") {
          window.clearTimeout(authTimer);
          authTimer = undefined;
          authedRef.current = true;
          failures = 0;
          updateStatus("live");
          if (subscribedRef.current.size > 0 && ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(
                JSON.stringify({
                  action: "subscribe",
                  symbols: Array.from(subscribedRef.current),
                }),
              );
            } catch {
              /* Will retry on reconnect. */
            }
          }
          window.clearInterval(pingTimer);
          pingTimer = window.setInterval(() => {
            if (gen !== generation || ws.readyState !== WebSocket.OPEN) return;
            if (Date.now() - lastMessageAt > STALE_SOCKET_MS) {
              ws.close(4001, "Heartbeat timeout");
              return;
            }
            try {
              ws.send(JSON.stringify({ action: "ping" }));
            } catch {
              ws.close(4001, "Ping failed");
            }
          }, PING_INTERVAL_MS);
          return;
        }

        if (msg.type === "snapshot") {
          let changed = false;
          for (const item of msg.items) {
            const existing = latestRef.current.get(item.symbol);
            if (!existing || item.timestamp >= existing.timestamp) {
              latestRef.current.set(item.symbol, item);
              changed = true;
            }
          }
          if (changed) {
            dirty = true;
            scheduleFlush();
          }
          return;
        }

        if (msg.type === "tick") {
          const tick = msg.tick;
          const prev = latestRef.current.get(tick.symbol);
          if (prev && tick.timestamp > 0 && tick.timestamp < prev.timestamp) {
            return;
          }
          if (prev && tick.price !== prev.price) {
            dirRef.current.set(
              tick.symbol,
              tick.price > prev.price ? "up" : "down",
            );
          }
          latestRef.current.set(tick.symbol, tick);
          const ts = tick.timestamp || Date.now();
          if (ts > latestTickAt) latestTickAt = ts;
          dirty = true;
          scheduleFlush();

          const listeners = listenersRef.current.get(tick.symbol);
          if (listeners && listeners.size > 0) {
            for (const listener of listeners) {
              try {
                listener(tick);
              } catch {
                /* Isolate listener errors so other subscribers stay live. */
              }
            }
          }
          return;
        }

        if (msg.type === "error" && msg.code === "auth") {
          ws.close(4001, "Unauthorized");
        }
      };

      ws.onclose = () => {
        if (gen !== generation) return;
        clearSocketTimers();
        authedRef.current = false;
        wsRef.current = null;
        if (disposed || stopped || document.hidden) return;
        failures += 1;
        updateStatus(failures >= 3 ? "fallback" : "reconnecting");
        scheduleReconnect();
      };

      ws.onerror = () => {
        /* onclose handles teardown and reconnection. */
      };
    }

    const handleVisibility = () => {
      if (document.hidden) {
        window.clearTimeout(hiddenCloseTimer);
        hiddenCloseTimer = window.setTimeout(() => {
          hiddenCloseTimer = undefined;
          if (document.hidden) {
            window.clearTimeout(reconnectTimer);
            reconnectTimer = undefined;
            abortCtrl?.abort();
            closeActiveSocket();
          }
        }, HIDDEN_CLOSE_MS);
        return;
      }
      window.clearTimeout(hiddenCloseTimer);
      hiddenCloseTimer = undefined;
      if (!wsRef.current && !stopped) {
        failures = 0;
        void connect();
      }
    };

    const handleOffline = () => {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
      abortCtrl?.abort();
      closeActiveSocket();
      updateStatus("fallback");
    };

    const handleOnline = () => {
      if (!document.hidden && !stopped) {
        failures = 0;
        void connect();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    void connect();

    return () => {
      disposed = true;
      window.clearTimeout(reconnectTimer);
      window.clearTimeout(hiddenCloseTimer);
      window.clearTimeout(flushTimer);
      abortCtrl?.abort();
      closeActiveSocket();
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  return useMemo(
    () => ({
      status,
      liveQuotes: snapshot.quotes,
      directions: snapshot.directions,
      lastTickAt: snapshot.lastTickAt,
      subscribeTicks,
      ensureSubscribed,
      getLatestTick,
    }),
    [status, snapshot, subscribeTicks, ensureSubscribed, getLatestTick],
  );
}
