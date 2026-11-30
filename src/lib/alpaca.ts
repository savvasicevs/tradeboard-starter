// Server only: Alpaca, for US stock market data and a paper trading account. The keys stay
// on the server (.env.local, or the host's env vars) and never reach the browser.
// Free keys: sign up at alpaca.markets, open the Paper account, and generate an API key.

const TRADE = "https://paper-api.alpaca.markets/v2";
const DATA = "https://data.alpaca.markets/v2";

const keys = () => {
  const id = process.env.ALPACA_KEY_ID;
  const secret = process.env.ALPACA_SECRET_KEY;
  return id && secret ? { id, secret } : null;
};
export const hasKeys = () => keys() !== null;

async function call<T>(url: string, init: RequestInit = {}): Promise<T> {
  const k = keys();
  if (!k) throw new Error("No Alpaca keys in .env.local");
  const res = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: { "APCA-API-KEY-ID": k.id, "APCA-API-SECRET-KEY": k.secret, "content-type": "application/json", ...(init.headers ?? {}) },
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(body?.message ?? `Alpaca answered ${res.status}`);
  return body as T;
}

// Every read is kept a few seconds, so many visitors polling at once stay far under
// Alpaca's 200 requests a minute on a free key.
const kept = new Map<string, { at: number; body: Promise<unknown> }>();
function cached<T>(key: string, ms: number, load: () => Promise<T>): Promise<T> {
  const hit = kept.get(key);
  if (hit && Date.now() - hit.at < ms) return hit.body as Promise<T>;
  const body = load();
  kept.set(key, { at: Date.now(), body });
  body.catch(() => kept.delete(key));
  return body;
}
/** after an order, the account reads start fresh */
export const forgetAccount = () => ["account", "positions", "fills"].forEach((k) => kept.delete(k));

/** market data; the free plan reads the IEX feed live and the full market (SIP) 15 minutes late */
export const data = <T>(path: string, ms = 5_000) => cached<T>(`data:${path}`, ms, () => call<T>(`${DATA}${path}`));
/** paper account reads */
export const paper = <T>(path: string, ms = 2_500, key = path) => cached<T>(key, ms, () => call<T>(`${TRADE}${path}`));
/** paper account writes */
export const paperPost = <T>(path: string, body: unknown) => call<T>(`${TRADE}${path}`, { method: "POST", body: JSON.stringify(body) });
export const paperDelete = <T>(path: string) => call<T>(`${TRADE}${path}`, { method: "DELETE" });

export type Position = { symbol: string; qty: string; market_value: string; current_price: string; change_today: string; avg_entry_price: string };
export type Account = { cash: string; equity: string; last_equity: string; buying_power: string };
export type Fill = { id: string; symbol: string; side: "buy" | "sell" | "sell_short"; qty: string; price: string; transaction_time: string };
export type AlpacaOrder = { id: string; status: string; symbol: string; side: string; qty: string | null; notional: string | null; filled_qty: string; filled_avg_price: string | null };
