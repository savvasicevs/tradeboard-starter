// The Alpaca paper account, read on the server so the keys never reach the browser: cash,
// then each position at its live price. `dayChange` is Alpaca's own: equity now minus
// equity at the last close.
import { paper, type Account, type Position } from "@/lib/alpaca";

export async function GET() {
  try {
    const [account, positions] = await Promise.all([paper<Account>("/account", 2_500, "account"), paper<Position[]>("/positions", 2_500, "positions")]);
    const cash = +account.cash;
    const balances = [
      { asset: "USD", free: cash, locked: 0, usd: cash, price: 1, change24h: 0 },
      ...positions.map((p) => ({ asset: p.symbol, free: +p.qty, locked: 0, usd: +p.market_value, price: +p.current_price, change24h: +p.change_today * 100 })),
    ]
      .filter((b) => b.usd >= 1)
      .sort((a, b) => b.usd - a.usd);
    return Response.json({ balances, equity: +account.equity, dayChange: +account.equity - +account.last_equity });
  } catch (e) {
    const msg = (e as Error).message;
    return Response.json({ error: /keys/.test(msg) ? "Add your free Alpaca paper keys to .env.local to see the account." : msg }, { status: /keys/.test(msg) ? 400 : 502 });
  }
}
