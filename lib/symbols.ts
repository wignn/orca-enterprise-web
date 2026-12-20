import type { Row } from "./overview";

export type LogoMode = "light" | "dark" | "visa" | "cover";

export type LogoConfig = {
  src: string;
  mode: LogoMode;
};

export type HomeCategory = {
  id: string;
  heading: string;
  types: readonly string[];
};

export const HOME_CATEGORIES: readonly HomeCategory[] = [
  { id: "Indices", heading: "Major indices", types: ["index"] },
  { id: "Stocks", heading: "US stocks", types: ["stock", "equity"] },
  { id: "Crypto", heading: "Crypto", types: ["crypto"] },
  { id: "Futures", heading: "Futures & commodities", types: ["metal", "commodity"] },
  { id: "Forex", heading: "Forex & currencies", types: ["forex", "fx"] },
  { id: "Bonds", heading: "Bonds & credit ETFs", types: ["bond"] },
];

export const SHOWCASE_SYMBOLS = [
  "BTCUSDT_PERP",
  "ETHUSDT_PERP",
  "US 500",
  "XAUUSD",
  "NVDA",
] as const;

export const PREFERRED_BY_CATEGORY: Record<string, readonly string[]> = {
  Indices: ["US 500", "FH_NAS100", "GERMANY 40", "UK 100", "IHSG", "DXY"],
  Stocks: ["AAPL", "NVDA", "COST", "JPM", "LLY", "V"],
  Crypto: ["BTCUSDT_PERP", "ETHUSDT_PERP", "SOLUSDT_PERP", "BNBUSDT_PERP", "HYPEUSDT_PERP"],
  Futures: ["XAUUSD", "XAGUSD", "XBRUSD", "XTIUSD", "NAT.GAS"],
  Forex: ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD"],
  Bonds: ["IBOXX USD HIGH YIELD", "EM MKT SOVR DEBT", "SENIOR LOAN"],
};

export const SYMBOL_LOGOS: Record<string, LogoConfig> = {
  "US 500": { src: "/symbol-icons/US500.png", mode: "dark" },
  FH_NAS100: { src: "/symbol-icons/FH_NAS100.png", mode: "light" },
  "GERMANY 40": { src: "/symbol-icons/DE30.png", mode: "light" },
  "UK 100": { src: "/symbol-icons/UK100.png", mode: "cover" },
  IHSG: { src: "/symbol-icons/IHSG.png", mode: "light" },
  DXY: { src: "/symbol-icons/DXY.png", mode: "cover" },
  BTCUSDT_PERP: { src: "/symbol-icons/BTCUSDT.png", mode: "light" },
  ETHUSDT_PERP: { src: "/symbol-icons/ETHUSDT.png", mode: "light" },
  AAPL: { src: "/symbol-icons/AAPL.png", mode: "dark" },
  NVDA: { src: "/symbol-icons/NVDA.png", mode: "light" },
  COST: { src: "/symbol-icons/COST.png", mode: "light" },
  JPM: { src: "/symbol-icons/JPM.png", mode: "light" },
  LLY: { src: "/symbol-icons/LLY.png", mode: "light" },
  V: { src: "/symbol-icons/V.png", mode: "visa" },
  XAUUSD: { src: "/symbol-icons/XAUUSD.png", mode: "cover" },
  XAGUSD: { src: "/symbol-icons/XAGUSD.png", mode: "cover" },
  XBRUSD: { src: "/symbol-icons/BRENT.png", mode: "light" },
  XTIUSD: { src: "/symbol-icons/WTI.png", mode: "light" },
  "NAT.GAS": { src: "/symbol-icons/NATGAS.png", mode: "light" },
  EURUSD: { src: "/symbol-icons/EURUSD.png", mode: "cover" },
  GBPUSD: { src: "/symbol-icons/GBPUSD.png", mode: "cover" },
  USDJPY: { src: "/symbol-icons/USDJPY.png", mode: "cover" },
  AUDUSD: { src: "/symbol-icons/AUDUSD.png", mode: "light" },
};

export const SYMBOL_META: Record<
  string,
  { badge: string; color: string; label: string; unit: string }
> = {
  "US 500": { badge: "500", color: "#e11d48", label: "S&P 500", unit: "POINT" },
  FH_NAS100: { badge: "NDX", color: "#0284c7", label: "Nasdaq 100", unit: "POINT" },
  "GERMANY 40": { badge: "DAX", color: "#1e3a8a", label: "Germany 40", unit: "EUR" },
  "UK 100": { badge: "UK", color: "#7c3aed", label: "FTSE 100", unit: "GBP" },
  IHSG: { badge: "IDX", color: "#dc2626", label: "IDX Composite", unit: "IDR" },
  DXY: { badge: "DXY", color: "#0f766e", label: "US Dollar Index", unit: "INDEX" },
  BTCUSDT_PERP: { badge: "BTC", color: "#f59e0b", label: "Bitcoin Perp", unit: "USDT" },
  ETHUSDT_PERP: { badge: "ETH", color: "#6366f1", label: "Ethereum Perp", unit: "USDT" },
  SOLUSDT_PERP: { badge: "SOL", color: "#059669", label: "Solana Perp", unit: "USDT" },
  BNBUSDT_PERP: { badge: "BNB", color: "#d97706", label: "BNB Perp", unit: "USDT" },
  HYPEUSDT_PERP: { badge: "HYP", color: "#0d9488", label: "HYPE Perp", unit: "USDT" },
  AAPL: { badge: "AA", color: "#171717", label: "Apple Inc.", unit: "USD" },
  NVDA: { badge: "NV", color: "#16a34a", label: "NVIDIA Corp.", unit: "USD" },
  COST: { badge: "CS", color: "#dc2626", label: "Costco Wholesale", unit: "USD" },
  JPM: { badge: "JP", color: "#1e40af", label: "JPMorgan Chase", unit: "USD" },
  LLY: { badge: "LL", color: "#b91c1c", label: "Eli Lilly", unit: "USD" },
  V: { badge: "V", color: "#1d4ed8", label: "Visa Inc.", unit: "USD" },
  XAUUSD: { badge: "Au", color: "#b45309", label: "Gold Spot", unit: "USD" },
  XAGUSD: { badge: "Ag", color: "#475569", label: "Silver Spot", unit: "USD" },
  XBRUSD: { badge: "BRN", color: "#0f172a", label: "Brent Crude", unit: "USD" },
  XTIUSD: { badge: "WTI", color: "#334155", label: "WTI Crude", unit: "USD" },
  "NAT.GAS": { badge: "GAS", color: "#0369a1", label: "Natural Gas", unit: "USD" },
  EURUSD: { badge: "EUR", color: "#1d4ed8", label: "Euro / US Dollar", unit: "USD" },
  GBPUSD: { badge: "GBP", color: "#6d28d9", label: "British Pound / USD", unit: "USD" },
  USDJPY: { badge: "JPY", color: "#be123c", label: "US Dollar / Yen", unit: "JPY" },
  AUDUSD: { badge: "AUD", color: "#047857", label: "Australian Dollar", unit: "USD" },
  "IBOXX USD HIGH YIELD": {
    badge: "HY",
    color: "#4338ca",
    label: "USD High Yield Bond",
    unit: "USD",
  },
  "EM MKT SOVR DEBT": {
    badge: "EM",
    color: "#0f766e",
    label: "EM Sovereign Debt",
    unit: "USD",
  },
  "SENIOR LOAN": {
    badge: "SL",
    color: "#334155",
    label: "Senior Loan ETF",
    unit: "USD",
  },
};

const TYPE_COLORS: Record<string, string> = {
  crypto: "#f59e0b",
  stock: "#1d4ed8",
  equity: "#1d4ed8",
  forex: "#047857",
  fx: "#047857",
  index: "#be123c",
  metal: "#b45309",
  commodity: "#334155",
  bond: "#4338ca",
};

export function cleanSymbol(symbol: string) {
  return symbol.replace(/_PERP$/, "").replace(/^FH_/, "");
}

export function getSymbolMeta(row: Pick<Row, "symbol" | "name" | "asset_type">) {
  const known = SYMBOL_META[row.symbol];
  if (known) return known;
  const cleaned = cleanSymbol(row.symbol);
  return {
    badge: cleaned.slice(0, 3).toUpperCase(),
    color: TYPE_COLORS[row.asset_type ?? ""] ?? "#475569",
    label: row.name && row.name !== row.symbol ? row.name : cleaned,
    unit: row.asset_type === "forex" || row.asset_type === "fx" ? "" : "USD",
  };
}

export function symbolIconCandidate(symbol: string): LogoConfig | null {
  const explicit = SYMBOL_LOGOS[symbol];
  if (explicit) return explicit;
  const cleaned = cleanSymbol(symbol).replace(/\s+/g, "");
  if (!/^[A-Z0-9._-]+$/i.test(cleaned)) return null;
  return {
    src: `/symbol-icons/${encodeURIComponent(cleaned)}.png`,
    mode: "light",
  };
}

export function categoryForAsset(assetType?: string): string {
  const found = HOME_CATEGORIES.find((c) =>
    c.types.includes(assetType ?? ""),
  );
  return found?.id ?? "Indices";
}

export function pickCategoryRows<T extends Row>(rows: T[], categoryId: string, limit = 6): T[] {
  const cfg = HOME_CATEGORIES.find((c) => c.id === categoryId) ?? HOME_CATEGORIES[0];
  const preferred = PREFERRED_BY_CATEGORY[cfg.id] ?? [];
  const rank = new Map(preferred.map((s, i) => [s, i]));
  return rows
    .filter((r) => cfg.types.includes(r.asset_type ?? "") && r.price != null)
    .sort(
      (a, b) =>
        (rank.get(a.symbol) ?? 999) - (rank.get(b.symbol) ?? 999) ||
        a.symbol.localeCompare(b.symbol),
    )
    .slice(0, limit);
}

export const TENOR_ORDER: readonly (readonly [string, string])[] = [
  ["USGG1M:IND", "1M"],
  ["USGG2M:IND", "2M"],
  ["USGG3M:IND", "3M"],
  ["USGG6M:IND", "6M"],
  ["USGG12M:IND", "1Y"],
  ["USGG2YR:IND", "2Y"],
  ["USGG3Y:IND", "3Y"],
  ["USGG5Y:IND", "5Y"],
  ["USGG7Y:IND", "7Y"],
  ["USGG10YR:IND", "10Y"],
  ["USGG20Y:IND", "20Y"],
  ["USGG30Y:IND", "30Y"],
];

export type WorkspaceSpec = {
  key: string;
  name: string;
  shortcut: string;
  description: string;
  capabilities: readonly string[];
};

export const WORKSPACES: readonly WorkspaceSpec[] = [
  {
    key: "F1",
    name: "Monitor",
    shortcut: "F1 / Ctrl+1",
    description:
      "Multi-asset command screen combining watchlist matrix, quick chart, orderbook depth, macro calendars, and Live TV.",
    capabilities: [
      "Multi-asset watchlist & cross-asset matrix",
      "Orderbook depth & trade tape",
      "Institutional news wire & Live TV",
      "Fear & Greed index & US Liquidity",
      "Mini heatmap & Tick Pulse",
      "Global macroeconomic calendar",
    ],
  },
  {
    key: "F2",
    name: "Alpha",
    shortcut: "F2 / Ctrl+2",
    description:
      "Dedicated charting and research workspace with multi-study tools, AI Agent review, PiaScript, and detached windows.",
    capabilities: [
      "Multi-study egui-charts & drawing tools",
      "AI Agent (Sentinel & Deep review)",
      "PiaScript editor & replay mode",
      "Alerts, screener & paper trading",
      "Detached native chart windows",
      "Low-latency native rendering",
    ],
  },
  {
    key: "F3",
    name: "Heatmap",
    shortcut: "F3 / Ctrl+3",
    description:
      "Zoomable multi-market treemap covering US equities, Crypto 25, Forex & Metals, Global Indices, and IDX.",
    capabilities: [
      "US Tech & S&P 500 treemap",
      "Crypto 25 performance map",
      "Forex & Metals overview",
      "Global Indices & IDX markets",
      "Live Feed sector sizing",
      "Instant symbol click-through",
    ],
  },
  {
    key: "F4",
    name: "Global Map",
    shortcut: "F4 / Ctrl+4",
    description:
      "Keyless interactive map tracking geopolitical risk zones, maritime chokepoints, vessels, and flight activity.",
    capabilities: [
      "Geopolitical risk zone overlays",
      "Maritime chokepoint monitoring",
      "Vessel tracking feed",
      "Flight activity tracking",
      "Zero base-map API key needed",
      "Built for macro context",
    ],
  },
  {
    key: "F5",
    name: "News",
    shortcut: "F5 / Ctrl+5",
    description:
      "Institutional wire reader with in-app translation alongside an X / Twitter feed and media lightbox.",
    capabilities: [
      "Institutional market wire",
      "In-app full-text article reader",
      "Auto-translation support",
      "X / Twitter feed integration",
      "In-app media lightbox",
      "Fast headline filtering",
    ],
  },
];

export const RELEASE_INFO = {
  version: "3.2.0",
  platform: "Windows x64",
  repoUrl: "https://github.com/wignn/orca",
  latestReleaseUrl: "https://github.com/wignn/orca/releases/latest",
  changelogUrl: "https://github.com/wignn/orca/blob/main/CHANGELOG.md",
  installerFile: "ORCA-Enterprise_3.2.0_x64-setup.exe",
  portableFile: "ORCA-Enterprise_3.2.0_windows-x86_64-portable.zip",
  verifyCommand:
    "cargo run --release --locked -p orca-core --example orca-release-verify -- sig ORCA-Enterprise_3.2.0_x64-setup.exe ORCA-Enterprise_3.2.0_x64-setup.exe.sig",
} as const;
