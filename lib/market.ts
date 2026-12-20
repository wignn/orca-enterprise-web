import type { Candle, MarketPrice, SymbolItem, Timeframe } from "@piaa/sdk";

export type Quote = Pick<
  MarketPrice,
  | "symbol"
  | "price"
  | "asset_type"
  | "change_24h_pct"
  | "received_at"
  | "timestamp"
>;
export type Instrument = Pick<
  SymbolItem,
  "symbol" | "name" | "exchange" | "asset_type" | "price_precision"
>;
export type Headline = {
  title: string;
  source: string;
  url: string;
  published_at: string;
  image?: string;
  imageFit?: "cover" | "contain";
};
export type History = {
  symbol: string;
  timeframe: Timeframe;
  candles: Candle[];
};
export type YieldPoint = {
  tenor: string;
  yield: number;
  date?: string;
};
export type YieldCurveData = {
  points: YieldPoint[];
};
export type FearGreedData = {
  score: number;
  label: string;
  date?: string;
  components: {
    momentum?: number;
    news_risk?: number;
    safe_haven?: number;
    volatility?: number;
  };
};
export const intervals: Timeframe[] = [
  "1m",
  "5m",
  "15m",
  "30m",
  "1h",
  "4h",
  "1d",
  "1w",
];
export function parseInterval(value: string) {
  return intervals.find((i) => i === value) ?? null;
}
export function validSymbol(value: string) {
  return (
    /^[A-Z0-9^][A-Z0-9^.:_ -]{0,63}$/i.test(value) &&
    !value.includes("..") &&
    value.trim() === value
  );
}
// Lightweight Charts validates price and histogram values against this bound.
export function chartValue(n: number) {
  return Number.isFinite(n) && Math.abs(n) < Number.MAX_SAFE_INTEGER / 100;
}
export function normalizeBars(rows: Candle[]): Candle[] {
  const byTime = new Map<number, Candle>();
  for (const row of rows) {
    if (!row) continue;
    const { open, high, low, close, volume } = row;
    if (
      !Number.isFinite(row.time) ||
      ![open, high, low, close].every(chartValue) ||
      low > Math.min(open, close) ||
      high < Math.max(open, close)
    )
      continue;
    const time = Math.floor(row.time >= 1e12 ? row.time / 1000 : row.time);
    if (time <= 0 || time > 253402300799) continue;
    byTime.set(time, { time, open, high, low, close, volume });
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}
