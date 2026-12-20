"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { IconMoon, IconSearch, IconSun, IconX } from "@tabler/icons-react";
import {
  parseInterval,
  validSymbol,
  type Instrument,
  type Quote,
} from "@/lib/market";
import {
  display,
  epoch,
  favorites,
  formatPrice,
  searchRows,
  title,
  type Row,
} from "@/lib/overview";
import { mergeLiveQuote } from "@/lib/realtime";
import { useMarket } from "./use-market";
import { useRealtime } from "./use-realtime";
import { Overview } from "./overview";
import { SmoothScroll, smoothScrollTo } from "./smooth-scroll";
import { Supercharts } from "./supercharts";
import { SymbolEmblem } from "./symbol-emblem";

const messages: Record<string, string> = {
  configuration:
    "PIA is not configured. Set PIA_API_KEY on the server and restart.",
  auth: "PIA denied access. Check the server key and permissions.",
  quota: "PIA request limit reached. Waiting to retry.",
  timeout: "PIA took too long to respond.",
  invalid: "Invalid symbol or interval. Choose another instrument.",
};

export function Notice({
  state,
  label,
}: {
  state: {
    loading: boolean;
    error?: string;
    data?: unknown;
    retry: () => void;
  };
  label: string;
}) {
  if (state.loading)
    return (
      <p role="status" className="notice">
        Loading {label}…
      </p>
    );
  if (!state.error) return null;
  return (
    <div className="notice" role="status">
      {state.data ? "Last saved snapshot. " : ""}
      {messages[state.error] ??
        `Could not refresh ${label}. Check your connection.`}{" "}
      {state.error !== "quota" && <button onClick={state.retry}>Retry</button>}
    </div>
  );
}

function subscribeTheme(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function readTheme() {
  try {
    return (
      localStorage.getItem("orca.theme") ??
      (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
    );
  } catch {
    return "light";
  }
}

function useWorkspace(full: boolean) {
  const params = useSearchParams();
  const realtime = useRealtime();
  const { ensureSubscribed } = realtime;
  const prices = useMarket<{ items: Quote[] }>(
    "/api/market/prices",
    realtime.status === "live" ? 60000 : 15000,
  );
  const catalog = useMarket<{ items: Instrument[] }>(
    "/api/market/symbols",
    300000,
  );
  const stored = useSyncExternalStore(subscribeTheme, readTheme, () => "light");
  const [override, setOverride] = useState<string>();
  const dark = (override ?? stored) === "dark";

  function toggleTheme() {
    const theme = dark ? "light" : "dark";
    setOverride(theme);
    try {
      localStorage.setItem("orca.theme", theme);
    } catch {
      /* Session only. */
    }
  }

  const rows = useMemo(() => {
    const baseQuotes = new Map<string, Quote>();
    const map = new Map<string, Row>();
    for (const item of catalog.data?.items ?? []) map.set(item.symbol, item);
    for (const q of prices.data?.items ?? []) {
      baseQuotes.set(q.symbol, q);
      map.set(q.symbol, { ...map.get(q.symbol), ...q });
    }
    for (const [sym, liveTick] of realtime.liveQuotes.entries()) {
      const merged = mergeLiveQuote(baseQuotes.get(sym), liveTick);
      map.set(sym, { ...map.get(sym), ...merged });
    }
    const priority = new Map(favorites.map((s, i) => [s, i]));
    return [...map.values()].sort(
      (a, b) =>
        (priority.get(a.symbol) ?? 100) - (priority.get(b.symbol) ?? 100) ||
        epoch(b) - epoch(a) ||
        a.symbol.localeCompare(b.symbol),
    );
  }, [prices.data, catalog.data, realtime.liveQuotes]);

  const requested = params.get("symbol")?.toUpperCase() ?? "";
  const defaultSymbol = full ? favorites[0] : "US 500";
  const symbol = validSymbol(requested)
    ? requested
    : rows.find((r) => r.symbol === defaultSymbol && r.price != null)?.symbol ??
      rows.find((r) => r.price != null)?.symbol ??
      favorites[0];
  const selected = rows.find((r) => r.symbol === symbol) ?? { symbol };
  const timeframe = parseInterval(params.get("timeframe") ?? "") ?? "1h";

  useEffect(() => {
    ensureSubscribed([symbol, ...favorites]);
  }, [symbol, ensureSubscribed]);

  function href(chart = full, next = symbol, interval = timeframe) {
    return `${chart ? "/chart" : "/"}?${new URLSearchParams({
      symbol: next,
      timeframe: interval,
    })}`;
  }

  function select(next: string, interval = timeframe) {
    window.history.replaceState(null, "", href(full, next, interval));
  }

  return {
    full,
    prices,
    catalog,
    realtime,
    rows,
    symbol,
    selected,
    timeframe,
    href,
    select,
    dark,
    toggleTheme,
  };
}

const MarketContext = createContext<ReturnType<typeof useWorkspace> | null>(
  null,
);

export function useDesk() {
  return useContext(MarketContext)!;
}

export function SymbolSearch({
  compact = false,
  variant = "desk",
}: {
  compact?: boolean;
  variant?: "desk" | "pill";
}) {
  const { rows, select, catalog, prices, symbol, full } = useDesk();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const matches = isOpen ? searchRows(rows, query).slice(0, 60) : [];
  const safeActive = Math.min(activeIdx, Math.max(0, matches.length - 1));

  function open() {
    setQuery("");
    setActiveIdx(0);
    setIsOpen(true);
    dialog.current?.showModal();
    input.current?.focus();
  }

  function close() {
    setIsOpen(false);
    dialog.current?.close();
  }

  useEffect(() => {
    if (compact) return;
    function shortcut(event: KeyboardEvent) {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        event.preventDefault();
        open();
      }
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [compact]);

  function choose(id: string) {
    select(id);
    close();
    if (!full) {
      smoothScrollTo("#markets");
    }
  }

  return (
    <>
      {variant === "pill" ? (
        <button
          className="tv-search-pill"
          aria-label="Search markets"
          onClick={open}
        >
          <IconSearch size={15} aria-hidden />
          <span>Search</span>
          <kbd>Ctrl K</kbd>
        </button>
      ) : (
        <button
          className={compact ? "symbol-trigger" : "search-trigger"}
          aria-label={compact ? "Change symbol" : "Search markets"}
          onClick={open}
        >
          <IconSearch size={19} aria-hidden />
          {compact ? (
            display(symbol)
          ) : (
            <>
              <span>Search markets</span>
              <kbd>Ctrl K</kbd>
            </>
          )}
        </button>
      )}
      <dialog
        ref={dialog}
        aria-label="Search markets"
        className="search-panel"
        data-lenis-prevent
        onClose={() => setIsOpen(false)}
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        <div className="line">
          <label htmlFor={compact ? "symbol-search" : "main-search"}>
            Search markets
          </label>
          <button aria-label="Close search" onClick={close}>
            <IconX aria-hidden />
          </button>
        </div>
        <input
          type="search"
          ref={input}
          id={compact ? "symbol-search" : "main-search"}
          placeholder="Symbol or name"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIdx(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              if (matches.length) {
                const next = (safeActive + 1) % matches.length;
                setActiveIdx(next);
                listRef.current
                  ?.querySelectorAll("button")
                  [next]?.scrollIntoView({ block: "nearest" });
              }
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              if (matches.length) {
                const next = (safeActive - 1 + matches.length) % matches.length;
                setActiveIdx(next);
                listRef.current
                  ?.querySelectorAll("button")
                  [next]?.scrollIntoView({ block: "nearest" });
              }
            } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (matches[safeActive]) choose(matches[safeActive].symbol);
            }
          }}
        />
        <Notice state={catalog} label="symbol catalog" />
        <div className="results" ref={listRef} role="listbox">
          {matches.map((row, idx) => (
            <button
              className="row"
              key={row.symbol}
              role="option"
              aria-selected={idx === safeActive}
              data-active={idx === safeActive ? "true" : "false"}
              onClick={() => choose(row.symbol)}
            >
              <span
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  minWidth: 0,
                }}
              >
                <SymbolEmblem row={row} size="xs" />
                <span style={{ minWidth: 0 }}>
                  <b>{display(row.symbol)}</b>
                  <small>{title(row)}</small>
                </span>
              </span>
              <span>{formatPrice(row.price, row.price_precision)}</span>
            </button>
          ))}
          {!matches.length && !prices.loading && !catalog.loading && (
            <p className="notice">
              No matching symbols.{" "}
              <button
                onClick={() => {
                  setQuery("");
                  setActiveIdx(0);
                  input.current?.focus();
                }}
              >
                Clear search
              </button>
            </p>
          )}
        </div>
      </dialog>
    </>
  );
}

export function MarketShell({ full = false }: { full?: boolean }) {
  const desk = useWorkspace(full);

  if (!full) {
    return (
      <MarketContext.Provider value={desk}>
        <SmoothScroll>
          <div className="tv-page">
            <header className="tv-header">
              <div className="tv-header-inner">
                <a
                  className="tv-brand"
                  href="#top"
                  aria-label="Orca by Seaborn home"
                >
                  <Image
                    src="/icon-light.png"
                    width={34}
                    height={34}
                    unoptimized
                    priority
                    alt=""
                  />
                  <span>Orca</span>
                  <span className="tv-brand-by">by Seaborn</span>
                </a>
                <SymbolSearch variant="pill" />
                <nav className="tv-nav" aria-label="Primary">
                  <a href="#markets">Markets</a>
                  <Link href={desk.href(true)}>Supercharts</Link>
                  <a href="#desktop">Desktop</a>
                  <a href="#news">News</a>
                </nav>
                <div className="tv-header-right">
                  <button
                    className="tv-search-icon-mob"
                    aria-label="Search markets"
                    onClick={() =>
                      document
                        .querySelector<HTMLButtonElement>(".tv-search-pill")
                        ?.click()
                    }
                  >
                    <IconSearch size={20} aria-hidden />
                  </button>
                  <a className="tv-slant-btn is-sm" href="#download">
                    Download
                  </a>
                </div>
              </div>
            </header>
            <Overview />
          </div>
        </SmoothScroll>
      </MarketContext.Provider>
    );
  }

  return (
    <MarketContext.Provider value={desk}>
      <div className={`desk${desk.dark ? " dark" : ""} full`}>
        <header>
          <div className="topbar">
            <Link className="brand" href="/" aria-label="Orca home">
              <Image
                src={desk.dark ? "/icon-light.png" : "/icon.png"}
                width={50}
                height={50}
                unoptimized
                alt=""
                priority
              />
              Orca
            </Link>
            <SymbolSearch />
            <nav>
              <Link href={desk.href(false)}>Overview</Link>
              <Link aria-current="page" href={desk.href(true)}>
                Supercharts
              </Link>
            </nav>
            <button
              className="theme"
              aria-label={desk.dark ? "Use light theme" : "Use dark theme"}
              onClick={desk.toggleTheme}
            >
              {desk.dark ? <IconSun aria-hidden /> : <IconMoon aria-hidden />}
            </button>
          </div>
        </header>
        <Supercharts />
        <footer>
          <span>
            {desk.realtime.status === "live"
              ? "© 2026 Seaborn · PIA WebSocket realtime"
              : "© 2026 Seaborn · PIA market snapshots · 15s refresh"}
          </span>
          <a
            href="https://www.tradingview.com/"
            target="_blank"
            rel="noreferrer"
          >
            Lightweight Charts™ © 2026 TradingView, Inc.
          </a>
        </footer>
      </div>
    </MarketContext.Provider>
  );
}
