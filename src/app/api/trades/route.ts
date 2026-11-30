// Your paper fills as a trade journal: buys open lots, sells close them first in, first out.
// A closed lot is a Win or a Loss on its own P&L; a lot still held is Open.
import { paper, type Fill } from "@/lib/alpaca";
import { SYMBOLS } from "@/lib/market";

export async function GET() {
  try {
    const fills = (await paper<Fill[]>("/account/activities/FILL?direction=asc&page_size=100", 4_000, "fills"))
      .filter((f) => SYMBOLS.includes(f.symbol))
      .map((f) => ({ id: f.id, asset: f.symbol, buy: f.side === "buy", qty: +f.qty, price: +f.price, time: Date.parse(f.transaction_time) }));
    const rows: Record<string, unknown>[] = [];
    const open = new Map<string, { id: string; qty: number; price: number; time: number }[]>();
    for (const f of fills) {
      const lots = open.get(f.asset) ?? [];
      if (f.buy) { lots.push({ id: f.id, qty: f.qty, price: f.price, time: f.time }); open.set(f.asset, lots); continue; }
      let left = f.qty;
      while (left > 1e-9 && lots.length) {
        const lot = lots[0], q = Math.min(lot.qty, left);
        const pnl = (f.price - lot.price) * q;
        rows.push({ id: `${lot.id}-${f.id}`, at: new Date(lot.time).toISOString(), asset: f.asset, side: "Long", qty: q, notional: q * lot.price, entry: lot.price, exit: f.price, pnl, slippage: 0, holdMin: Math.round((f.time - lot.time) / 60000), status: pnl >= 0 ? "Win" : "Loss" });
        lot.qty -= q; left -= q;
        if (lot.qty <= 1e-9) lots.shift();
      }
    }
    for (const [asset, lots] of open) for (const lot of lots) rows.push({ id: lot.id, at: new Date(lot.time).toISOString(), asset, side: "Long", qty: lot.qty, notional: lot.qty * lot.price, entry: lot.price, exit: null, pnl: null, slippage: 0, holdMin: null, status: "Open" });
    rows.sort((a, b) => String(b.at).localeCompare(String(a.at)));
    return Response.json({ rows });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
