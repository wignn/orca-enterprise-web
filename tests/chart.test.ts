import { expect, test } from "bun:test";
import { sma20, periodChange, readList } from "../lib/chart";
const bars = Array.from({ length: 21 }, (_, i) => ({
  time: 1700000000 + i * 60,
  open: i + 1,
  high: i + 2,
  low: i,
  close: i + 1,
  volume: 1,
}));
test("SMA uses only complete 20-bar windows", () => {
  expect(sma20(bars.slice(0, 19))).toEqual([]);
  expect(sma20(bars).map((p) => p.value)).toEqual([10.5, 11.5]);
});
test("last candle change uses previous close, not an assumed 24-hour delta", () => {
  expect(periodChange(bars)).toBe(5);
  expect(periodChange([])).toBeUndefined();
});
test("persist empty lists and discard corrupt values", () => {
  expect(readList("[]")).toEqual([]);
  expect(readList('["ABC","ABC",23,"../ABC"]')).toEqual(["ABC"]);
  expect(readList("[").length).toBeGreaterThan(0);
});
