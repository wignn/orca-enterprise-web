"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Candle } from "@piaa/sdk";
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineSeries,
  createChart,
  type UTCTimestamp,
} from "lightweight-charts";
import { chartValue, type History } from "@/lib/market";
import { sma20 } from "@/lib/chart";
import { formatChange, formatPrice, precision, stamp } from "@/lib/overview";
import { applyTickToCandle } from "@/lib/realtime";
import { SHOWCASE_SYMBOLS, cleanSymbol } from "@/lib/symbols";
import { Notice, useDesk } from "./market-shell";
import { useMarket } from "./use-market";

const emptyBars: Candle[] = [];
const utc = (time: number) => time as UTCTimestamp;

function trailingSma20(bars: Candle[]): number | undefined {
  if (bars.length < 20) return undefined;
  let sum = 0;
  for (let i = bars.length - 20; i < bars.length; i++) sum += bars[i].close;
  return sum / 20;
}

export function HomeShowcaseChart() {
  const { rows, realtime } = useDesk();
  const { ensureSubscribed, getLatestTick, subscribeTicks, status } = realtime;
  const [symbol, setSymbol] = useState<string>(SHOWCASE_SYMBOLS[0]);
  const [showSma, setShowSma] = useState(true);
  const [showVol, setShowVol] = useState(true);
  const [hoverTime, setHoverTime] = useState<number>();
  const [liveTail, setLiveTail] = useState<{
    key: string;
    bar: Candle;
    sma?: number;
  } | null>(null);
  const liveBarsRef = useRef<Candle[]>([]);
  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<{
    chart: ReturnType<typeof createChart>;
    candles: ReturnType<ReturnType<typeof createChart>["addSeries"]>;
    average: ReturnType<ReturnType<typeof createChart>["addSeries"]>;
    volume: ReturnType<ReturnType<typeof createChart>["addSeries"]>;
  } | null>(null);
  const keyRef = useRef("");

  useEffect(() => {
    ensureSubscribed(SHOWCASE_SYMBOLS);
  }, [ensureSubscribed]);

  const state = useMarket<History>(
    `/api/market/candles?${new URLSearchParams({ symbol, timeframe: "1h" })}`,
    status === "live" ? 60000 : 30000,
  );
  const activeKey = `${symbol}/1h`;
  const latestLive = liveTail?.key === activeKey ? liveTail : null;
  const bars = state.data?.candles ?? emptyBars;
  const metaRow = rows.find((r) => r.symbol === symbol);
  const digits = precision(
    latestLive?.bar.close ?? bars.at(-1)?.close ?? metaRow?.price ?? 0,
    metaRow?.price_precision,
  );
  const hasVolume = bars.some((b) => chartValue(b.volume) && b.volume > 0);
  const smaPoints = useMemo(() => sma20(bars), [bars]);
  const activeBar =
    hoverTime != null
      ? ((latestLive && latestLive.bar.time === hoverTime
          ? latestLive.bar
          : bars.find((b) => b.time === hoverTime)) ??
        latestLive?.bar ??
        bars.at(-1) ??
        null)
      : (latestLive?.bar ?? bars.at(-1) ?? null);
  const activeSma =
    activeBar &&
    latestLive &&
    activeBar.time === latestLive.bar.time &&
    latestLive.sma != null
      ? latestLive.sma
      : activeBar
        ? smaPoints.find((p) => p.time === activeBar.time)?.value
        : undefined;
  const activeDelta =
    activeBar && activeBar.open
      ? ((activeBar.close - activeBar.open) / Math.abs(activeBar.open)) * 100
      : undefined;

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "#0d1016" },
        textColor: "#8c95a6",
        fontFamily: "Inter, Segoe UI, sans-serif",
        fontSize: 11.5,
      },
      grid: {
        vertLines: { color: "#1c212c" },
        horzLines: { color: "#1c212c" },
      },
      timeScale: {
        borderColor: "#222630",
        timeVisible: true,
        rightOffset: 3,
      },
      rightPriceScale: {
        borderVisible: false,
      },
      handleScroll: {
        mouseWheel: false,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        mouseWheel: false,
        pinch: false,
        axisPressedMouseMove: true,
      },
    });
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: "#089981",
      wickUpColor: "#089981",
      downColor: "#f23645",
      wickDownColor: "#f23645",
      borderVisible: false,
      priceLineVisible: false,
    });
    const average = chart.addSeries(LineSeries, {
      color: "#5b9cf6",
      lineWidth: 2,
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
    });
    const volume = chart.addSeries(
      HistogramSeries,
      {
        priceFormat: { type: "volume" },
        lastValueVisible: false,
        priceLineVisible: false,
      },
      1,
    );
    volume.getPane().setHeight(72);

    chart.subscribeCrosshairMove((p) => {
      setHoverTime(typeof p.time === "number" ? p.time : undefined);
    });

    chartRef.current = { chart, candles, average, volume };
    return () => {
      chart.remove();
      chartRef.current = null;
      keyRef.current = "";
    };
  }, []);

  useEffect(() => {
    const api = chartRef.current;
    if (!api) return;
    const priceFormat = {
      type: "price" as const,
      precision: digits,
      minMove: 10 ** -digits,
    };
    api.candles.applyOptions({ priceFormat });
    api.average.applyOptions({ priceFormat, visible: showSma });
    api.volume.applyOptions({ visible: showVol && hasVolume });
    api.volume
      .getPane()
      .setHeight(showVol && hasVolume ? 72 : 1);
  }, [digits, showSma, showVol, hasVolume]);

  useEffect(() => {
    const api = chartRef.current;
    if (!api) return;
    const nextKey = `${symbol}/1h`;
    const isReset = keyRef.current !== nextKey;
    const prevRange = isReset
      ? null
      : api.chart.timeScale().getVisibleLogicalRange();

    const working = bars.slice();
    const latest = getLatestTick(symbol);
    if (latest && working.length) {
      const applied = applyTickToCandle(working.at(-1), latest, "1h");
      if (applied) {
        if (applied.isNew) working.push(applied.bar);
        else working[working.length - 1] = applied.bar;
      }
    }
    liveBarsRef.current = working;

    api.candles.setData(
      working.map((b) => ({
        time: utc(b.time),
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
      })),
    );
    api.average.setData(
      sma20(working).map((p) => ({ time: utc(p.time), value: p.value })),
    );
    api.volume.setData(
      working
        .filter((b) => chartValue(b.volume))
        .map((b) => ({
          time: utc(b.time),
          value: b.volume,
          color:
            b.close >= b.open
              ? "rgba(8, 153, 129, 0.38)"
              : "rgba(242, 54, 69, 0.38)",
        })),
    );

    if (!working.length) {
      keyRef.current = "";
      return;
    }
    keyRef.current = nextKey;
    if (prevRange) {
      api.chart.timeScale().setVisibleLogicalRange(prevRange);
    } else {
      api.chart.timeScale().setVisibleLogicalRange({
        from: Math.max(0, working.length - 84),
        to: working.length + 2,
      });
    }
  }, [bars, symbol, getLatestTick]);

  useEffect(() => {
    let rafId = 0;
    let lastUiCommit = 0;
    let uiTimer: number | undefined;
    let pendingBar: Candle | null = null;
    let pendingSma: number | undefined;

    const flushChart = () => {
      rafId = 0;
      const api = chartRef.current;
      if (!api || !pendingBar || keyRef.current !== activeKey) return;
      const b = pendingBar;
      try {
        api.candles.update({
          time: utc(b.time),
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        });
        if (chartValue(b.volume)) {
          api.volume.update({
            time: utc(b.time),
            value: b.volume,
            color:
              b.close >= b.open
                ? "rgba(8, 153, 129, 0.38)"
                : "rgba(242, 54, 69, 0.38)",
          });
        }
        if (pendingSma != null) {
          api.average.update({ time: utc(b.time), value: pendingSma });
        }
      } catch {
        /* Ignore stale dataset transition races. */
      }
    };

    const commitUi = () => {
      uiTimer = undefined;
      if (!pendingBar) return;
      lastUiCommit = Date.now();
      setLiveTail({ key: activeKey, bar: pendingBar, sma: pendingSma });
    };

    const unsubscribe = subscribeTicks(symbol, (tick) => {
      const current = liveBarsRef.current;
      if (!current.length || keyRef.current !== activeKey) return;
      const res = applyTickToCandle(current.at(-1), tick, "1h");
      if (!res) return;
      if (res.isNew) current.push(res.bar);
      else current[current.length - 1] = res.bar;
      const smaVal = trailingSma20(current);
      pendingBar = res.bar;
      pendingSma = smaVal;
      if (!rafId) rafId = window.requestAnimationFrame(flushChart);

      const elapsed = Date.now() - lastUiCommit;
      if (elapsed >= 250) {
        if (uiTimer !== undefined) {
          window.clearTimeout(uiTimer);
          uiTimer = undefined;
        }
        commitUi();
      } else if (uiTimer === undefined) {
        uiTimer = window.setTimeout(commitUi, 250 - elapsed);
      }
    });

    return () => {
      unsubscribe();
      if (rafId) window.cancelAnimationFrame(rafId);
      if (uiTimer !== undefined) window.clearTimeout(uiTimer);
    };
  }, [symbol, activeKey, subscribeTicks]);

  return (
    <div className="tv-super-frame">
      <div className="tv-sc-bar">
        <div className="tv-sc-syms" role="group" aria-label="Showcase symbol">
          {SHOWCASE_SYMBOLS.map((sym) => (
            <button
              key={sym}
              className="tv-sc-chip"
              aria-pressed={symbol === sym}
              onClick={() => {
                setSymbol(sym);
                setHoverTime(undefined);
              }}
            >
              {cleanSymbol(sym)}
            </button>
          ))}
        </div>
        <div className="tv-sc-tools">
          <button
            className="tv-sc-toggle"
            aria-pressed={showSma}
            onClick={() => setShowSma((v) => !v)}
          >
            SMA 20
          </button>
          <button
            className="tv-sc-toggle"
            aria-pressed={showVol && hasVolume}
            disabled={!hasVolume}
            onClick={() => setShowVol((v) => !v)}
          >
            Volume
          </button>
          <Link
            className="tv-sc-link"
            href={`/chart?${new URLSearchParams({ symbol, timeframe: "1h" })}`}
          >
            Full chart ›
          </Link>
        </div>
      </div>

      <div className="tv-sc-readout tv-tabnum">
        <span>
          <b>{cleanSymbol(symbol)}</b> · 1h
        </span>
        {activeBar ? (
          <>
            <span>{stamp(activeBar.time * 1000)}</span>
            <span>
              O <b>{formatPrice(activeBar.open, digits)}</b>
            </span>
            <span>
              H <b>{formatPrice(activeBar.high, digits)}</b>
            </span>
            <span>
              L <b>{formatPrice(activeBar.low, digits)}</b>
            </span>
            <span>
              C{" "}
              <b
                className={
                  activeBar.close >= activeBar.open ? "tv-up" : "tv-down"
                }
              >
                {formatPrice(activeBar.close, digits)}
              </b>
            </span>
            {activeDelta != null && (
              <span className={activeDelta >= 0 ? "tv-up" : "tv-down"}>
                {formatChange(activeDelta)}
              </span>
            )}
            {showSma && activeSma != null && (
              <span style={{ color: "#5b9cf6" }}>
                SMA20 {formatPrice(activeSma, digits)}
              </span>
            )}
          </>
        ) : state.loading ? (
          <span>Loading candles…</span>
        ) : null}
      </div>

      <div className="tv-sc-chart-host">
        <div
          ref={hostRef}
          style={{ width: "100%", height: "100%" }}
          aria-label={`${cleanSymbol(symbol)} 1h candlestick chart`}
        />
        {(!bars.length || state.error) && (
          <div className="tv-sc-overlay">
            <Notice state={state} label="chart history" />
            {!state.loading && !state.error && (
              <p>No candles available for {cleanSymbol(symbol)}.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
