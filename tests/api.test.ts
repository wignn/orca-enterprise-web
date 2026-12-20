import { expect, test } from "bun:test";
import { createReader, createTicketHandler, fetchPia } from "../lib/pia.server";

test("convert HTTP-date throttling to SDK seconds without an early retry", async () => {
  const after = new Date(Date.now() + 300000).toUTCString();
  const response = await fetchPia(
    "https://example.org",
    undefined,
    async () =>
      new Response("", { status: 429, headers: { "Retry-After": after } }),
  );
  const delay = Number(response.headers.get("retry-after"));
  expect(delay).toBeGreaterThanOrEqual(299);
  expect(delay).toBeLessThanOrEqual(300);
});
test("lowercase URL uses canonical provider id", async () => {
  const response = await setup().call("candles?symbol=eurusd&timeframe=1h");
  expect((await response.json()).symbol).toBe("EURUSD");
});

function setup(key = "test", failure = 0) {
  let calls = 0;
  const read = createReader(
    () => key,
    () => ({
      market: {
        async getPrices() {
          calls++;
          if (failure)
            throw {
              statusCode: failure,
              message: "sensitive",
              retryAfterSeconds: 30,
            };
          return {
            items: [
              { symbol: "ABC", price: 1, bid: 1, ask: 1, internal: "private" },
            ],
            total: 1,
          };
        },
        async getSymbols() {
          throw Error("unexpected");
        },
        async getCandles(symbol, options) {
          return {
            symbol,
            timeframe: options!.timeframe!,
            candles: [],
            count: 0,
          };
        },
      },
      news: {
        async getNews() {
          return {
            items: [
              {
                id: "1",
                summary: "",
                title: "First story",
                source: "Reuters",
                url: "https://example.org/a",
                published_at: "2026-12-20T00:00:00Z",
              },
              {
                id: "2",
                summary: "",
                title: "Duplicate URL story",
                source: "Reuters",
                url: "https://example.org/a",
                published_at: "2026-12-20T01:00:00Z",
              },
              {
                id: "3",
                summary: "",
                title: "Second story",
                source: "CNBC",
                url: "https://example.org/b",
                published_at: "2026-12-20T02:00:00Z",
              },
            ],
            total: 3,
          };
        },
      },
      fixedIncome: {
        async getYieldCurve() {
          return {
            points: [
              { tenor: "USGG2YR:IND", yield: 4.82, date: "Dec/18" },
              { tenor: "USGG10YR:IND", yield: 4.98, date: "Dec/18" },
              { tenor: "BAD", yield: Number.NaN, date: "Dec/18" },
            ],
            spreads: [],
            total: 3,
          };
        },
      },
      macro: {
        async getFearGreed() {
          return {
            score: 63.8,
            rating: "greed",
            timestamp: "2026-12-20T00:00:00Z",
            label: "greed",
            date: "2026-12-20T00:00:00Z",
            components: {
              momentum: 49.4,
              news_risk: 59.4,
              safe_haven: 50.1,
              volatility: 100,
            },
          } as Awaited<
            ReturnType<
              import("@piaa/sdk").PiaClient["macro"]["getFearGreed"]
            >
          >;
        },
      },
    }),
  );
  return {
    calls: () => calls,
    call: (url: string) =>
      read(new Request("http://localhost/" + url), url.split("?")[0]),
  };
}

test("news deduplicates URLs, yield-curve filters invalid yields, and fear-greed whitelists fields", async () => {
  const { call } = setup();
  const newsJson = await (await call("news")).json();
  expect(newsJson.items.map((n: { url: string }) => n.url)).toEqual([
    "https://example.org/b",
    "https://example.org/a",
  ]);
  const ycJson = await (await call("yield-curve")).json();
  expect(ycJson.points).toEqual([
    { tenor: "USGG2YR:IND", yield: 4.82, date: "Dec/18" },
    { tenor: "USGG10YR:IND", yield: 4.98, date: "Dec/18" },
  ]);
  const fgJson = await (await call("fear-greed")).json();
  expect(fgJson).toEqual({
    score: 63.8,
    label: "greed",
    date: "2026-12-20T00:00:00Z",
    components: {
      momentum: 49.4,
      news_risk: 59.4,
      safe_haven: 50.1,
      volatility: 100,
    },
  });
});
test("reject invalid resources, traversal, invalid intervals before upstream", async () => {
  const { call } = setup();
  for (const url of [
    "other",
    "candles?symbol=../bad&timeframe=1h",
    "candles?symbol=X&timeframe=3m",
  ])
    expect((await call(url)).status).toBe(400);
  expect(
    await (await call("candles?symbol=BTCUSDT_PERP&timeframe=1h")).json(),
  ).toEqual({ symbol: "BTCUSDT_PERP", timeframe: "1h", candles: [] });
});
test("no key, rejected credentials and quota are distinct and sanitized", async () => {
  expect((await setup("").call("prices")).status).toBe(503);
  expect(await (await setup("test", 401).call("prices")).json()).toEqual({
    code: "auth",
  });
  const { calls, call } = setup("test", 429);
  expect((await call("prices")).status).toBe(429);
  expect((await call("prices")).headers.get("Retry-After")).toBe("30");
  expect(calls()).toBe(1);
});
test("coalesce, cache and whitelist price fields", async () => {
  const { call, calls } = setup();
  await Promise.all([call("prices"), call("prices")]);
  expect(await (await call("prices")).json()).toEqual({
    items: [{ symbol: "ABC", price: 1 }],
  });
  expect(calls()).toBe(1);
});

test("createTicketHandler mints uncached tickets, enforces origin, and sanitizes errors", async () => {
  let calls = 0;
  const makeHandler = (
    key = "test",
    impl?: () => Promise<{
      ticket: string;
      ws_url?: string;
      expires_in?: number;
    }>,
  ) =>
    createTicketHandler(
      () => key,
      () => ({
        ws: {
          async createTicket() {
            calls++;
            if (impl) return impl();
            return { ticket: `ticket-${calls}`, ws_url: "wss://stream.example.org/ws" };
          },
        },
      }),
      "wss://default.example.org/api/v1/ws",
    );

  const handler = makeHandler();
  const r1 = await handler(
    new Request("http://localhost:3000/api/market/ws-ticket", {
      method: "POST",
      headers: { Origin: "http://localhost:3000" },
    }),
  );
  expect(r1.status).toBe(200);
  expect(r1.headers.get("Cache-Control")).toBe("no-store");
  expect(await r1.json()).toEqual({
    ticket: "ticket-1",
    wsUrl: "wss://stream.example.org/ws",
  });

  const r2 = await handler(
    new Request("http://localhost:3000/api/market/ws-ticket", {
      method: "POST",
    }),
  );
  expect(await r2.json()).toEqual({
    ticket: "ticket-2",
    wsUrl: "wss://stream.example.org/ws",
  });
  expect(calls).toBe(2);

  // Reject cross-origin requests
  const cross = await handler(
    new Request("http://localhost:3000/api/market/ws-ticket", {
      method: "POST",
      headers: { Origin: "https://evil.example" },
    }),
  );
  expect(cross.status).toBe(403);
  expect(await cross.json()).toEqual({ code: "forbidden" });

  // Fallback non-wss upstream URL to default
  const fallbackUrl = makeHandler("test", async () => ({
    ticket: "t-unsafe",
    ws_url: "ws://insecure.example.org/ws",
  }));
  const r3 = await fallbackUrl(
    new Request("http://localhost:3000/api/market/ws-ticket", { method: "POST" }),
  );
  expect(await r3.json()).toEqual({
    ticket: "t-unsafe",
    wsUrl: "wss://default.example.org/api/v1/ws",
  });

  // Missing key -> 503
  expect(
    (
      await makeHandler("")(
        new Request("http://localhost:3000/api/market/ws-ticket", {
          method: "POST",
        }),
      )
    ).status,
  ).toBe(503);

  // Auth error -> 502 auth
  const authErr = makeHandler("test", async () => {
    throw { statusCode: 401, message: "secret" };
  });
  const r4 = await authErr(
    new Request("http://localhost:3000/api/market/ws-ticket", { method: "POST" }),
  );
  expect(r4.status).toBe(502);
  expect(await r4.json()).toEqual({ code: "auth" });

  // Quota error -> 429 quota + Retry-After
  const quotaErr = makeHandler("test", async () => {
    throw { statusCode: 429, retryAfterSeconds: 45 };
  });
  const r5 = await quotaErr(
    new Request("http://localhost:3000/api/market/ws-ticket", { method: "POST" }),
  );
  expect(r5.status).toBe(429);
  expect(r5.headers.get("Retry-After")).toBe("45");
  expect(await r5.json()).toEqual({ code: "quota" });
});

test("createTicketHandler validates Origin against Host and X-Forwarded-Host when standalone binds 0.0.0.0", async () => {
  const handler = createTicketHandler(
    () => "test",
    () => ({
      ws: {
        async createTicket() {
          return {
            ticket: "ticket-docker",
            ws_url: "wss://stream.example.org/ws",
          };
        },
      },
    }),
    "wss://default.example.org/api/v1/ws",
  );

  const okHost = await handler(
    new Request("http://0.0.0.0:5000/api/market/ws-ticket", {
      method: "POST",
      headers: {
        Host: "localhost:5000",
        Origin: "http://localhost:5000",
        "Sec-Fetch-Site": "same-origin",
      },
    }),
  );
  expect(okHost.status).toBe(200);

  const okProxy = await handler(
    new Request("http://0.0.0.0:5000/api/market/ws-ticket", {
      method: "POST",
      headers: {
        Host: "orca-web:5000",
        "X-Forwarded-Host": "orca.example.com:443, proxy-internal:8080",
        Origin: "https://orca.example.com",
      },
    }),
  );
  expect(okProxy.status).toBe(200);

  const badOrigin = await handler(
    new Request("http://0.0.0.0:5000/api/market/ws-ticket", {
      method: "POST",
      headers: {
        Host: "localhost:5000",
        Origin: "https://evil.example",
      },
    }),
  );
  expect(badOrigin.status).toBe(403);

  const badFetchSite = await handler(
    new Request("http://0.0.0.0:5000/api/market/ws-ticket", {
      method: "POST",
      headers: {
        Host: "localhost:5000",
        Origin: "http://localhost:5000",
        "Sec-Fetch-Site": "cross-site",
      },
    }),
  );
  expect(badFetchSite.status).toBe(403);
});

test("news preserves publisher logos as contain, ranks editorial media first, falls back to getLatest, and refuses cache downgrade", async () => {
  let latestCalls = 0;
  let getNewsMode: "empty" | "rich" = "empty";
  const read = createReader(
    () => "test",
    () => ({
      market: {
        async getPrices() {
          return { items: [], total: 0 };
        },
        async getSymbols() {
          return { items: [], total: 0 };
        },
        async getCandles(symbol, options) {
          return {
            symbol,
            timeframe: options!.timeframe!,
            candles: [],
            count: 0,
          };
        },
      },
      news: {
        async getNews() {
          if (getNewsMode === "empty") return { items: [], total: 0 };
          return {
            total: 2,
            items: [
              {
                id: "fx1",
                summary: "",
                title: "FXStreet CHF outlook",
                source: "FXStreet",
                media_url:
                  "https://editorial.fxsstatic.com/images/i/usd-chf-002.jpg",
                url: "https://www.fxstreet.com/chf",
                published_at: "2026-12-20T04:00:00Z",
              },
              {
                id: "fx2",
                summary: "",
                title: "FXStreet BoJ outlook",
                source: "FXStreet",
                media_url:
                  "https://editorial.fxsstatic.com/images/i/discover-81.png",
                url: "https://www.fxstreet.com/boj",
                published_at: "2026-12-20T03:00:00Z",
              },
            ],
          };
        },
        async getLatest() {
          latestCalls++;
          if (getNewsMode === "empty" && latestCalls > 1) return { items: [] };
          return {
            items: [
              {
                title: "Expert advice\u2014how markets react",
                source_name: "CNBC",
                media_url:
                  "https://image.cnbcfm.com/api/v1/image/108574638-photo.jpeg",
                url: "https://www.cnbc.com/a",
                published_at: "2026-12-20T01:00:00Z",
              },
              {
                title: "Reuters story with logo banner",
                source_name: "Reuters",
                media_url:
                  "https://static2.finnhub.io/file/finnhub/logo/reuters_logo.jpeg",
                original_url: "https://example.org/r",
                published_at: null,
                processed_at: "2026-12-20T02:00:00Z",
              },
              {
                title: "Bloomberg logo story",
                source_name: "Investing.com - Forex News",
                media_url:
                  "https://data.bloomberglp.com/company/sites/2/2019/01/logobbg-wht.png",
                url: "https://example.org/b",
                published_at: "2026-12-20T03:00:00Z",
              },
            ],
          };
        },
      },
    }),
  );

  const r1 = await read(new Request("http://localhost/news"), "news");
  expect(r1.status).toBe(200);
  const j1 = await r1.json();
  expect(latestCalls).toBe(1);
  expect(j1.items).toEqual([
    {
      title: "Expert advice - how markets react",
      source: "CNBC",
      url: "https://www.cnbc.com/a",
      published_at: "2026-12-20T01:00:00Z",
      image: "https://image.cnbcfm.com/api/v1/image/108574638-photo.jpeg",
      imageFit: "cover",
    },
    {
      title: "Bloomberg logo story",
      source: "Investing.com",
      url: "https://example.org/b",
      published_at: "2026-12-20T03:00:00Z",
      image:
        "https://data.bloomberglp.com/company/sites/2/2019/01/logobbg-wht.png",
      imageFit: "contain",
    },
    {
      title: "Reuters story with logo banner",
      source: "Reuters",
      url: "https://example.org/r",
      published_at: "2026-12-20T02:00:00Z",
      image: "https://static2.finnhub.io/file/finnhub/logo/reuters_logo.jpeg",
      imageFit: "contain",
    },
  ]);

  // After degraded TTL (15s), upgrade to richer batch from getNews()
  const origNow = Date.now;
  try {
    getNewsMode = "rich";
    Date.now = () => origNow() + 20000;
    const r2 = await read(new Request("http://localhost/news"), "news");
    const j2 = await r2.json();
    expect(j2.items.some((x: { url: string }) => x.url === "https://www.fxstreet.com/chf")).toBe(true);

    // Later empty fetch must NOT downgrade richer lastGoodNews
    getNewsMode = "empty";
    Date.now = () => origNow() + 200000;
    const r3 = await read(new Request("http://localhost/news"), "news");
    const j3 = await r3.json();
    expect(j3.items.some((x: { url: string }) => x.url === "https://www.fxstreet.com/chf")).toBe(true);
  } finally {
    Date.now = origNow;
  }
});
