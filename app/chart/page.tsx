import { Suspense } from "react";
import { MarketShell } from "@/components/market-shell";

export const metadata = { title: "Supercharts | Orca" };
export default function ChartPage() {
  return (
    <Suspense fallback={<main>Loading Supercharts…</main>}>
      <MarketShell full />
    </Suspense>
  );
}
