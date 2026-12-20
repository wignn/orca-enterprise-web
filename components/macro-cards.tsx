"use client";

import { useState } from "react";
import type { FearGreedData, YieldCurveData } from "@/lib/market";
import { TENOR_ORDER } from "@/lib/symbols";
import { stamp } from "@/lib/overview";
import { useMarket } from "./use-market";

function YieldCurveCard() {
  const state = useMarket<YieldCurveData>("/api/market/yield-curve", 300000);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const rawPoints = state.data?.points ?? [];
  const byTenor = new Map(rawPoints.map((p) => [p.tenor, p]));
  const points = TENOR_ORDER.filter(([id]) => byTenor.has(id)).map(
    ([id, label]) => {
      const entry = byTenor.get(id)!;
      return { label, yield: entry.yield, date: entry.date };
    },
  );

  const w = 540;
  const h = 190;
  const padL = 46;
  const padR = 16;
  const padT = 18;
  const padB = 26;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const ys = points.map((p) => p.yield);
  const minY = ys.length ? Math.floor((Math.min(...ys) - 0.15) * 4) / 4 : 3.5;
  const maxY = ys.length ? Math.ceil((Math.max(...ys) + 0.15) * 4) / 4 : 5.5;
  const xOf = (i: number) =>
    padL + (points.length > 1 ? (i / (points.length - 1)) * plotW : plotW / 2);
  const yOf = (val: number) =>
    padT + ((maxY - val) / Math.max(0.01, maxY - minY)) * plotH;

  const y2 = byTenor.get("USGG2YR:IND")?.yield;
  const y10 = byTenor.get("USGG10YR:IND")?.yield;
  const y30 = byTenor.get("USGG30Y:IND")?.yield;
  const spreadBps =
    y2 != null && y10 != null ? Math.round((y10 - y2) * 100) : null;
  const focused = hoverIdx != null ? points[hoverIdx] : null;

  return (
    <div className="tv-card">
      <div className="tv-card-head">
        <h3>US yield curve ›</h3>
        <span className="tv-card-sub">
          {points[0]?.date ? `As of ${points[0].date} · ` : ""}PIA SDK
        </span>
      </div>

      {state.loading ? (
        <div className="tv-empty-state" style={{ marginTop: 8 }}>
          Loading US Treasury yield curve…
        </div>
      ) : state.error || points.length < 2 ? (
        <div className="tv-empty-state" style={{ marginTop: 8 }}>
          {state.error
            ? "Could not load yield curve data."
            : "Yield curve data unavailable."}
          {state.error && (
            <button onClick={state.retry}>Retry</button>
          )}
        </div>
      ) : (
        <>
          <div className="tv-feat-readout tv-tabnum">
            {focused ? (
              <>
                <span>
                  Tenor <b>{focused.label}</b>
                </span>
                <span>
                  Yield <b>{focused.yield.toFixed(2)}%</b>
                </span>
              </>
            ) : (
              <>
                <span>
                  10Y <b>{y10 != null ? `${y10.toFixed(2)}%` : "N/A"}</b>
                </span>
                <span>
                  2Y-10Y{" "}
                  <b
                    className={
                      spreadBps != null && spreadBps < 0 ? "tv-down" : "tv-up"
                    }
                  >
                    {spreadBps != null
                      ? `${spreadBps >= 0 ? "+" : ""}${spreadBps} bps`
                      : "N/A"}
                  </b>
                </span>
              </>
            )}
          </div>

          <svg
            className="tv-yc-svg"
            viewBox={`0 0 ${w} ${h}`}
            role="img"
            aria-label="US Treasury yield curve"
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = ((e.clientX - rect.left) / rect.width) * w;
              const idx = Math.max(
                0,
                Math.min(
                  points.length - 1,
                  Math.round(((relX - padL) / plotW) * (points.length - 1)),
                ),
              );
              setHoverIdx(idx);
            }}
            onPointerLeave={() => setHoverIdx(null)}
          >
            {[0, 1, 2, 3].map((step) => {
              const yy = padT + (plotH * step) / 3;
              const val = maxY - ((maxY - minY) * step) / 3;
              return (
                <g key={step}>
                  <line
                    x1={padL}
                    y1={yy}
                    x2={w - padR}
                    y2={yy}
                    stroke="#eff1f5"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 8}
                    y={yy + 4}
                    textAnchor="end"
                    fontSize="10.5"
                    fill="#707070"
                  >
                    {val.toFixed(2)}%
                  </text>
                </g>
              );
            })}

            <path
              d={points
                .map(
                  (p, i) =>
                    `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)} ${yOf(p.yield).toFixed(1)}`,
                )
                .join(" ")}
              fill="none"
              stroke="#2962ff"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />

            {points.map((p, i) => (
              <g key={p.label}>
                <text
                  x={xOf(i)}
                  y={h - 6}
                  textAnchor="middle"
                  fontSize="10.5"
                  fill="#707070"
                >
                  {p.label}
                </text>
                <circle
                  cx={xOf(i)}
                  cy={yOf(p.yield)}
                  r={hoverIdx === i ? 5.2 : 3.6}
                  fill="#2962ff"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
              </g>
            ))}
          </svg>

          <div className="tv-yc-chips tv-tabnum">
            <span className="tv-stat-chip">
              2Y<b>{y2 != null ? `${y2.toFixed(2)}%` : "N/A"}</b>
            </span>
            <span className="tv-stat-chip">
              10Y<b>{y10 != null ? `${y10.toFixed(2)}%` : "N/A"}</b>
            </span>
            <span className="tv-stat-chip">
              2Y-10Y
              <b>
                {spreadBps != null
                  ? `${spreadBps >= 0 ? "+" : ""}${spreadBps} bps`
                  : "N/A"}
              </b>
            </span>
            <span className="tv-stat-chip">
              30Y<b>{y30 != null ? `${y30.toFixed(2)}%` : "N/A"}</b>
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function FearGreedCard() {
  const state = useMarket<FearGreedData | null>(
    "/api/market/fear-greed",
    300000,
  );
  const fg = state.data;

  const score =
    fg && Number.isFinite(fg.score)
      ? Math.max(0, Math.min(100, fg.score))
      : null;
  const rawLabel = fg?.label ? String(fg.label) : "neutral";
  const label = rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1);
  const dateText = fg?.date
    ? stamp(Date.parse(fg.date), true).replace(/,.*$/, "")
    : "";

  const angle = score != null ? Math.PI - (score / 100) * Math.PI : Math.PI / 2;
  const cx = 110;
  const cy = 104;
  const rad = 80;
  const nx = cx + Math.cos(angle) * (rad - 12);
  const ny = cy - Math.sin(angle) * (rad - 12);
  const accent =
    score == null
      ? "#707070"
      : score >= 60
        ? "#089981"
        : score <= 40
          ? "#f23645"
          : "#f59e0b";

  const components = [
    ["Momentum", fg?.components?.momentum],
    ["News risk", fg?.components?.news_risk],
    ["Safe haven", fg?.components?.safe_haven],
    ["Volatility", fg?.components?.volatility],
  ] as const;

  return (
    <div className="tv-card">
      <div className="tv-card-head">
        <h3>Fear &amp; Greed index ›</h3>
        <span className="tv-card-sub">
          {dateText ? `${dateText} · ` : ""}Global · PIA SDK
        </span>
      </div>

      {state.loading ? (
        <div className="tv-empty-state" style={{ marginTop: 8 }}>
          Loading global sentiment…
        </div>
      ) : state.error || score == null ? (
        <div className="tv-empty-state" style={{ marginTop: 8 }}>
          {state.error
            ? "Could not load Fear & Greed index."
            : "Sentiment data unavailable."}
          {state.error && (
            <button onClick={state.retry}>Retry</button>
          )}
        </div>
      ) : (
        <div className="tv-fg-layout">
          <div>
            <svg
              className="tv-fg-svg"
              viewBox="0 0 220 164"
              role="img"
              aria-label={`Fear and Greed Index: ${score.toFixed(1)} (${label})`}
            >
              <path
                d="M 30 104 A 80 80 0 0 1 190 104"
                fill="none"
                stroke="#ebebeb"
                strokeWidth="14"
                strokeLinecap="round"
              />
              <path
                d="M 30 104 A 80 80 0 0 1 78 31"
                fill="none"
                stroke="#f23645"
                strokeWidth="14"
                strokeLinecap="round"
                opacity="0.28"
              />
              <path
                d="M 85 28 A 80 80 0 0 1 135 28"
                fill="none"
                stroke="#f59e0b"
                strokeWidth="14"
                opacity="0.28"
              />
              <path
                d="M 142 31 A 80 80 0 0 1 190 104"
                fill="none"
                stroke="#089981"
                strokeWidth="14"
                strokeLinecap="round"
                opacity="0.35"
              />
              <line
                x1={cx}
                y1={cy}
                x2={nx}
                y2={ny}
                stroke="#0f0f0f"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <circle cx={cx} cy={cy} r="5.5" fill="#0f0f0f" />
              <text
                x="110"
                y="138"
                textAnchor="middle"
                fontSize="28"
                fontWeight="800"
                fill="#0f0f0f"
              >
                {score.toFixed(1)}
              </text>
              <text
                x="110"
                y="157"
                textAnchor="middle"
                fontSize="13"
                fontWeight="700"
                fill={accent}
              >
                {label}
              </text>
            </svg>
          </div>

          <div className="tv-fg-bars">
            {components.map(([name, val]) => {
              const v =
                typeof val === "number" && Number.isFinite(val)
                  ? Math.max(0, Math.min(100, val))
                  : null;
              return (
                <div key={name}>
                  <div className="tv-bar-item-head">
                    <span>{name}</span>
                    <b className="tv-tabnum">{v != null ? v.toFixed(1) : "N/A"}</b>
                  </div>
                  <div className="tv-bar-track">
                    <div
                      className="tv-bar-fill"
                      style={{
                        width: `${v ?? 0}%`,
                        background:
                          v == null
                            ? "#d1d5db"
                            : v >= 60
                              ? "#089981"
                              : v <= 40
                                ? "#f23645"
                                : "#2962ff",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function MacroCards() {
  return (
    <div className="tv-macro-grid">
      <YieldCurveCard />
      <FearGreedCard />
    </div>
  );
}
