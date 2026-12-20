import { expect, test } from "bun:test";
import { normalizeBars, parseInterval } from "../lib/market";

const bar = (time: number, close: number) => ({
  time,
  close,
  high: 10,
  low: 4,
  open: 6,
  volume: 0,
});

test("reject out-of-range values before sending them to chart series", () => {
  const a = bar(1700000000, 7);
  expect(
    normalizeBars([
      { ...a, high: 1e20 },
      { ...a, low: -1e20 },
    ]),
  ).toEqual([]);
});

test("only PIA intervals are allowed", () => {
  expect(parseInterval("3m")).toBeNull();
  expect(parseInterval("4h")).toBe("4h");
});
test("normalize valid candles to ascending UTC seconds, retaining last valid correction", () => {
  const rows = [
    bar(1700000060, 8),
    bar(1700000000000, 7),
    bar(1700000060, 9),
    bar(0, NaN),
    bar(1700000060, 14),
  ];
  expect(normalizeBars(rows).map((b) => [b.time, b.close])).toEqual([
    [1700000000, 7],
    [1700000060, 9],
  ]);
});
