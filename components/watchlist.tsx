import { useEffect, useState, useSyncExternalStore } from "react";
import { IconPlus, IconX } from "@tabler/icons-react";
import { readList } from "@/lib/chart";
import { useDesk } from "./market-shell";
import { QuoteRow } from "./overview";

const key = "orca.watchlist";
function read() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function subscribe(fn: () => void) {
  window.addEventListener("storage", fn);
  return () => window.removeEventListener("storage", fn);
}
export function Watchlist({ onSelect }: { onSelect?: () => void }) {
  const {
    symbol,
    rows,
    realtime: { ensureSubscribed },
  } = useDesk();
  const stored = useSyncExternalStore(subscribe, read, () => null);
  const [session, setSession] = useState<string[]>();
  const list = session ?? readList(stored);
  const listKey = list.join(",");
  useEffect(() => {
    if (listKey) ensureSubscribed(listKey.split(","));
  }, [listKey, ensureSubscribed]);
  function update(items: string[]) {
    try {
      localStorage.setItem(key, JSON.stringify(items));
      window.dispatchEvent(new Event("storage"));
    } catch {
      setSession(items);
    }
  }
  return (
    <section className="watchlist">
      <h2>Watchlist</h2>
      <button
        className="add"
        disabled={list.includes(symbol)}
        onClick={() => update([...list, symbol])}
      >
        <IconPlus size={17} aria-hidden />
        {list.includes(symbol) ? "Watching" : "Add"} {symbol}
      </button>
      {session && <small>Changes are only saved in this tab.</small>}
      {!list.length && (
        <p className="notice">Search for a symbol and add it here.</p>
      )}
      {list.map((id) => (
        <div key={id} className="watch-row">
          <QuoteRow
            row={rows.find((r) => r.symbol === id) ?? { symbol: id }}
            afterSelect={onSelect}
          />
          <button
            aria-label={`Remove ${id}`}
            onClick={(event) => {
              const panel = event.currentTarget.closest("section");
              update(list.filter((s) => s !== id));
              requestAnimationFrame(() =>
                panel
                  ?.querySelector<HTMLButtonElement>("button:not(:disabled)")
                  ?.focus(),
              );
            }}
          >
            <IconX size={16} aria-hidden />
          </button>
        </div>
      ))}
    </section>
  );
}
