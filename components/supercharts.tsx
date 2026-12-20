import { useRef } from "react";
import { IconList, IconX } from "@tabler/icons-react";
import { epoch, formatPrice, stamp, title } from "@/lib/overview";
import { Notice, SymbolSearch, useDesk } from "./market-shell";
import { MarketChart } from "./market-chart";
import { Watchlist } from "./watchlist";

export function Supercharts() {
  const { symbol, selected, prices, realtime, timeframe } = useDesk();
  const watch = useRef<HTMLDialogElement>(null);
  return (
    <main className="terminal">
      <div className="workspace">
        <div className="chart-heading">
          <SymbolSearch compact />
          <h1>{title(selected)}</h1>
          <strong>
            {formatPrice(selected.price, selected.price_precision)}
          </strong>
          <small>{stamp(epoch(selected))}</small>
          <span className={`stream-pill is-${realtime.status}`} role="status">
            <span className="stream-dot" aria-hidden="true" />
            {realtime.status === "live"
              ? "Live WS"
              : realtime.status === "fallback"
                ? "15s poll"
                : "Connecting"}
          </span>
          <button
            className="mobile-watch"
            aria-label="Open watchlist"
            onClick={() => watch.current?.showModal()}
          >
            <IconList aria-hidden />
          </button>
        </div>
        <Notice label="prices" state={prices} />
        <MarketChart symbol={symbol} timeframe={timeframe} compact={false} />
      </div>
      <aside>
        <Watchlist />
      </aside>
      <dialog aria-label="Watchlist" ref={watch}>
        <button
          className="close"
          aria-label="Close watchlist"
          onClick={() => watch.current?.close()}
        >
          <IconX aria-hidden />
        </button>
        <Watchlist onSelect={() => watch.current?.close()} />
      </dialog>
    </main>
  );
}
