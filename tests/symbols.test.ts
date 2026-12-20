import { expect, test } from "bun:test";
import {
  SYMBOL_LOGOS,
  categoryForAsset,
  cleanSymbol,
  pickCategoryRows,
  symbolIconCandidate,
} from "../lib/symbols";

test("cleanSymbol strips _PERP suffix and FH_ prefix", () => {
  expect(cleanSymbol("BTCUSDT_PERP")).toBe("BTCUSDT");
  expect(cleanSymbol("FH_NAS100")).toBe("NAS100");
  expect(cleanSymbol("AAPL")).toBe("AAPL");
});

test("SYMBOL_LOGOS resolves verified surface modes", () => {
  expect(SYMBOL_LOGOS["US 500"]).toEqual({
    src: "/symbol-icons/US500.png",
    mode: "dark",
  });
  expect(symbolIconCandidate("GERMANY 40")).toEqual({
    src: "/symbol-icons/DE30.png",
    mode: "light",
  });
  expect(symbolIconCandidate("NVDA")).toEqual({
    src: "/symbol-icons/NVDA.png",
    mode: "light",
  });
  expect(symbolIconCandidate("MSFT")).toEqual({
    src: "/symbol-icons/MSFT.png",
    mode: "light",
  });
  expect(symbolIconCandidate("../bad")).toBeNull();
});

test("categoryForAsset and pickCategoryRows prioritize canonical tickers", () => {
  expect(categoryForAsset("metal")).toBe("Futures");
  expect(categoryForAsset("forex")).toBe("Forex");
  expect(categoryForAsset("bond")).toBe("Bonds");
  const rows = [
    { symbol: "ZZZ", price: 1, asset_type: "stock" },
    { symbol: "NVDA", price: 141, asset_type: "stock" },
    { symbol: "AAPL", price: 337, asset_type: "stock" },
    { symbol: "BTCUSDT_PERP", price: 46000, asset_type: "crypto" },
  ];
  expect(pickCategoryRows(rows, "Stocks", 3).map((r) => r.symbol)).toEqual([
    "AAPL",
    "NVDA",
    "ZZZ",
  ]);
});
