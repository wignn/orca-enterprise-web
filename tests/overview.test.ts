import { expect, test } from "bun:test";
import {
  movers,
  safeArticle,
  formatPrice,
  searchRows,
  formatChange,
  activeGroup,
} from "../lib/overview";

test("search outside a filter follows the new market and preserves All", () => {
  expect(activeGroup("Crypto", "metal")).toBe("Commodities");
  expect(activeGroup("All", "metal")).toBe("All");
  expect(activeGroup("Crypto", undefined)).toBe("All");
});
test("small signed changes are not shown as zero", () => {
  expect(formatChange(-0.001)).toBe("-<0.01%");
  expect(formatChange(0)).toBe("0.00%");
  expect(formatChange(1.2)).toBe("+1.20%");
});
const quote = (symbol: string, change_24h_pct?: number) => ({
  symbol,
  price: 1,
  change_24h_pct,
});
test("rank absolute changes, keep reported zero but skip missing", () => {
  expect(
    movers([quote("A"), quote("B", 0), quote("C", -4), quote("D", 2)]).map(
      (q) => q.symbol,
    ),
  ).toEqual(["C", "D", "B"]);
});
test("links must use absolute http or https", () => {
  expect(safeArticle("javascript:alert(1)")).toBeNull();
  expect(safeArticle("https:/example.org/news")).toBeNull();
  expect(safeArticle("https://example.org/news")).toBe(
    "https://example.org/news",
  );
});
test("precision respects small instruments", () => {
  expect(formatPrice(1.066605, 6)).toBe("1.066605");
  expect(formatPrice(0.00001234)).toBe("0.00001234");
});
test("prefer exact symbol and allow product name lookup", () => {
  const rows = [{ symbol: "BTCUSDT", name: "Bitcoin" }, { symbol: "BTC" }];
  expect(searchRows(rows, "btc")[0].symbol).toBe("BTC");
  expect(searchRows(rows, "coin")).toEqual([rows[0]]);
});
