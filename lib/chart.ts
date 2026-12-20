import type { Candle } from "@piaa/sdk";
import { validSymbol } from "./market";
import { favorites } from "./overview";

export function sma20(bars: Candle[]) {
  const points: { time: number; value: number }[] = [];
  let sum = 0;
  bars.forEach(({ time, close }, i) => {
    sum += close;
    if (i >= 20) sum -= bars[i - 20].close;
    if (i >= 19) points.push({ time, value: sum / 20 });
  });
  return points;
}
export function periodChange(bars: Candle[]) {
  const previous = bars.at(-2)?.close;
  if (previous)
    return ((bars.at(-1)!.close - previous) / Math.abs(previous)) * 100;
}
export function readList(raw: string | null): string[] {
  try {
    const items: unknown = JSON.parse(raw ?? "null");
    if (Array.isArray(items))
      return [
        ...new Set(
          items.filter(
            (s): s is string => typeof s === "string" && validSymbol(s),
          ),
        ),
      ];
  } catch {
    /* Restore defaults for corrupt storage. */
  }
  return favorites.slice(0, 6);
}
