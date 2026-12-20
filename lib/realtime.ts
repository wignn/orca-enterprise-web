import type { Candle, Timeframe } from "@piaa/sdk";
import { chartValue, validSymbol, type Quote } from "./market";

export type RealtimeStatus = "connecting" | "live" | "reconnecting" | "fallback";

export type LiveTick = {
  symbol: string;
  price: number;
  volume?: number;
  change_24h_pct?: number;
  asset_type?: string;
  received_at?: string;
  timestamp: number;
};

export type ParsedWsMessage =
  | { type: "authenticated"; plan?: string }
  | { type: "pong" }
  | { type: "snapshot"; items: LiveTick[] }
  | { type: "tick"; tick: LiveTick }
  | { type: "error"; code: "auth" | "server"; message: string }
  | { type: "ignore" };

const INTERVAL_SEC: Record<Timeframe, number> = {
  "1m": 60,
  "5m": 300,
  "15m": 900,
  "30m": 1800,
  "1h": 3600,
  "4h": 14400,
  "1d": 86400,
  "1w": 604800,
};

const WEEK_SEC = 604800;
const THREE_DAYS_SEC = 259200;

function pickTimestampMs(rec: Record<string, unknown>): number {
  if (
    typeof rec.timestamp_ms === "number" &&
    Number.isFinite(rec.timestamp_ms) &&
    rec.timestamp_ms > 0
  ) {
    return rec.timestamp_ms;
  }
  if (
    typeof rec.trade_time_ms === "number" &&
    Number.isFinite(rec.trade_time_ms) &&
    rec.trade_time_ms > 0
  ) {
    return rec.trade_time_ms;
  }
  if (
    typeof rec.timestamp === "number" &&
    Number.isFinite(rec.timestamp) &&
    rec.timestamp > 0
  ) {
    return rec.timestamp < 1e12 ? rec.timestamp * 1000 : rec.timestamp;
  }
  if (typeof rec.received_at === "string" && rec.received_at.trim()) {
    const parsed = Date.parse(rec.received_at);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return Date.now();
}

export function normalizeTickRecord(raw: unknown): LiveTick | null {
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as Record<string, unknown>;
  const symbol =
    typeof rec.symbol === "string" ? rec.symbol.trim().toUpperCase() : "";
  if (!symbol || !validSymbol(symbol)) return null;
  const price = rec.price;
  if (typeof price !== "number" || !chartValue(price) || price <= 0) {
    return null;
  }

  const volume =
    typeof rec.volume === "number" &&
    Number.isFinite(rec.volume) &&
    rec.volume >= 0
      ? rec.volume
      : typeof rec.quantity === "number" &&
          Number.isFinite(rec.quantity) &&
          rec.quantity >= 0
        ? rec.quantity
        : undefined;

  const change_24h_pct =
    typeof rec.change_24h_pct === "number" &&
    Number.isFinite(rec.change_24h_pct)
      ? rec.change_24h_pct
      : undefined;

  const rawAssetType =
    typeof rec.asset_type === "string" ? rec.asset_type.trim() : "";
  const asset_type =
    rawAssetType && rawAssetType.toLowerCase() !== "unknown"
      ? rawAssetType
      : undefined;

  const received_at =
    typeof rec.received_at === "string" && rec.received_at.trim()
      ? rec.received_at.trim()
      : undefined;

  return {
    symbol,
    price,
    ...(volume !== undefined ? { volume } : {}),
    ...(change_24h_pct !== undefined ? { change_24h_pct } : {}),
    ...(asset_type !== undefined ? { asset_type } : {}),
    ...(received_at !== undefined ? { received_at } : {}),
    timestamp: pickTimestampMs(rec),
  };
}

export function parseWsMessage(raw: string): ParsedWsMessage {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { type: "ignore" };
  }
  if (!parsed || typeof parsed !== "object") return { type: "ignore" };
  const payload = parsed as Record<string, unknown>;
  const data =
    payload.data && typeof payload.data === "object"
      ? (payload.data as Record<string, unknown>)
      : undefined;

  if (payload.event === "pong" || payload.result === "pong") {
    return { type: "pong" };
  }

  if (payload.event === "authenticated") {
    return {
      type: "authenticated",
      plan: typeof data?.plan === "string" ? data.plan : undefined,
    };
  }

  if (payload.error) {
    const isAuth = payload.error === "unauthorized" || payload.error === 401;
    const message =
      typeof payload.message === "string" && payload.message
        ? payload.message
        : typeof payload.error === "string"
          ? payload.error
          : "WebSocket server error";
    return { type: "error", code: isAuth ? "auth" : "server", message };
  }

  if (payload.event === "market.snapshot" && Array.isArray(data?.items)) {
    const items: LiveTick[] = [];
    for (const item of data.items) {
      const normalized = normalizeTickRecord(item);
      if (normalized) items.push(normalized);
    }
    return { type: "snapshot", items };
  }

  const isTickEvent =
    payload.event === "market.price" ||
    payload.event === "market.tick" ||
    payload.event === "market.trade";
  if (
    isTickEvent ||
    (data && data.tick != null) ||
    (data && data.symbol != null && data.price != null)
  ) {
    const candidate = data?.tick ?? data;
    const tick = normalizeTickRecord(candidate);
    if (tick) return { type: "tick", tick };
  }

  return { type: "ignore" };
}

export function intervalSeconds(timeframe: Timeframe): number {
  return INTERVAL_SEC[timeframe];
}

export function bucketTimeSeconds(
  timestampMs: number,
  timeframe: Timeframe,
  lastBarTime?: number,
): number {
  const sec = Math.floor(timestampMs / 1000);
  if (timeframe === "1w") {
    if (
      lastBarTime != null &&
      sec >= lastBarTime &&
      sec < lastBarTime + WEEK_SEC
    ) {
      return lastBarTime;
    }
    // 1970-01-01 was Thursday; adding 3 days shifts floor boundaries to Monday 00:00 UTC.
    return (
      Math.floor((sec + THREE_DAYS_SEC) / WEEK_SEC) * WEEK_SEC - THREE_DAYS_SEC
    );
  }
  const step = intervalSeconds(timeframe);
  return Math.floor(sec / step) * step;
}

export function applyTickToCandle(
  lastBar: Candle | undefined,
  tick: LiveTick,
  timeframe: Timeframe,
): { bar: Candle; isNew: boolean } | null {
  if (
    !lastBar ||
    !chartValue(tick.price) ||
    tick.price <= 0 ||
    !Number.isFinite(tick.timestamp) ||
    tick.timestamp <= 0
  ) {
    return null;
  }
  const bucket = bucketTimeSeconds(tick.timestamp, timeframe, lastBar.time);
  if (bucket < lastBar.time) return null;
  const vol =
    tick.volume != null && Number.isFinite(tick.volume) && tick.volume > 0
      ? tick.volume
      : 0;
  if (bucket === lastBar.time) {
    return {
      isNew: false,
      bar: {
        time: lastBar.time,
        open: lastBar.open,
        high: Math.max(lastBar.high, tick.price),
        low: Math.min(lastBar.low, tick.price),
        close: tick.price,
        volume: lastBar.volume + vol,
      },
    };
  }
  return {
    isNew: true,
    bar: {
      time: bucket,
      open: tick.price,
      high: tick.price,
      low: tick.price,
      close: tick.price,
      volume: vol,
    },
  };
}

export function deriveChange24h(
  livePrice: number,
  basePrice?: number,
  baseChangePct?: number,
): number | undefined {
  if (
    basePrice == null ||
    baseChangePct == null ||
    !Number.isFinite(basePrice) ||
    !Number.isFinite(baseChangePct) ||
    basePrice <= 0
  ) {
    return undefined;
  }
  const factor = 1 + baseChangePct / 100;
  if (factor <= 0.01) return baseChangePct;
  const open24h = basePrice / factor;
  return ((livePrice - open24h) / open24h) * 100;
}

export function mergeLiveQuote(
  base: Quote | undefined,
  tick: LiveTick,
  isSnapshot = false,
): Quote {
  const baseTs =
    base?.timestamp && Number.isFinite(base.timestamp)
      ? base.timestamp < 1e12
        ? base.timestamp * 1000
        : base.timestamp
      : Date.parse(base?.received_at ?? "") || 0;

  if (
    isSnapshot &&
    base &&
    baseTs > 0 &&
    tick.timestamp > 0 &&
    tick.timestamp < baseTs
  ) {
    return base;
  }

  const change_24h_pct =
    tick.change_24h_pct != null && Number.isFinite(tick.change_24h_pct)
      ? tick.change_24h_pct
      : (deriveChange24h(tick.price, base?.price, base?.change_24h_pct) ??
        base?.change_24h_pct);

  return {
    symbol: tick.symbol,
    price: tick.price,
    asset_type: tick.asset_type ?? base?.asset_type,
    change_24h_pct,
    received_at: tick.received_at ?? base?.received_at,
    timestamp: tick.timestamp || base?.timestamp,
  };
}
