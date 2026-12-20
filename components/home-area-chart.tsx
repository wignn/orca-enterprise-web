"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Candle } from "@piaa/sdk";
import {
  AreaSeries,
  ColorType,
  LineStyle,
  createChart,
  type UTCTimestamp,
} from "lightweight-charts";
import type { History } from "@/lib/market";
import { formatChange, formatPrice, precision, stamp } from "@/lib/overview";
import { applyTickToCandle } from "@/lib/realtime";
import { cleanSymbol } from "@/lib/symbols";
import { useDesk } from "./market-shell";
import { useMarket } from "./use-market";

const emptyBars: Candle[] = [];
const utc = (time: number) => time as UTCTimestamp;

export function HomeAreaChart({
  symbol,
  windowHours,
  pricePrecision,
  fallbackPrice,
  onDeltaChange,
}: {
  symbol: string;
  windowHours: 12 | 24 | 48;
  pricePrecision?: number;
  fallbackPrice?: number;
  onDeltaChange?: (delta: number | null) => void;
}) {
  const { realtime } = useDesk();
  const { getLatestTick, subscribeTicks, status } = realtime;
  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<{
    chart: ReturnType<typeof createChart>;
    series: ReturnType<ReturnType<typeof createChart>["addSeries"]>;
    baseline: ReturnType<
      ReturnType<ReturnType<typeof createChart>["addSeries"]>["createPriceLine"]
    > | null;
  } | null>(null);
  const liveLastRef = useRef<Candle | null>(null);
  const seriesKeyRef = useRef("");
  const [hoverTime, setHoverTime] = useState<number>();
  const [liveTail, setLiveTail] = useState<{ key: string; bar: Candle } | null>(
    null,
  );

  const state = useMarket<History>(
    `/api/market/candles?${new URLSearchParams({ symbol, timeframe: "1h" })}`,
    status === "live" ? 60000 : 30000,
  );
  const activeKey = `${symbol}/${windowHours}`;
  const latestLive = liveTail?.key === activeKey ? liveTail.bar : null;
  const allBars = state.data?.candles ?? emptyBars;
  const bars = useMemo(() => allBars.slice(-windowHours), [allBars, windowHours]);
  const firstClose = bars[0]?.close;
  const lastClose = latestLive?.close ?? bars.at(-1)?.close;
  const delta = useMemo(() => {
    if (bars.length < 2 || !firstClose || lastClose == null) return null;
    return ((lastClose - firstClose) / Math.abs(firstClose)) * 100;
  }, [bars.length, firstClose, lastClose]);

  useEffect(() => {
    onDeltaChange?.(delta);
  }, [delta, onDeltaChange]);

  const digits = precision(lastClose ?? fallbackPrice ?? 0, pricePrecision);
  const activeBar =
    hoverTime != null
      ? ((latestLive && latestLive.time === hoverTime
          ? latestLive
          : bars.find((b) => b.time === hoverTime)) ??
        latestLive ??
        bars.at(-1))
      : (latestLive ?? bars.at(-1));
  const hoverDelta =
    activeBar && firstClose
      ? ((activeBar.close - firstClose) / Math.abs(firstClose)) * 100
      : null;
  const isUp = delta == null || delta >= 0;

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "#ffffff" },
        textColor: "#707070",
        fontFamily: "Inter, Segoe UI, sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: "#eff1f5" },
      },
      timeScale: {
        borderColor: "#eff1f5",
        timeVisible: true,
        rightOffset: 2,
      },
      rightPriceScale: {
        borderVisible: false,
      },
      handleScroll: {
        mouseWheel: false,
        pressedMouseMove: false,
        horzTouchDrag: false,
        vertTouchDrag: false,
      },
      handleScale: {
        mouseWheel: false,
        pinch: false,
        axisPressedMouseMove: false,
      },
    });
    const series = chart.addSeries(AreaSeries, {
      lineWidth: 2,
      priceLineVisible: false,
    });
    chart.subscribeCrosshairMove((p) => {
      setHoverTime(typeof p.time === "number" ? p.time : undefined);
    });
    chartRef.current = { chart, series, baseline: null };
    return () => {
      chart.remove();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const api = chartRef.current;
    if (!api) return;
    const color = isUp ? "#089981" : "#f23645";
    const topColor = isUp
      ? "rgba(8, 153, 129, 0.22)"
      : "rgba(242, 54, 69, 0.22)";
    const bottomColor = isUp
      ? "rgba(8, 153, 129, 0.01)"
      : "rgba(242, 54, 69, 0.01)";
    api.series.applyOptions({
      lineColor: color,
      topColor,
      bottomColor,
      priceFormat: {
        type: "price",
        precision: digits,
        minMove: 10 ** -digits,
      },
    });
  }, [digits, isUp]);

  useEffect(() => {
    const api = chartRef.current;
    if (!api) return;
    const working = bars.slice();
    const latest = getLatestTick(symbol);
    if (latest && working.length) {
      const applied = applyTickToCandle(working.at(-1), latest, "1h");
      if (applied) {
        if (applied.isNew) working.push(applied.bar);
        else working[working.length - 1] = applied.bar;
      }
    }
    liveLastRef.current = working.at(-1) ?? null;
    api.series.setData(
      working.map((b) => ({ time: utc(b.time), value: b.close })),
    );
    seriesKeyRef.current = working.length ? activeKey : "";
    if (api.baseline) {
      api.series.removePriceLine(api.baseline);
      api.baseline = null;
    }
    if (firstClose != null && working.length > 1) {
      api.baseline = api.series.createPriceLine({
        price: firstClose,
        color: "#9ca3af",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: false,
      });
    }
    if (working.length > 1) {
      api.chart.timeScale().fitContent();
    }
  }, [bars, symbol, windowHours, firstClose, activeKey, getLatestTick]);

  useEffect(() => {
    let rafId = 0;
    let lastUiCommit = 0;
    let uiTimer: number | undefined;
    let pendingBar: Candle | null = null;

    const flushChart = () => {
      rafId = 0;
      const api = chartRef.current;
      if (!api || !pendingBar || seriesKeyRef.current !== activeKey) return;
      try {
        api.series.update({
          time: utc(pendingBar.time),
          value: pendingBar.close,
        });
      } catch {
        /* Ignore stale dataset transition races. */
      }
    };

    const commitUi = () => {
      uiTimer = undefined;
      if (!pendingBar) return;
      lastUiCommit = Date.now();
      setLiveTail({ key: activeKey, bar: pendingBar });
    };

    const unsubscribe = subscribeTicks(symbol, (tick) => {
      const prev = liveLastRef.current;
      if (!prev || seriesKeyRef.current !== activeKey) return;
      const res = applyTickToCandle(prev, tick, "1h");
      if (!res) return;
      liveLastRef.current = res.bar;
      pendingBar = res.bar;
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
    <>
      <div className="tv-feat-readout tv-tabnum">
        {activeBar ? (
          <>
            <span>
              Candle close <b>{formatPrice(activeBar.close, digits)}</b>
            </span>
            {hoverDelta != null && (
              <span className={hoverDelta >= 0 ? "tv-up" : "tv-down"}>
                {formatChange(hoverDelta)} vs open
              </span>
            )}
            <span>{stamp(activeBar.time * 1000)}</span>
          </>
        ) : state.loading ? (
          <span>Loading history…</span>
        ) : null}
      </div>
      <div className="tv-feat-chart-host">
        <div
          ref={hostRef}
          style={{ width: "100%", height: "100%" }}
          aria-label={`${cleanSymbol(symbol)} ${windowHours}h area chart`}
        />
        {bars.length < 2 && (
          <div className="tv-feat-overlay">
            {state.loading ? (
              <span>Loading {cleanSymbol(symbol)} candles…</span>
            ) : state.error ? (
              <span>
                Could not load chart history.{" "}
                <button onClick={state.retry}>Retry</button>
              </span>
            ) : (
              <span>
                Snapshot quote only for {cleanSymbol(symbol)}. Open Supercharts
                for full history when available.
              </span>
            )}
          </div>
        )}
      </div>
    </>
  );
}
