// What the paper account was worth over time, from Alpaca's own portfolio history: one
// equity value per step, in market hours only.
import { paper } from "@/lib/alpaca";

const WINDOWS = [
  { key: "1d", label: "1D", period: "1D", timeframe: "15Min", length: 1, unit: "d" },
  { key: "1w", label: "1W", period: "1W", timeframe: "1H", length: 7, unit: "d" },
  { key: "1m", label: "1M", period: "1M", timeframe: "1D", length: 30, unit: "d" },
  { key: "all", label: "1Y", period: "1A", timeframe: "1D", length: 52, unit: "w" },
] as const;

export async function GET() {
  try {
    const windows = await Promise.all(WINDOWS.map(async (w) => {
      const h = await paper<{ equity: (number | null)[]; timestamp: number[] }>(`/account/portfolio/history?period=${w.period}&timeframe=${w.timeframe}&intraday_reporting=market_hours`, 60_000);
      const series = h.equity.filter((v): v is number => v !== null && v > 0);
      return { key: w.key, label: w.label, series, length: w.length, unit: w.unit };
    }));
    return Response.json({ windows });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
