import type { Instrument, Quote } from "./market";

export type Row = { symbol: string } & Partial<Quote & Instrument>;
export const favorites = [
  "BTCUSDT_PERP",
  "ETHUSDT_PERP",
  "SOLUSDT_PERP",
  "XAUUSD",
  "EURUSD",
  "FH_NAS100",
  "GBPUSD",
  "USDJPY",
  "AAPL",
  "NVDA",
];
export function movers<T extends Row>(rows: T[]) {
  return rows
    .filter((row) => Number.isFinite(row.change_24h_pct))
    .sort((a, b) => Math.abs(b.change_24h_pct!) - Math.abs(a.change_24h_pct!));
}
export function safeArticle(url: string) {
  try {
    if (!/^https?:\/\/[^/\\\s]/i.test(url)) return null;
    const u = new URL(url);
    return ["https:", "http:"].includes(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
}
export function searchRows<T extends Row>(rows: T[], query: string) {
  const text = query.trim().toUpperCase();
  if (!text) return rows;
  function score(row: T) {
    return row.symbol === text
      ? 0
      : row.symbol.toUpperCase().startsWith(text)
        ? 1
        : 2;
  }
  return rows
    .filter((row) =>
      `${row.symbol} ${row.name ?? ""}`.toUpperCase().includes(text),
    )
    .sort((a, b) => score(a) - score(b));
}
export function precision(value: number, digits?: number) {
  const places = Number.isInteger(digits)
    ? Math.min(12, Math.max(0, digits!))
    : 2;
  if (value === 0) return places;
  return Math.min(
    12,
    Math.max(
      places,
      Math.min(8, Math.max(0, 3 - Math.floor(Math.log10(Math.abs(value))))),
      digits == null && Math.abs(value) < 10 ? 5 : 0,
    ),
  );
}
export function formatPrice(value?: number, digits?: number) {
  if (value == null || !Number.isFinite(value)) return "N/A";
  const places = precision(value, digits);
  return value.toLocaleString("en-US", {
    minimumFractionDigits: Math.min(places, 2),
    maximumFractionDigits: places,
  });
}
export function epoch(row: Row) {
  if (row.timestamp && Number.isFinite(row.timestamp))
    return row.timestamp < 1e12 ? row.timestamp * 1000 : row.timestamp;
  return Date.parse(row.received_at ?? "") || 0;
}
export function stamp(ms: number, short = false) {
  if (!ms || !Number.isFinite(new Date(ms).getTime()))
    return "Time unavailable";
  return (
    new Date(ms).toLocaleString("en-GB", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    }) + (short ? "" : " UTC")
  );
}
export const display = (symbol: string) =>
  symbol.replace(/_PERP$/, "").replace(/^FH_/, "");
export const title = (row: Row) =>
  row.name && row.name !== row.symbol
    ? row.name
    : row.symbol.endsWith("_PERP")
      ? "Perpetual futures"
      : row.asset_type || row.symbol;
export function activeGroup(filter: string, asset?: string) {
  return filter === "All" ? "All" : (categories[asset ?? ""] ?? "All");
}
export function formatChange(value: number) {
  if (value !== 0 && Math.abs(value) < 0.005)
    return value < 0 ? "-<0.01%" : "+<0.01%";
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;
}
export const categories: Record<string, string> = {
  crypto: "Crypto",
  stock: "Stocks",
  equity: "Stocks",
  index: "Indices",
  forex: "Forex",
  fx: "Forex",
  metal: "Commodities",
  commodity: "Commodities",
  bond: "Bonds",
  fund: "Funds",
};
