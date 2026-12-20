import { Suspense } from "react";
import { MarketShell } from "@/components/market-shell";

export default function Home() {
  return (
    <Suspense fallback={<main>Loading markets…</main>}>
      <MarketShell />
    </Suspense>
  );
}
