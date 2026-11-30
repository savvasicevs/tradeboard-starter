// Market data for the screens: /api/market/tickers, /candles, /depth and /clock. Alpaca's
// keys stay on the server; the CDN keeps each answer a few seconds, so any number of
// visitors costs the same few calls a minute.
import type { NextRequest } from "next/server";
import { getCandles, getClock, getDepth, getTickers, source } from "@/lib/feed";
import { SYMBOLS } from "@/lib/market";

const ok = (body: unknown, seconds: number) =>
  Response.json(body, { headers: { "cache-control": `public, s-maxage=${seconds}, stale-while-revalidate=${seconds * 3}`, "x-market-source": source() } });

export async function GET(req: NextRequest, ctx: RouteContext<"/api/market/[op]">) {
  const { op } = await ctx.params;
  const q = req.nextUrl.searchParams;
  const symbol = (q.get("symbol") ?? "").toUpperCase();
  try {
    switch (op) {
      case "tickers":
        return ok(await getTickers((q.get("symbols") ?? SYMBOLS.join(",")).toUpperCase().split(",")), 5);
      case "candles": {
        const interval = q.get("interval") === "1d" ? "1d" : "1h";
        const limit = Math.min(400, Math.max(1, Number(q.get("limit")) || 200));
        return ok(await getCandles(symbol, interval, limit), interval === "1d" ? 300 : 30);
      }
      case "depth":
        return ok(await getDepth(symbol, Number(q.get("limit")) || 120), 5);
      case "clock":
        return ok(await getClock(), 30);
      default:
        return Response.json({ error: "unknown market route" }, { status: 404 });
    }
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
