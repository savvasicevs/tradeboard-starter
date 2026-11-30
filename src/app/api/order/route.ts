// An order on the Alpaca paper account, placed on the server. A market order is sized in
// dollars (Alpaca's notional: "buy 100" spends $100, fractional shares allowed); a limit
// order in shares at its price. Outside market hours Alpaca holds a market order for the
// next open. The public demo trades on one shared paper account, so each order is capped
// at MAX_USD and each visitor at LIMIT orders a minute: enough to try it, not to drain it.
import { forgetAccount, paperPost, type AlpacaOrder } from "@/lib/alpaca";
import { SYMBOLS } from "@/lib/market";

const MAX_USD = 1000;
const LIMIT = 10;
const seen = new Map<string, number[]>();

export async function POST(req: Request) {
  const { symbol, side, usd, type, price, qty } = (await req.json()) as { symbol?: string; side?: string; usd?: number; type?: string; price?: number; qty?: number };
  const limit = type === "limit";
  if (!symbol || !SYMBOLS.includes(symbol) || (side !== "BUY" && side !== "SELL") || (limit ? !(Number(qty) > 0 && Number(price) > 0) : !(Number(usd) > 0))) {
    return Response.json({ error: "symbol, side (BUY or SELL) and a positive usd amount (or qty and price for a limit) are needed" }, { status: 400 });
  }
  const notional = limit ? Number(qty) * Number(price) : Number(usd);
  if (notional > MAX_USD) return Response.json({ error: `Orders here are capped at $${MAX_USD.toLocaleString("en-US")}` }, { status: 400 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const now = Date.now();
  const recent = (seen.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= LIMIT) return Response.json({ error: "Too many orders, try again in a minute" }, { status: 429 });
  seen.set(ip, [...recent, now]);
  try {
    const o = await paperPost<AlpacaOrder>("/orders", {
      symbol,
      side: side.toLowerCase(),
      type: limit ? "limit" : "market",
      time_in_force: "day",
      ...(limit ? { qty: String(Math.floor(Number(qty) * 1000) / 1000), limit_price: Number(price).toFixed(2) } : { notional: Number(usd).toFixed(2) }),
    });
    forgetAccount();
    const filledQty = Number(o.filled_qty);
    return Response.json({ orderId: o.id, status: o.status, filled: o.status === "filled", qty: filledQty, usd: filledQty * Number(o.filled_avg_price ?? 0) });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
