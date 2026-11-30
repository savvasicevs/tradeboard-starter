// US stock market data for the screens. The browser asks our own /api/market routes, which
// read Alpaca's market data with the keys kept on the server (src/lib/feed.ts), or a
// simulated feed when no keys are set, so the app runs for anyone.
import { bellLabel } from "./hours";

/** the stocks on the board: each has its company mark in public/marks */
export const SYMBOLS = ["AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "META", "TSLA", "NFLX", "SPOT", "SNAP", "SMCI"];

export const NAMES: Record<string, string> = {
  AAPL: "Apple", MSFT: "Microsoft", NVDA: "NVIDIA", GOOGL: "Alphabet", AMZN: "Amazon", META: "Meta",
  TSLA: "Tesla", NFLX: "Netflix", SPOT: "Spotify", SNAP: "Snap", SMCI: "Supermicro", USD: "Cash",
};

/** the smallest price step: a cent at $1 and above, a hundredth of a cent below (SEC Rule 612) */
export const tickOf = (price: number) => (price < 1 ? 0.0001 : 0.01);
export const dpOf = (price: number) => (price < 1 ? 4 : 2);

export type Source = "alpaca" | "simulated";
/** one stock's day: the last trade against the previous session's close; volume in dollars */
export type Ticker = { symbol: string; lastPrice: number; priceChangePercent: number; quoteVolume: number; highPrice: number; lowPrice: number; prevClose: number; bid: number; ask: number; time: number };
export type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };
export type Level = { price: number; qty: number };
export type Clock = { open: boolean; nextOpen: number; nextClose: number; source: Source };

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`/api/market/${path}`);
  if (!res.ok) throw new Error(`market data ${res.status}`);
  return res.json();
}

export const getTickers = (symbols = SYMBOLS) => get<Ticker[]>(`tickers?symbols=${symbols.join(",")}`);
/** hourly bars are the regular session only (9:30 to 16:00 New York), so a chart has no overnight gaps */
export const getCandles = (symbol: string, interval: "1h" | "1d" = "1h", limit = 200) => get<Candle[]>(`candles?symbol=${symbol}&interval=${interval}&limit=${limit}`);
/** a book modelled around the live best bid and ask (see src/lib/book.ts) */
export const getDepth = (symbol: string, limit = 120) => get<{ bids: Level[]; asks: Level[]; modelled: true }>(`depth?symbol=${symbol}&limit=${limit}`);
export const getClock = () => get<Clock>("clock");

/** symbols are plain tickers; kept so a symbol and its asset read the same everywhere */
export const base = (symbol: string) => symbol;

/** "Market open · closes Fri 16:00 ET" or "Market closed · opens Mon 9:30 ET" */
export const clockLine = (c: Clock) => (c.open ? `Market open · closes ${bellLabel(c.nextClose)}` : `Market closed · opens ${bellLabel(c.nextOpen)}`);
