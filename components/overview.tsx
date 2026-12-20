"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { IconDeviceDesktop, IconDownload } from "@tabler/icons-react";
import type { Headline } from "@/lib/market";
import {
  epoch,
  formatChange,
  formatPrice,
  safeArticle,
  stamp,
  type Row,
} from "@/lib/overview";
import {
  HOME_CATEGORIES,
  RELEASE_INFO,
  categoryForAsset,
  cleanSymbol,
  getSymbolMeta,
  pickCategoryRows,
} from "@/lib/symbols";
import { DesktopDownload } from "./desktop-download";
import { HomeAreaChart } from "./home-area-chart";
import { HomeShowcaseChart } from "./home-showcase-chart";
import { MacroCards } from "./macro-cards";
import { Notice, useDesk } from "./market-shell";
import { smoothScrollTo } from "./smooth-scroll";
import { SymbolEmblem } from "./symbol-emblem";
import { useMarket } from "./use-market";

export function Change({ value }: { value?: number }) {
  if (value == null || !Number.isFinite(value)) return null;
  return (
    <span className={value > 0 ? "gain" : value < 0 ? "loss" : ""}>
      {formatChange(value)}
    </span>
  );
}

export function QuoteRow({
  row,
  showTime = false,
  afterSelect,
}: {
  row: Row;
  showTime?: boolean;
  afterSelect?: () => void;
}) {
  const { symbol, select } = useDesk();
  return (
    <button
      className="row"
      onClick={() => {
        select(row.symbol);
        afterSelect?.();
      }}
      aria-pressed={symbol === row.symbol}
    >
      <span>
        <b>{cleanSymbol(row.symbol)}</b>
        <small>
          {row.name && row.name !== row.symbol
            ? row.name
            : row.symbol.endsWith("_PERP")
              ? "Perpetual futures"
              : row.asset_type || row.symbol}
        </small>
      </span>
      <span>
        {formatPrice(row.price, row.price_precision)}
        <small>
          {!showTime && Number.isFinite(row.change_24h_pct) ? (
            <Change value={row.change_24h_pct} />
          ) : (
            stamp(epoch(row), true)
          )}
        </small>
      </span>
    </button>
  );
}

function TickerRow({
  row,
  active,
  onSelect,
}: {
  row: Row;
  active: boolean;
  onSelect: (symbol: string) => void;
}) {
  const meta = getSymbolMeta(row);
  const ts = epoch(row);
  const hasChange = Number.isFinite(row.change_24h_pct);
  return (
    <button
      className="tv-ticker-row"
      aria-pressed={active}
      onClick={() => onSelect(row.symbol)}
    >
      <span className="tv-tr-left">
        <SymbolEmblem row={row} size="sm" />
        <span className="tv-tr-meta">
          <span className="tv-tr-name">{meta.label}</span>
          <span className="tv-ticker-pill" style={{ width: "fit-content" }}>
            {cleanSymbol(row.symbol)}
          </span>
        </span>
      </span>
      <span className="tv-tr-right tv-tabnum">
        <span className="tv-tr-price">
          {formatPrice(row.price, row.price_precision)}{" "}
          {meta.unit && <span className="tv-unit">{meta.unit}</span>}
        </span>
        {hasChange ? (
          <span
            className={`tv-tr-sub ${
              (row.change_24h_pct ?? 0) >= 0 ? "tv-up" : "tv-down"
            }`}
          >
            {formatChange(row.change_24h_pct!)}
          </span>
        ) : (
          <span className="tv-tr-sub">
            {ts ? stamp(ts, true).replace(/,.*$/, "") : "Quote"}
          </span>
        )}
      </span>
    </button>
  );
}

function NewsCard({ item }: { item: Headline }) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImg = Boolean(item.image) && !imgFailed;
  const isLogo = item.imageFit === "contain";
  const ts = item.published_at ? Date.parse(item.published_at) : 0;
  const dateText = ts ? stamp(ts) : "Recent";
  const url = safeArticle(item.url);

  const inner = (
    <>
      {showImg ? (
        <div className={`tv-news-media${isLogo ? " is-logo" : ""}`}>
          <Image
            src={item.image!}
            alt=""
            width={640}
            height={360}
            unoptimized
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
          />
        </div>
      ) : (
        <div className="tv-news-media is-fallback" aria-hidden="true">
          <span className="tv-news-fallback-brand">{item.source || "PIA"}</span>
          <span className="tv-news-fallback-tag">Market wire</span>
        </div>
      )}
      <div className="tv-news-meta">
        <span className="tv-news-source">{item.source || "PIA"}</span>
        <span className="tv-news-time tv-tabnum">{dateText}</span>
      </div>
      <h3>{item.title}</h3>
    </>
  );

  return url ? (
    <a className="tv-news-card" href={url} target="_blank" rel="noreferrer">
      {inner}
    </a>
  ) : (
    <div className="tv-news-card">{inner}</div>
  );
}

function TopStories() {
  const news = useMarket<{ items: Headline[] }>("/api/market/news", 60000);
  const items = (news.data?.items ?? []).slice(0, 6);

  return (
    <section className="tv-band" id="news" aria-labelledby="news-title">
      <div className="tv-news-head">
        <h2 className="tv-sec-title" id="news-title">
          Top stories ›
        </h2>
        <span className="tv-card-sub">
          {items.length
            ? `${items.length} headlines · PIA SDK`
            : "Financial wire · PIA SDK"}
        </span>
      </div>
      <Notice state={news} label="news" />
      {news.loading && items.length === 0 && (
        <div className="tv-news-grid" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="tv-news-skeleton">
              <div className="tv-news-skel-media" />
              <div className="tv-news-skel-meta" />
              <div className="tv-news-skel-line" />
              <div className="tv-news-skel-line is-short" />
            </div>
          ))}
        </div>
      )}
      {!news.loading && !news.error && items.length === 0 && (
        <div className="tv-empty-state">No headlines published right now.</div>
      )}
      {items.length > 0 && (
        <div className="tv-news-grid">
          {items.map((n, i) => (
            <NewsCard key={n.url || `${n.title}-${i}`} item={n} />
          ))}
        </div>
      )}
    </section>
  );
}

export function Overview() {
  const { rows, prices, realtime, symbol, select } = useDesk();
  const { ensureSubscribed } = realtime;
  const [category, setCategory] = useState<string>("Indices");
  const [windowHours, setWindowHours] = useState<12 | 24 | 48>(48);
  const [chartDelta, setChartDelta] = useState<number | null>(null);

  const handleDelta = useCallback((d: number | null) => {
    setChartDelta(d);
  }, []);

  const quoted = rows.filter((r) => r.price != null);
  const currentCat =
    HOME_CATEGORIES.find((c) => c.id === category) ?? HOME_CATEGORIES[0];
  const categoryRows = pickCategoryRows(quoted, currentCat.id, 6);

  const activeRow =
    rows.find((r) => r.symbol === symbol) ??
    categoryRows[0] ??
    quoted[0] ?? { symbol: "BTCUSDT_PERP" };
  const activeMeta = getSymbolMeta(activeRow);
  const activeTs = epoch(activeRow);

  const selectAndScroll = (sym: string, shouldScroll = false) => {
    select(sym);
    const target = rows.find((r) => r.symbol === sym);
    if (target?.asset_type) {
      setCategory(categoryForAsset(target.asset_type));
    }
    if (shouldScroll) {
      smoothScrollTo("#markets");
    }
  };

  const stockPanel = pickCategoryRows(quoted, "Stocks", 4);
  const cryptoPanel = pickCategoryRows(quoted, "Crypto", 4);
  const futuresPanel = pickCategoryRows(quoted, "Futures", 4);
  const forexIndicesPanel = [
    ...pickCategoryRows(quoted, "Indices", 2),
    ...pickCategoryRows(quoted, "Forex", 2),
  ].slice(0, 4);

  const visibleSymbolsKey = [
    activeRow.symbol,
    ...categoryRows.map((r) => r.symbol),
    ...stockPanel.map((r) => r.symbol),
    ...cryptoPanel.map((r) => r.symbol),
    ...futuresPanel.map((r) => r.symbol),
    ...forexIndicesPanel.map((r) => r.symbol),
  ].join(",");

  useEffect(() => {
    if (visibleSymbolsKey) ensureSubscribed(visibleSymbolsKey.split(","));
  }, [visibleSymbolsKey, ensureSubscribed]);

  const multiPanels = [
    { heading: "US stocks ›", items: stockPanel },
    { heading: "Crypto ›", items: cryptoPanel },
    { heading: "Futures and commodities ›", items: futuresPanel },
    { heading: "Forex and indices ›", items: forexIndicesPanel },
  ];

  return (
    <>
      {/* 1. Dark Cinematic Hero with Real Black Hole Artwork */}
      <section className="tv-hero" id="top" aria-label="Introduction">
        <Image
          className="tv-hero-bg"
          src="/orca-black-hole.jpg"
          width={2000}
          height={1125}
          priority
          unoptimized
          alt=""
        />
        <div className="tv-hero-scrim" aria-hidden="true" />
        <motion.div
          className="tv-hero-content"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        >
          <h1>Where precision meets markets</h1>
          <p className="tv-hero-sub">
            Live multi-asset market data, Supercharts, and a native Rust desktop
            terminal.
          </p>
          <div className="tv-hero-actions">
            <a className="tv-slant-btn" href="#download">
              <IconDownload size={17} aria-hidden />
              Download Desktop
            </a>
            <Link
              className="tv-ghost-dark"
              href={`/chart?${new URLSearchParams({
                symbol: activeRow.symbol,
                timeframe: "1h",
              })}`}
            >
              Open Supercharts
            </Link>
          </div>
          <p className="tv-hero-note">
            {RELEASE_INFO.platform} · v{RELEASE_INFO.version}
          </p>
        </motion.div>
      </section>

      {/* 2. Dark Supercharged Supercharts Showcase */}


      {/* 3. Iconic Curved White Sheet */}
      <main className="tv-sheet">
        <div className="tv-container">
          <section id="markets" aria-labelledby="markets-title">
            <div className="tv-sec-head">
              <a className="tv-sec-title" href="#markets" id="markets-title">
                Market summary ›
              </a>
              <span className="tv-live-badge" role="status">
                <span
                  className={
                    realtime.status === "live"
                      ? "tv-live-dot is-live"
                      : prices.error || realtime.status === "reconnecting"
                        ? "tv-live-dot is-warn"
                        : "tv-live-dot"
                  }
                />
                <span>
                  {prices.loading && !quoted.length
                    ? "Connecting to PIA SDK…"
                    : realtime.status === "live"
                      ? `Live WebSocket · ${quoted.length} symbols`
                      : realtime.status === "connecting" ||
                          realtime.status === "reconnecting"
                        ? `Connecting stream · ${quoted.length} symbols`
                        : prices.error
                          ? "Reconnecting PIA SDK"
                          : `Live PIA SDK · ${quoted.length} symbols`}
                </span>
              </span>
            </div>

            <div className="tv-pills" role="group" aria-label="Market category">
              {HOME_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  className="tv-pill"
                  aria-pressed={currentCat.id === cat.id}
                  onClick={() => {
                    setCategory(cat.id);
                    const nextRows = pickCategoryRows(quoted, cat.id, 1);
                    if (nextRows[0]) select(nextRows[0].symbol);
                  }}
                >
                  {cat.id}
                </button>
              ))}
            </div>

            <div className="tv-summary-grid">
              <div className="tv-card">
                <div className="tv-featured-head">
                  <div className="tv-sym-identity">
                    <SymbolEmblem row={activeRow} size="md" />
                    <div>
                      <div className="tv-sym-name-row">
                        <h3>{activeMeta.label}</h3>
                        <span className="tv-ticker-pill">
                          {cleanSymbol(activeRow.symbol)}
                        </span>
                      </div>
                      <div className="tv-card-sub">
                        {(activeRow.asset_type ?? "market").toUpperCase()} · 1h
                        history
                      </div>
                    </div>
                  </div>
                  <Link
                    className="tv-open-link"
                    href={`/chart?${new URLSearchParams({
                      symbol: activeRow.symbol,
                      timeframe: "1h",
                    })}`}
                  >
                    Open Supercharts ›
                  </Link>
                </div>

                <div className="tv-feat-price-row tv-tabnum">
                  <span className="tv-feat-price">
                    {activeRow.price != null
                      ? formatPrice(activeRow.price, activeRow.price_precision)
                      : prices.loading
                        ? "Loading…"
                        : "N/A"}
                  </span>
                  {activeMeta.unit && (
                    <span className="tv-unit">{activeMeta.unit}</span>
                  )}
                  {chartDelta != null && (
                    <span
                      className={`tv-feat-delta ${
                        chartDelta >= 0 ? "tv-up" : "tv-down"
                      }`}
                    >
                      {formatChange(chartDelta)} ({windowHours}h)
                    </span>
                  )}
                </div>

                <div className="tv-win-row">
                  <div className="tv-win-group" role="group" aria-label="Window">
                    {([12, 24, 48] as const).map((w) => (
                      <button
                        key={w}
                        className="tv-win-btn"
                        aria-pressed={windowHours === w}
                        onClick={() => setWindowHours(w)}
                      >
                        {w}h
                      </button>
                    ))}
                  </div>
                  <span className="tv-card-sub">
                    {activeTs ? stamp(activeTs) : ""}
                  </span>
                </div>

                <HomeAreaChart
                  symbol={activeRow.symbol}
                  windowHours={windowHours}
                  pricePrecision={activeRow.price_precision}
                  fallbackPrice={activeRow.price}
                  onDeltaChange={handleDelta}
                />
              </div>

              <div className="tv-card tv-list-card">
                <div className="tv-list-card-head">{currentCat.heading}</div>
                {prices.loading && !categoryRows.length ? (
                  <div className="tv-empty-state" style={{ margin: "0 16px" }}>
                    Loading live quotes…
                  </div>
                ) : categoryRows.length === 0 ? (
                  <div className="tv-empty-state" style={{ margin: "0 16px" }}>
                    No quotes available in this category.
                  </div>
                ) : (
                  categoryRows.map((row) => (
                    <TickerRow
                      key={row.symbol}
                      row={row}
                      active={row.symbol === activeRow.symbol}
                      onSelect={(sym) => selectAndScroll(sym, false)}
                    />
                  ))
                )}
              </div>
            </div>

            <MacroCards />
          </section>

          <TopStories />

          <section className="tv-band" aria-label="Market breakdowns">
            <div className="tv-multi-grid">
              {multiPanels.map((panel) => (
                <div key={panel.heading} className="tv-card tv-list-card">
                  <div className="tv-list-card-head">{panel.heading}</div>
                  {panel.items.length === 0 ? (
                    <div
                      className="tv-empty-state"
                      style={{ margin: "0 16px" }}
                    >
                      {prices.loading ? "Loading quotes…" : "No quotes yet."}
                    </div>
                  ) : (
                    panel.items.map((row) => (
                      <TickerRow
                        key={row.symbol}
                        row={row}
                        active={row.symbol === activeRow.symbol}
                        onSelect={(sym) => selectAndScroll(sym, true)}
                      />
                    ))
                  )}
                </div>
              ))}
            </div>
          </section>

          <DesktopDownload />
        </div>

        {/* Structured Light Footer (Seaborn) */}
        <footer className="tv-footer" id="seaborn">
          <div className="tv-container">
            <div className="tv-footer-grid">
              <div>
                <div className="tv-footer-brand">
                  <Image
                    src="/icon.png"
                    width={34}
                    height={34}
                    unoptimized
                    alt=""
                  />
                  Orca
                </div>
                <p className="tv-footer-bio">
                  Built by <strong>Seaborn</strong>. Independent organization
                  creating fast native market software and accessible financial
                  research tools.
                </p>
              </div>

              <div className="tv-footer-col">
                <h4>Platform</h4>
                <a href="#markets">Market summary</a>
                <Link
                  href={`/chart?${new URLSearchParams({
                    symbol: activeRow.symbol,
                    timeframe: "1h",
                  })}`}
                >
                  Supercharts
                </Link>
                <a href="#desktop">Desktop Workspaces</a>
                <a href="#download">Download v{RELEASE_INFO.version}</a>
              </div>

              <div className="tv-footer-col">
                <h4>Markets</h4>
                {HOME_CATEGORIES.slice(0, 5).map((cat) => (
                  <a
                    key={cat.id}
                    href="#markets"
                    onClick={() => {
                      setCategory(cat.id);
                      const nextRows = pickCategoryRows(quoted, cat.id, 1);
                      if (nextRows[0]) select(nextRows[0].symbol);
                    }}
                  >
                    {cat.heading}
                  </a>
                ))}
              </div>

              <div className="tv-footer-col">
                <h4>Resources</h4>
                <a
                  href={RELEASE_INFO.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  GitHub (wignn/orca)
                </a>
                <a
                  href={RELEASE_INFO.latestReleaseUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Releases &amp; Checksums
                </a>
                <a
                  href={RELEASE_INFO.changelogUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Changelog
                </a>
                <a
                  href="https://www.tradingview.com/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Lightweight Charts
                </a>
              </div>
            </div>

            <div className="tv-footer-bottom">
              <span>
                © 2026 Seaborn · Orca · Market data powered by PIA SDK
                (@piaa/sdk)
              </span>
              <span>Lightweight Charts™ © 2026 TradingView, Inc.</span>
            </div>
          </div>
        </footer>
      </main>
    </>
  );
}
