import {
  AuthenticationError,
  PiaClient,
  RateLimitError,
  TimeoutError,
  type Timeframe,
} from "@piaa/sdk";

const DEFAULT_WS_URL = "wss://api-engine.wign.dev/api/v1/ws";
import {
  normalizeBars,
  parseInterval,
  validSymbol,
  type Headline,
  type Instrument,
} from "./market";
import {
  cleanNewsSource,
  isPublisherLogoUrl,
  selectTopStories,
} from "./news-art";
import { safeArticle } from "./overview";

type Provider = {
  market: Pick<PiaClient["market"], "getPrices" | "getSymbols" | "getCandles">;
  news: Pick<PiaClient["news"], "getNews"> &
    Partial<Pick<PiaClient["news"], "getLatest">>;
  fixedIncome?: Pick<PiaClient["fixedIncome"], "getYieldCurve">;
  macro?: Pick<PiaClient["macro"], "getFearGreed">;
  ws?: Pick<PiaClient["ws"], "createTicket">;
};

function extractNewsItems(raw: unknown): Record<string, unknown>[] {
  if (!raw || typeof raw !== "object") return [];
  const obj = raw as Record<string, unknown>;
  const list = Array.isArray(obj.items)
    ? obj.items
    : Array.isArray(obj.articles)
      ? obj.articles
      : Array.isArray(obj.events)
        ? obj.events
        : [];
  return list.filter(
    (item): item is Record<string, unknown> =>
      Boolean(item) && typeof item === "object",
  );
}
const ttl = {
  prices: 15000,
  candles: 15000,
  symbols: 300000,
  news: 120000,
  "yield-curve": 300000,
  "fear-greed": 300000,
};
type Resource = keyof typeof ttl;

async function fetchResource(
  client: Provider,
  resource: Resource,
  symbol: string,
  timeframe: Timeframe | null,
) {
  switch (resource) {
    case "prices": {
      const { items } = await client.market.getPrices();
      return {
        items: items
          .filter(
            (q) =>
              q.symbol && validSymbol(q.symbol) && Number.isFinite(q.price),
          )
          .map((q) => {
            const ms =
              "timestamp_ms" in q && typeof q.timestamp_ms === "number"
                ? q.timestamp_ms
                : undefined;
            const { symbol, price, asset_type, change_24h_pct, received_at } =
              q;
            return {
              symbol,
              price,
              asset_type,
              change_24h_pct,
              received_at,
              timestamp: ms ?? q.timestamp,
            };
          }),
      };
    }
    case "symbols": {
      const catalog = new Map<string, Instrument>();
      for (let offset = 0; offset < 5000; ) {
        const { items, total } = await client.market.getSymbols({
          limit: 500,
          offset,
        });
        for (const {
          symbol,
          name,
          asset_type,
          exchange,
          price_precision,
          is_active,
        } of items) {
          if (is_active !== false && symbol && validSymbol(symbol))
            catalog.set(symbol, {
              symbol,
              name,
              asset_type,
              exchange,
              price_precision,
            });
        }
        offset += items.length;
        if (!items.length || offset >= total) break;
      }
      return { items: [...catalog.values()] };
    }
    case "news": {
      const collected: Headline[] = [];
      const normalize = (rawList: Record<string, unknown>[]) => {
        for (const n of rawList) {
          const rawTitle =
            typeof n.title === "string" && n.title.trim()
              ? n.title
              : typeof n.original_title === "string"
                ? n.original_title
                : "";
          if (!rawTitle.trim()) continue;
          const title = rawTitle.replace(/\s*\u2014\s*/g, " - ").trim();
          const url =
            typeof n.url === "string" && n.url.trim()
              ? n.url.trim()
              : typeof n.original_url === "string"
                ? n.original_url.trim()
                : "";
          const published_at =
            typeof n.published_at === "string" && n.published_at.trim()
              ? n.published_at.trim()
              : typeof n.processed_at === "string"
                ? n.processed_at.trim()
                : "";
          const source = cleanNewsSource(n.source || n.source_name);
          const rawImage = n.media_url ?? n.image_url ?? n.image;
          const image = safeArticle(
            typeof rawImage === "string" ? rawImage.trim() : "",
          );

          collected.push({
            title,
            published_at,
            source,
            url,
            ...(image
              ? {
                  image,
                  imageFit: isPublisherLogoUrl(image) ? "contain" : "cover",
                }
              : {}),
          });
        }
      };

      const hasLatest = Boolean(client.news.getLatest);
      try {
        normalize(
          extractNewsItems(await client.news.getNews({ timeoutMs: 5500 })),
        );
      } catch (e) {
        if (!hasLatest) throw e;
      }

      if (collected.length === 0 && hasLatest) {
        try {
          normalize(
            extractNewsItems(await client.news.getNews({ timeoutMs: 5500 })),
          );
        } catch {
          /* Fall through to getLatest(). */
        }
      }

      const richCount = collected.filter(
        (item) => item.image && item.imageFit !== "contain",
      ).length;

      if (richCount < 6 && client.news.getLatest) {
        try {
          normalize(
            extractNewsItems(await client.news.getLatest({ timeoutMs: 5000 })),
          );
        } catch {
          /* Keep any items already collected from getNews(). */
        }
      }

      return { items: selectTopStories(collected, 12) };
    }
    case "yield-curve": {
      if (!client.fixedIncome) return { points: [] };
      const data = await client.fixedIncome.getYieldCurve();
      const rawPoints = Array.isArray(data?.points) ? data.points : [];
      return {
        points: rawPoints
          .filter(
            (p) =>
              p &&
              typeof p.tenor === "string" &&
              typeof p.yield === "number" &&
              Number.isFinite(p.yield),
          )
          .map((p) => ({
            tenor: p.tenor,
            yield: p.yield,
            date: typeof p.date === "string" ? p.date : undefined,
          })),
      };
    }
    case "fear-greed": {
      if (!client.macro) return null;
      const raw = (await client.macro.getFearGreed()) as unknown as Record<
        string,
        unknown
      > | null;
      if (!raw || typeof raw.score !== "number" || !Number.isFinite(raw.score))
        return null;
      const c =
        raw.components && typeof raw.components === "object"
          ? (raw.components as Record<string, unknown>)
          : {};
      const pick = (v: unknown) =>
        typeof v === "number" && Number.isFinite(v) ? v : undefined;
      return {
        score: raw.score,
        label:
          typeof raw.label === "string"
            ? raw.label
            : typeof raw.rating === "string"
              ? raw.rating
              : "neutral",
        date:
          typeof raw.date === "string"
            ? raw.date
            : typeof raw.timestamp === "string"
              ? raw.timestamp
              : undefined,
        components: {
          momentum: pick(c.momentum),
          news_risk: pick(c.news_risk),
          safe_haven: pick(c.safe_haven),
          volatility: pick(c.volatility),
        },
      };
    }
    case "candles": {
      const data = await client.market.getCandles(symbol, {
        timeframe: timeframe!,
        limit: 300,
      });
      if (data.symbol !== symbol || data.timeframe !== timeframe)
        throw Error("Mismatched history");
      return { symbol, timeframe, candles: normalizeBars(data.candles) };
    }
  }
}

function error(code: string, status: number, seconds?: number) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (seconds) headers.set("Retry-After", String(seconds));
  return Response.json({ code }, { status, headers });
}

export function createReader(
  getKey: () => string | undefined,
  connect: (key: string) => Provider,
) {
  type Entry = { expires: number; data: ReturnType<typeof fetchResource> };
  const cache = new Map<string, Entry>();
  let cooldown = 0;
  let client: Provider | undefined;
  let lastGoodNews: { items: Headline[]; richCount: number } | undefined;
  return async function readMarket(
    request: Request,
    resource: string,
  ): Promise<Response> {
    if (!Object.hasOwn(ttl, resource)) return error("invalid", 400);
    const type = resource as Resource;
    const query = new URL(request.url).searchParams;
    const symbol =
      type === "candles" ? (query.get("symbol") ?? "").toUpperCase() : "";
    const timeframe =
      type === "candles" ? parseInterval(query.get("timeframe") ?? "") : null;
    if (type === "candles" && (!validSymbol(symbol) || !timeframe))
      return error("invalid", 400);
    const key = getKey()?.trim();
    if (!key) return error("configuration", 503);
    const id = `${type}/${symbol}/${timeframe}`;
    let entry = cache.get(id);
    try {
      if (!entry || entry.expires <= Date.now()) {
        if (cooldown > Date.now())
          return error("quota", 429, Math.ceil((cooldown - Date.now()) / 1000));
        client ??= connect(key);
        cache.delete(id);
        if (cache.size >= 128) cache.delete(cache.keys().next().value!);
        entry = {
          expires: Infinity,
          data: fetchResource(client, type, symbol, timeframe),
        };
        cache.set(id, entry);
      }
      const result = await entry.data;
      if (type === "news") {
        const newsResult = result as { items?: Headline[] };
        const items = Array.isArray(newsResult?.items) ? newsResult.items : [];
        const richCount = items.filter(
          (item) => item.image && item.imageFit !== "contain",
        ).length;
        if (
          items.length > 0 &&
          (!lastGoodNews ||
            richCount >= lastGoodNews.richCount ||
            (richCount === lastGoodNews.richCount &&
              items.length > lastGoodNews.items.length))
        ) {
          lastGoodNews = { items, richCount };
          if (entry.expires === Infinity) {
            entry.expires = Date.now() + (richCount >= 6 ? ttl.news : 15000);
          }
        } else if (lastGoodNews) {
          if (entry.expires === Infinity) entry.expires = Date.now() + 15000;
          return Response.json(
            { items: lastGoodNews.items },
            { headers: { "Cache-Control": "no-store" } },
          );
        } else if (entry.expires === Infinity) {
          entry.expires = Date.now() + 5000;
        }
      } else if (entry.expires === Infinity) {
        entry.expires = Date.now() + ttl[type];
      }
      return Response.json(result, {
        headers: { "Cache-Control": "no-store" },
      });
    } catch (e) {
      if (cache.get(id) === entry) cache.delete(id);
      const { statusCode, retryAfterSeconds } = (e ?? {}) as {
        statusCode?: number;
        retryAfterSeconds?: number;
      };
      if (
        e instanceof AuthenticationError ||
        statusCode === 401 ||
        statusCode === 403
      )
        return error("auth", 502);
      if (e instanceof RateLimitError || statusCode === 429) {
        const wait = Math.max(1, Math.ceil(retryAfterSeconds || 60));
        cooldown = Math.max(cooldown, Date.now() + wait * 1000);
        return error("quota", 429, wait);
      }
      if (e instanceof TimeoutError || statusCode === 504)
        return error("timeout", 504);
      return error("upstream", 502);
    }
  };
}

// SDK 1.3.16 parses only numeric Retry-After headers. Normalize HTTP dates too.
export async function fetchPia(
  input: RequestInfo | URL,
  init?: RequestInit,
  send: (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => Promise<Response> = fetch,
) {
  const response = await send(input, init);
  const retry = response.headers.get("retry-after");
  if (response.status !== 429 || !retry || /^\d+$/.test(retry)) return response;
  const deadline = Date.parse(retry);
  if (!Number.isFinite(deadline)) return response;
  const headers = new Headers(response.headers);
  headers.set(
    "retry-after",
    String(Math.max(1, Math.ceil((deadline - Date.now()) / 1000))),
  );
  return new Response(response.body, { status: 429, headers });
}

function safeWsUrl(candidate: unknown, fallback: string) {
  if (typeof candidate !== "string" || !candidate.trim()) return fallback;
  try {
    const parsed = new URL(candidate.trim());
    if (parsed.protocol !== "wss:" || parsed.username || parsed.password) {
      return fallback;
    }
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return fallback;
  }
}

function normalizedHost(raw: string, protocol: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || /[\s/\\@]/.test(trimmed)) return null;
  try {
    return new URL(`${protocol}//${trimmed}`).host.toLowerCase();
  } catch {
    return null;
  }
}

function sameOrigin(request: Request) {
  if (request.headers.get("sec-fetch-site")?.toLowerCase() === "cross-site") {
    return false;
  }
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const originUrl = new URL(origin);
    if (originUrl.protocol !== "http:" && originUrl.protocol !== "https:") {
      return false;
    }
    const forwardedHost = request.headers
      .get("x-forwarded-host")
      ?.split(",")[0]
      ?.trim();
    const rawHost =
      forwardedHost ||
      request.headers.get("host")?.trim() ||
      new URL(request.url).host;
    const expectedHost = normalizedHost(rawHost, originUrl.protocol);
    return (
      expectedHost !== null && originUrl.host.toLowerCase() === expectedHost
    );
  } catch {
    return false;
  }
}

export function createTicketHandler(
  getKey: () => string | undefined,
  connect: (key: string) => Pick<Provider, "ws">,
  defaultWsUrl = DEFAULT_WS_URL,
) {
  let cooldown = 0;
  let client: Pick<Provider, "ws"> | undefined;
  return async function handleTicket(request: Request): Promise<Response> {
    if (!sameOrigin(request)) return error("forbidden", 403);
    const key = getKey()?.trim();
    if (!key) return error("configuration", 503);
    if (cooldown > Date.now()) {
      return error("quota", 429, Math.ceil((cooldown - Date.now()) / 1000));
    }
    try {
      client ??= connect(key);
      const res = await client.ws?.createTicket();
      const ticket = typeof res?.ticket === "string" ? res.ticket.trim() : "";
      if (!ticket) return error("upstream", 502);
      const payload = {
        ticket,
        wsUrl: safeWsUrl(res?.ws_url, defaultWsUrl),
        ...(typeof res?.expires_in === "number"
          ? { expiresIn: res.expires_in }
          : {}),
      };
      return Response.json(payload, {
        headers: { "Cache-Control": "no-store" },
      });
    } catch (e) {
      const { statusCode, retryAfterSeconds } = (e ?? {}) as {
        statusCode?: number;
        retryAfterSeconds?: number;
      };
      if (
        e instanceof AuthenticationError ||
        statusCode === 401 ||
        statusCode === 403
      )
        return error("auth", 502);
      if (e instanceof RateLimitError || statusCode === 429) {
        const wait = Math.max(1, Math.ceil(retryAfterSeconds || 60));
        cooldown = Math.max(cooldown, Date.now() + wait * 1000);
        return error("quota", 429, wait);
      }
      if (e instanceof TimeoutError || statusCode === 504)
        return error("timeout", 504);
      return error("upstream", 502);
    }
  };
}

export const readMarket = createReader(
  () => process.env.PIA_API_KEY,
  (apiKey) =>
    new PiaClient({
      apiKey,
      maxRetries: 0,
      timeoutMs: 10000,
      fetch: fetchPia as typeof fetch,
    }),
);

export const createWsTicket = createTicketHandler(
  () => process.env.PIA_API_KEY,
  (apiKey) =>
    new PiaClient({
      apiKey,
      maxRetries: 0,
      timeoutMs: 10000,
      fetch: fetchPia as typeof fetch,
    }),
);
