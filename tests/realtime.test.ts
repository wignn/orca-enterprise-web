import { expect, test } from "bun:test";
import {
  applyTickToCandle,
  bucketTimeSeconds,
  deriveChange24h,
  mergeLiveQuote,
  parseWsMessage,
} from "../lib/realtime";

test("parseWsMessage parses live PIA market.price, market.tick, market.trade, and snapshot frames", () => {
  const livePrice = parseWsMessage(
    JSON.stringify({
      channel: "market_data",
      event: "market.price",
      data: {
        tick: {
          symbol: "btcusdt_perp",
          price: 46422.5,
          quantity: 0.25,
          asset_type: "crypto",
          timestamp_ms: 1797741960526,
          received_at: "2026-12-20T04:46:00.576Z",
        },
      },
    }),
  );
  expect(livePrice).toEqual({
    type: "tick",
    tick: {
      symbol: "BTCUSDT_PERP",
      price: 46422.5,
      volume: 0.25,
      asset_type: "crypto",
      received_at: "2026-12-20T04:46:00.576Z",
      timestamp: 1797741960526,
    },
  });

  const marketTick = parseWsMessage(
    JSON.stringify({
      event: "market.tick",
      data: { symbol: "ETHUSDT_PERP", price: 1550, volume: 2, timestamp: 1797741960 },
    }),
  );
  expect(marketTick.type).toBe("tick");
  if (marketTick.type === "tick") {
    expect(marketTick.tick.symbol).toBe("ETHUSDT_PERP");
    expect(marketTick.tick.timestamp).toBe(1797741960000);
    expect(marketTick.tick.volume).toBe(2);
  }

  const marketTrade = parseWsMessage(
    JSON.stringify({
      event: "market.trade",
      data: { tick: { symbol: "SOLUSDT_PERP", price: 59.32, timestamp_ms: 1797741905352 } },
    }),
  );
  expect(marketTrade.type).toBe("tick");

  const snap = parseWsMessage(
    JSON.stringify({
      event: "market.snapshot",
      data: {
        items: [
          { symbol: "AAPL", price: 240.1, asset_type: "unknown", timestamp_ms: 1797740000000 },
          { symbol: "../BAD", price: 10, timestamp_ms: 1797740000000 },
          { symbol: "NVDA", price: -5, timestamp_ms: 1797740000000 },
        ],
      },
    }),
  );
  expect(snap.type).toBe("snapshot");
  if (snap.type === "snapshot") {
    expect(snap.items).toHaveLength(1);
    expect(snap.items[0].symbol).toBe("AAPL");
    expect(snap.items[0].asset_type).toBeUndefined();
  }
});

test("parseWsMessage handles control frames, auth errors, and invalid payloads", () => {
  expect(
    parseWsMessage(
      JSON.stringify({ event: "authenticated", data: { plan: "enterprise" } }),
    ),
  ).toEqual({ type: "authenticated", plan: "enterprise" });

  expect(parseWsMessage(JSON.stringify({ event: "pong" }))).toEqual({
    type: "pong",
  });
  expect(parseWsMessage(JSON.stringify({ result: "pong" }))).toEqual({
    type: "pong",
  });

  expect(
    parseWsMessage(
      JSON.stringify({ error: "unauthorized", message: "Bad ticket" }),
    ),
  ).toEqual({ type: "error", code: "auth", message: "Bad ticket" });

  expect(parseWsMessage("{broken json")).toEqual({ type: "ignore" });
  expect(
    parseWsMessage(
      JSON.stringify({
        event: "market.price",
        data: { tick: { symbol: "../evil", price: 100 } },
      }),
    ),
  ).toEqual({ type: "ignore" });
  expect(
    parseWsMessage(
      JSON.stringify({
        event: "market.price",
        data: { tick: { symbol: "BTCUSDT_PERP", price: Number.NaN } },
      }),
    ),
  ).toEqual({ type: "ignore" });
  expect(
    parseWsMessage(
      JSON.stringify({
        event: "market.price",
        data: { tick: { symbol: "BTCUSDT_PERP", price: -12 } },
      }),
    ),
  ).toEqual({ type: "ignore" });
});

test("applyTickToCandle aggregates same bucket, rolls over new bucket, and rejects stale ticks", () => {
  const base = {
    time: 1797741900,
    open: 100,
    high: 105,
    low: 98,
    close: 102,
    volume: 10,
  };

  expect(
    applyTickToCandle(
      undefined,
      { symbol: "BTCUSDT_PERP", price: 103, timestamp: 1797741920000 },
      "1m",
    ),
  ).toBeNull();

  // Same 1m bucket
  const updated = applyTickToCandle(
    base,
    { symbol: "BTCUSDT_PERP", price: 108, volume: 4, timestamp: 1797741945000 },
    "1m",
  );
  expect(updated).toEqual({
    isNew: false,
    bar: {
      time: 1797741900,
      open: 100,
      high: 108,
      low: 98,
      close: 108,
      volume: 14,
    },
  });

  // Next 1m bucket
  const rolled = applyTickToCandle(
    base,
    { symbol: "BTCUSDT_PERP", price: 109, volume: 3, timestamp: 1797741965000 },
    "1m",
  );
  expect(rolled).toEqual({
    isNew: true,
    bar: {
      time: 1797741960,
      open: 109,
      high: 109,
      low: 109,
      close: 109,
      volume: 3,
    },
  });

  // Older bucket rejected
  expect(
    applyTickToCandle(
      base,
      { symbol: "BTCUSDT_PERP", price: 95, timestamp: 1797741899000 },
      "1m",
    ),
  ).toBeNull();
});

test("bucketTimeSeconds aligns 1w bars to Monday and preserves Thursday partial bars", () => {
  // Monday 2026-12-14 00:00:00 UTC = 1797206400
  const monSec = 1797206400;
  // Thursday 2026-12-17 00:00:00 UTC = 1797465600
  const thuSec = 1797465600;
  // Sunday 2026-12-20 04:46:00 UTC = 1797741960
  const sunMs = 1797741960 * 1000;
  // Monday 2026-12-21 00:00:00 UTC = 1797811200
  const nextMonSec = 1797811200;

  expect(bucketTimeSeconds(sunMs, "1w")).toBe(monSec);
  expect(bucketTimeSeconds(sunMs, "1w", monSec)).toBe(monSec);
  expect(bucketTimeSeconds(sunMs, "1w", thuSec)).toBe(thuSec);
  expect(bucketTimeSeconds(nextMonSec * 1000, "1w", monSec)).toBe(nextMonSec);
});

test("deriveChange24h and mergeLiveQuote preserve 24h delta, asset_type, and newer REST snapshots", () => {
  expect(deriveChange24h(110, 100, 0)).toBeCloseTo(10, 6);
  expect(deriveChange24h(105, 110, 10)).toBeCloseTo(5, 6);
  expect(deriveChange24h(100, undefined, 2)).toBeUndefined();

  const restBase = {
    symbol: "AAPL",
    price: 110,
    asset_type: "equity",
    change_24h_pct: 10,
    timestamp: 2000000000000,
    received_at: "2026-12-20T04:00:00Z",
  };

  // Recomputes change_24h_pct when tick omits it and keeps equity asset_type
  const mergedTick = mergeLiveQuote(restBase, {
    symbol: "AAPL",
    price: 105,
    timestamp: 2000000005000,
  });
  expect(mergedTick.price).toBe(105);
  expect(mergedTick.asset_type).toBe("equity");
  expect(mergedTick.change_24h_pct).toBeCloseTo(5, 6);

  // Uses explicit tick change_24h_pct when present
  const explicit = mergeLiveQuote(restBase, {
    symbol: "AAPL",
    price: 120,
    change_24h_pct: 15.5,
    timestamp: 2000000005000,
  });
  expect(explicit.change_24h_pct).toBe(15.5);

  // Ignores stale snapshot older than REST timestamp
  const staleSnap = mergeLiveQuote(
    restBase,
    {
      symbol: "AAPL",
      price: 99,
      timestamp: 1999999990000,
    },
    true,
  );
  expect(staleSnap).toBe(restBase);
});
