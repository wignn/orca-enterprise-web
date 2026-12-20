# Orca Web

Run from `orca-web` with Bun. Use `bun install --frozen-lockfile`, set `PIA_API_KEY` in the ignored `.env.local` or server environment, then run `bun run dev --hostname 127.0.0.1`. Restart after changing credentials. Open http://127.0.0.1:3000/ or `/chart?symbol=BTCUSDT_PERP&timeframe=1h`.

Only the server uses `@piaa/sdk`. Never prefix this key with `NEXT_PUBLIC_`. The key needs market prices, symbol catalog, candle history and news permissions. Without it the app reports a configuration problem instead of serving mock data. Quotes and candles are snapshots refreshed every 15 seconds while visible, news every minute, catalog every five minutes. Source timestamps may be older, particularly outside market hours. The provider may not supply 24-hour percentage changes.

Use locally only. The read-only routes have no user authentication. Do not expose them publicly without access controls, quota protection and redistribution rights. There is no brokerage connection or order execution.

Checks: `bun test`, `bun run lint`, `bunx tsc --noEmit`, `bun run build`. Tests use synthetic inputs only and need no API key.

[TradingView Lightweight Charts™](https://www.tradingview.com/) v5.4.0. Copyright (c) 2026 TradingView, Inc. Licensed under Apache License 2.0. See `node_modules/lightweight-charts/LICENSE`.
