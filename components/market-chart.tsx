"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  IconAdjustments,
  IconMinus,
  IconPlus,
  IconRestore,
  IconSeparatorHorizontal,
  IconTable,
  IconX,
} from "@tabler/icons-react";
import type { Candle, Timeframe } from "@piaa/sdk";
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  type UTCTimestamp,
} from "lightweight-charts";
import { chartValue, intervals, type History } from "@/lib/market";
import { formatPrice, precision, stamp } from "@/lib/overview";
import { periodChange, sma20 } from "@/lib/chart";
import { applyTickToCandle } from "@/lib/realtime";
import { Notice, useDesk } from "./market-shell";
import { Change } from "./overview";
import { useMarket } from "./use-market";

function trailingSma20(bars: Candle[]): number | undefined {
  if (bars.length < 20) return undefined;
  let sum = 0;
  for (let i = bars.length - 20; i < bars.length; i++) sum += bars[i].close;
  return sum / 20;
}

function mountChart(el: HTMLDivElement, compact: boolean) {
  const chart = createChart(el, {
    autoSize: true,
    layout: { fontFamily: "Segoe UI, sans-serif", fontSize: 12 },
    timeScale: { timeVisible: true, rightOffset: 3 },
    rightPriceScale: { borderVisible: false },
    handleScroll: compact ? { mouseWheel: false, vertTouchDrag: false } : true,
    handleScale: !compact,
  });
  const candles = chart.addSeries(CandlestickSeries, {
    visible: !compact,
    priceLineVisible: false,
  });
  const area = chart.addSeries(AreaSeries, {
    visible: compact,
    lineWidth: 2,
    priceLineVisible: false,
  });
  const average = chart.addSeries(LineSeries, {
    visible: false,
    lineWidth: 2,
    lastValueVisible: false,
    priceLineVisible: false,
    crosshairMarkerVisible: false,
  });
  const volume = compact
    ? null
    : chart.addSeries(
        HistogramSeries,
        {
          priceFormat: { type: "volume" },
          lastValueVisible: false,
          priceLineVisible: false,
        },
        1,
      );
  volume?.getPane().setHeight(110);
  return { chart, candles, area, average, volume };
}
type Props = { symbol: string; timeframe: Timeframe; compact: boolean };
const empty: Candle[] = [];
const utc = (time: number) => time as UTCTimestamp;

export function MarketChart({ symbol, timeframe, compact }: Props) {
  const { select, dark, selected, realtime } = useDesk();
  const { getLatestTick, subscribeTicks, status } = realtime;
  const state = useMarket<History>(
    `/api/market/candles?${new URLSearchParams({ symbol, timeframe })}`,
    status === "live" ? 60000 : 15000,
  );
  const bars = state.data?.candles ?? empty;
  const smaPoints = useMemo(() => sma20(bars), [bars]);
  const [showSma, setSma] = useState(false);
  const [showVolume, setVolume] = useState(true);
  const [drawing, setDrawing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const toolToggle = useRef<HTMLButtonElement>(null);
  const [levels, setLevels] = useState<Record<string, number[]>>({});
  const [hover, setHover] = useState<number>();
  const [liveTail, setLiveTail] = useState<{
    key: string;
    bar: Candle;
    sma?: number;
  } | null>(null);
  const liveBarsRef = useRef<Candle[]>([]);
  const plot = useRef<HTMLDivElement>(null);
  const tools = useRef<HTMLDialogElement>(null);
  const table = useRef<HTMLDialogElement>(null);
  const api = useRef<ReturnType<typeof mountChart> | null>(null);
  const dataset = useRef("");
  const activeKey = `${symbol}/${timeframe}`;
  const latestLive = liveTail?.key === activeKey ? liveTail : null;
  const digits = precision(
    latestLive?.bar.close ?? bars.at(-1)?.close ?? selected.price ?? 0,
    selected.price_precision,
  );
  const last = bars.at(-1);
  const bar =
    hover != null
      ? ((latestLive && latestLive.bar.time === hover
          ? latestLive.bar
          : bars.find((b) => b.time === hover)) ??
        latestLive?.bar ??
        last)
      : (latestLive?.bar ?? last);
  const activeSmaVal =
    bar && latestLive && bar.time === latestLive.bar.time && latestLive.sma != null
      ? latestLive.sma
      : bar
        ? smaPoints.find((p) => p.time === bar.time)?.value
        : undefined;
  const hasVolume = bars.some((b) => chartValue(b.volume) && b.volume > 0);
  const lines = Object.hasOwn(levels, symbol) ? levels[symbol] : [];
  const active = bars.length > 0;
  useEffect(() => {
    const current = mountChart(plot.current!, compact);
    api.current = current;
    current.chart.subscribeCrosshairMove((p) =>
      setHover(typeof p.time === "number" ? p.time : undefined),
    );
    return () => {
      current.chart.remove();
      api.current = null;
      dataset.current = "";
    };
  }, [compact]);
  useEffect(() => {
    const { chart, candles, area, average, volume } = api.current!;
    const styles = getComputedStyle(plot.current!);
    const color = (key: string) => styles.getPropertyValue(`--${key}`).trim();
    const grid = { color: color("rule") };
    chart.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: color("paper") },
        textColor: color("muted"),
      },
      grid: { vertLines: { ...grid, visible: !compact }, horzLines: grid },
      timeScale: {
        borderColor: grid.color,
        timeVisible: !["1d", "1w"].includes(timeframe),
      },
    });
    const priceFormat = {
      type: "price" as const,
      precision: digits,
      minMove: 10 ** -digits,
    };
    candles.applyOptions({
      priceFormat,
      upColor: color("up"),
      wickUpColor: color("up"),
      downColor: color("down"),
      wickDownColor: color("down"),
      borderVisible: false,
    });
    area.applyOptions({
      priceFormat,
      lineColor: color("blue"),
      topColor: color("blue") + "46",
      bottomColor: color("blue") + "00",
    });
    average.applyOptions({
      priceFormat,
      color: color("blue"),
      visible: showSma,
    });
    volume?.applyOptions({
      color: color("muted"),
      visible: showVolume && hasVolume,
    });
    if (volume)
      volume
        .getPane()
        .setHeight(
          showVolume && hasVolume
            ? Math.max(65, Math.round(plot.current!.clientHeight * 0.2))
            : 1,
        );
  }, [dark, digits, showSma, showVolume, hasVolume, compact, timeframe]);
  useEffect(() => {
    const { chart, candles, area, average, volume } = api.current!;
    const key = symbol + "/" + timeframe;
    const reset = dataset.current !== key;
    const range = reset ? null : chart.timeScale().getVisibleLogicalRange();
    const working = bars.slice();
    const latest = getLatestTick(symbol);
    if (latest && working.length) {
      const applied = applyTickToCandle(working.at(-1), latest, timeframe);
      if (applied) {
        if (applied.isNew) working.push(applied.bar);
        else working[working.length - 1] = applied.bar;
      }
    }
    liveBarsRef.current = working;
    if (compact)
      area.setData(working.map((b) => ({ time: utc(b.time), value: b.close })));
    else {
      candles.setData(working.map((b) => ({ ...b, time: utc(b.time) })));
      average.setData(sma20(working).map((p) => ({ ...p, time: utc(p.time) })));
      volume?.setData(
        working
          .filter((b) => chartValue(b.volume))
          .map((b) => ({ time: utc(b.time), value: b.volume })),
      );
    }
    if (!working.length) {
      dataset.current = "";
      return;
    }
    dataset.current = key;
    if (range) chart.timeScale().setVisibleLogicalRange(range);
    else
      chart.timeScale().setVisibleLogicalRange({
        from: Math.max(0, working.length - (compact ? 96 : 110)),
        to: working.length + 2,
      });
  }, [bars, symbol, timeframe, compact, getLatestTick]);
  useEffect(() => {
    let rafId = 0;
    let lastUiCommit = 0;
    let uiTimer: number | undefined;
    let pendingBar: Candle | null = null;
    let pendingSma: number | undefined;

    const flushChart = () => {
      rafId = 0;
      const cur = api.current;
      if (!cur || !pendingBar || dataset.current !== activeKey) return;
      const b = pendingBar;
      try {
        if (compact) {
          cur.area.update({ time: utc(b.time), value: b.close });
        } else {
          cur.candles.update({ ...b, time: utc(b.time) });
          if (cur.volume && chartValue(b.volume)) {
            cur.volume.update({ time: utc(b.time), value: b.volume });
          }
          if (pendingSma != null) {
            cur.average.update({ time: utc(b.time), value: pendingSma });
          }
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
      if (!current.length || dataset.current !== activeKey) return;
      const res = applyTickToCandle(current.at(-1), tick, timeframe);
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
  }, [symbol, timeframe, compact, activeKey, subscribeTicks]);
  useEffect(() => {
    const { candles } = api.current!;
    const drawn = (Object.hasOwn(levels, symbol) ? levels[symbol] : []).map(
      (price) =>
        candles.createPriceLine({
          price,
          color: dark ? "#5b9cf6" : "#1d5cc4",
          lineStyle: LineStyle.Dashed,
          lineWidth: 2,
        }),
    );
    return () => {
      if (api.current) drawn.forEach((line) => candles.removePriceLine(line));
    };
  }, [levels, symbol, dark]);
  function add(price: number) {
    if (!chartValue(price)) return;
    const level = Number(price.toFixed(digits));
    setLevels((prev) => ({
      ...prev,
      [symbol]: [...new Set([...lines, level])],
    }));
    setDrawing(false);
  }
  useEffect(() => {
    if (!drawing) return;
    const { chart, candles } = api.current!;
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") setDrawing(false);
    }
    const click: Parameters<typeof chart.subscribeClick>[0] = (p) => {
      if (!p.point || p.paneIndex !== 0) return;
      const price = candles.coordinateToPrice(p.point.y);
      if (price != null) add(price);
    };
    document.addEventListener("keydown", escape);
    chart.subscribeClick(click);
    return () => {
      chart.unsubscribeClick(click);
      document.removeEventListener("keydown", escape);
    };
  });
  function zoom(factor: number) {
    const scale = api.current!.chart.timeScale();
    const range = scale.getVisibleLogicalRange();
    if (range)
      scale.setVisibleLogicalRange({
        from: range.to - (range.to - range.from) * factor,
        to: range.to,
      });
  }
  return (
    <div className={`market-chart${compact ? " compact" : ""}`}>
      <div className="chart-controls">
        <div className="intervals" role="group" aria-label="Candle interval">
          {intervals.map((i) => (
            <button
              key={i}
              aria-pressed={i === timeframe}
              onClick={() => select(symbol, i)}
            >
              {i}
            </button>
          ))}
        </div>
        {!compact && (
          <>
            <button aria-pressed={showSma} onClick={() => setSma(!showSma)}>
              SMA 20
            </button>
            <button
              aria-pressed={showVolume && hasVolume}
              disabled={!hasVolume}
              onClick={() => setVolume(!showVolume)}
            >
              Volume
            </button>
          </>
        )}
        <button
          aria-label="View price table"
          title="View price table"
          disabled={!active}
          onClick={() => table.current?.showModal()}
        >
          <IconTable size={18} aria-hidden />
        </button>
        {!compact && (
          <button
            className="mobile-tools"
            ref={toolToggle}
            aria-controls="chart-tools"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            Tools
          </button>
        )}
      </div>
      <div
        className="chart-body"
        onKeyDown={(e) => {
          if (e.key === "Escape" && expanded) {
            setExpanded(false);
            toolToggle.current?.focus();
          }
        }}
      >
        {!compact && (
          <div className="tools" id="chart-tools" data-expanded={expanded}>
            <button
              aria-label="Draw horizontal level"
              title="Draw horizontal level"
              disabled={!active}
              aria-pressed={drawing}
              onClick={() => setDrawing(!drawing)}
            >
              <IconSeparatorHorizontal aria-hidden />
            </button>
            <button
              aria-label="Manage price levels"
              title="Manage price levels"
              onClick={() => tools.current?.showModal()}
            >
              <IconAdjustments aria-hidden />
            </button>
            <button
              aria-label="Zoom in"
              disabled={!active}
              onClick={() => zoom(0.75)}
            >
              <IconPlus size={17} aria-hidden />
            </button>
            <button
              aria-label="Zoom out"
              disabled={!active}
              onClick={() => zoom(1.3)}
            >
              <IconMinus size={17} aria-hidden />
            </button>
            <button
              aria-label="Reset view"
              title="Reset view"
              disabled={!active}
              onClick={() => api.current?.chart.timeScale().fitContent()}
            >
              <IconRestore aria-hidden />
            </button>
          </div>
        )}
        <div className="plot-frame">
          <div className="readout">
            {drawing
              ? "Select a price on the chart. Esc cancels."
              : bar && (
                  <>
                    <span>{stamp(bar.time * 1000)}</span>
                    {compact ? (
                      <>
                        <b>{formatPrice(bar.close, digits)}</b>
                        {hover == null && (
                          <span>
                            Last bar <Change value={periodChange(bars)} />
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        {(["open", "high", "low", "close"] as const).map(
                          (k) => (
                            <span key={k}>
                              {k[0].toUpperCase()}{" "}
                              <b>{formatPrice(bar[k], digits)}</b>
                            </span>
                          ),
                        )}
                        {hasVolume && showVolume && (
                          <span>Vol {formatPrice(bar.volume, 2)}</span>
                        )}
                        {showSma && (
                          <span className="sma">
                            SMA 20: {formatPrice(activeSmaVal, digits)}
                          </span>
                        )}
                      </>
                    )}
                  </>
                )}
          </div>
          <div
            className="plot"
            ref={plot}
            aria-label={`${symbol} ${timeframe} price history`}
          />
          {(!active || state.error) && (
            <div className={active ? "overlay stale" : "overlay"}>
              <Notice state={state} label="price history" />
              {!state.error && !state.loading && (
                <p>
                  No candles for this interval. Choose another symbol or
                  timeframe.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
      <dialog ref={tools} aria-label="Price levels">
        <div className="line">
          <h2>Price levels</h2>
          <button
            aria-label="Close levels"
            onClick={() => tools.current?.close()}
          >
            <IconX aria-hidden />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add(Number(new FormData(e.currentTarget).get("price")));
            e.currentTarget.reset();
          }}
        >
          <label>
            Price for {symbol}
            <input
              type="number"
              step="any"
              min={-90071992547409}
              max={90071992547409}
              name="price"
              required
            />
          </label>
          <button className="primary">Add level</button>
        </form>
        {lines.map((p) => (
          <button
            key={p}
            className="row"
            onClick={() => {
              tools.current?.querySelector("input")?.focus();
              setLevels({ ...levels, [symbol]: lines.filter((x) => x !== p) });
            }}
          >
            Remove {formatPrice(p, digits)}
            <IconX size={16} aria-hidden />
          </button>
        ))}
      </dialog>
      <dialog className="table-dialog" ref={table} aria-label="Price history">
        <div className="line">
          <h2>
            {symbol} · {timeframe}
          </h2>
          <button
            aria-label="Close table"
            onClick={() => table.current?.close()}
          >
            <IconX aria-hidden />
          </button>
        </div>
        <div className="scroll-table">
          <table>
            <thead>
              <tr>
                {["Time (UTC)", "Open", "High", "Low", "Close", "Volume"].map(
                  (h) => (
                    <th scope="col" key={h}>
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {bars
                .slice()
                .reverse()
                .map((b) => (
                  <tr key={b.time}>
                    <td>
                      {new Date(b.time * 1000)
                        .toISOString()
                        .slice(0, 16)
                        .replace("T", " ")}
                    </td>
                    {[b.open, b.high, b.low, b.close].map((v, i) => (
                      <td key={i}>{formatPrice(v, digits)}</td>
                    ))}
                    <td>{formatPrice(b.volume, 2)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </dialog>
    </div>
  );
}
