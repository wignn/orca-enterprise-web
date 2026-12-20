"use client";

import Image from "next/image";
import { useState } from "react";
import type { Row } from "@/lib/overview";
import { getSymbolMeta, symbolIconCandidate } from "@/lib/symbols";

function SolanaMark() {
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true">
      <circle cx="18" cy="18" r="18" fill="#0f1117" />
      <defs>
        <linearGradient id="orcaSolGrad" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#9945FF" />
          <stop offset="100%" stopColor="#14F195" />
        </linearGradient>
      </defs>
      <path
        fill="url(#orcaSolGrad)"
        d="M10.4 23.1c.15-.15.35-.24.57-.24h14.8c.36 0 .54.44.28.7l-2.6 2.6c-.15.15-.35.24-.57.24H8.08c-.36 0-.54-.44-.28-.7l2.6-2.6zm0-12.6c.15-.15.35-.24.57-.24h14.8c.36 0 .54.44.28.7l-2.6 2.6c-.15.15-.35.24-.57.24H8.08c-.36 0-.54-.44-.28-.7l2.6-2.6zm12.9 6.26c-.15-.15-.35-.24-.57-.24H7.93c-.36 0-.54.44-.28.7l2.6 2.6c.15.15.35.24.57.24h14.8c.36 0 .54-.44.28-.7l-2.6-2.6z"
      />
    </svg>
  );
}

function BnbMark() {
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true">
      <circle cx="18" cy="18" r="18" fill="#f3ba2f" />
      <path
        fill="#ffffff"
        d="M18 9.2l4.1 4.1-2.1 2.1L18 13.4l-2 2-2.1-2.1L18 9.2zm-6.7 6.7l2.1 2.1-2.1 2.1L9.2 18l2.1-2.1zm13.4 0L26.8 18l-2.1 2.1-2.1-2.1 2.1-2.1zM18 22.6l2-2 2.1 2.1L18 26.8l-4.1-4.1 2.1-2.1 2 2zm0-6.8l2.2 2.2-2.2 2.2-2.2-2.2L18 15.8z"
      />
    </svg>
  );
}

function HypeMark() {
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true">
      <circle cx="18" cy="18" r="18" fill="#0b1a19" />
      <path
        fill="#97fce4"
        d="M23.7 13.1c-2.6-.1-4 1.6-5.2 3.1-1.1 1.4-2.1 2.7-3.9 2.6-1.9-.1-2.8-1.4-2.9-3.1-.1-2.4 1.2-4.6 3.5-4.7 1.3-.1 2.3.5 3.1 1.2l1.4-1.8c-1.1-1-2.6-1.8-4.6-1.7-3.7.2-6 3.5-5.8 7.2.2 3.4 2.2 5.4 5.1 5.6 2.8.1 4.4-1.7 5.7-3.3 1-1.3 1.9-2.4 3.4-2.3 1.6.1 2.4 1.2 2.5 2.7.1 2.1-.9 4-2.9 4.2-1.2.1-2.2-.4-3-1.1l-1.4 1.8c1.1 1 2.5 1.7 4.4 1.6 3.5-.2 5.5-3.1 5.3-6.7-.2-3.1-2-5.1-4.7-5.3z"
      />
    </svg>
  );
}

function LogoImage({
  src,
  mode,
  sizeClass,
  px,
  badge,
  color,
}: {
  src: string;
  mode: "light" | "dark" | "visa" | "cover";
  sizeClass: string;
  px: number;
  badge: string;
  color: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        className={`tv-emblem ${sizeClass}`}
        style={{ background: color }}
        aria-hidden="true"
      >
        {badge}
      </span>
    );
  }

  const modeClass =
    mode === "dark"
      ? "tv-emblem-dark"
      : mode === "visa"
        ? "tv-emblem-visa"
        : mode === "cover"
          ? "tv-emblem-cover"
          : "tv-emblem-light";

  return (
    <span className={`tv-emblem ${sizeClass} ${modeClass}`} aria-hidden="true">
      <Image
        src={src}
        alt=""
        width={px}
        height={px}
        unoptimized
        onError={() => setFailed(true)}
      />
    </span>
  );
}

export function SymbolEmblem({
  row,
  size = "md",
}: {
  row: Pick<Row, "symbol" | "name" | "asset_type">;
  size?: "md" | "sm" | "xs";
}) {
  const meta = getSymbolMeta(row);
  const sizeClass = size === "sm" ? "is-sm" : size === "xs" ? "is-xs" : "";
  const px = size === "sm" ? 34 : size === "xs" ? 32 : 40;

  if (row.symbol === "SOLUSDT_PERP") {
    return (
      <span className={`tv-emblem ${sizeClass}`} aria-hidden="true">
        <SolanaMark />
      </span>
    );
  }
  if (row.symbol === "BNBUSDT_PERP") {
    return (
      <span className={`tv-emblem ${sizeClass}`} aria-hidden="true">
        <BnbMark />
      </span>
    );
  }
  if (row.symbol === "HYPEUSDT_PERP") {
    return (
      <span className={`tv-emblem ${sizeClass}`} aria-hidden="true">
        <HypeMark />
      </span>
    );
  }

  const candidate = symbolIconCandidate(row.symbol);
  if (!candidate) {
    return (
      <span
        className={`tv-emblem ${sizeClass}`}
        style={{ background: meta.color }}
        aria-hidden="true"
      >
        {meta.badge}
      </span>
    );
  }

  return (
    <LogoImage
      key={`${row.symbol}:${candidate.src}`}
      src={candidate.src}
      mode={candidate.mode}
      sizeClass={sizeClass}
      px={px}
      badge={meta.badge}
      color={meta.color}
    />
  );
}
