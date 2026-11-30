// A modelled order book. No free feed carries US stock depth (the full book is a paid
// exchange product), so the book and depth chart are drawn around the real best bid and ask:
//   · level k on the bid side  = best bid − k × tick,  on the ask side best ask + k × tick
//   · size at level k (shares) = lot × (1 + k ÷ 12) × (0.5 + r),  r a fixed random number per
//     symbol, level and minute, so the book holds still between refreshes and moves each minute
//   · lot                      = the day's shares ÷ 390 minutes ÷ 40, at least 100, rounded to 100
//   · every 25th level is a wall: 3 × its size
// Only the touch (the best bid and ask) is real; the screens say so.
import type { Level } from "./market";

/** a fixed random number in [0, 1) for a string */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1_000_000) / 1_000_000;
}

export function modelBook(symbol: string, bid: number, ask: number, dayShares: number, levels = 120, tick = 0.01, now = Date.now()): { bids: Level[]; asks: Level[] } {
  const minute = Math.floor(now / 60_000);
  const lot = Math.max(100, Math.round(dayShares / 390 / 40 / 100) * 100);
  const round = (p: number) => Math.round(p / tick) * tick;
  const side = (from: number, dir: 1 | -1, key: string): Level[] =>
    Array.from({ length: levels }, (_, k) => {
      const size = lot * (1 + k / 12) * (0.5 + hash(`${symbol}:${key}:${k}:${minute}`)) * (k > 0 && k % 25 === 0 ? 3 : 1);
      return { price: +round(from + dir * k * tick).toFixed(4), qty: Math.max(1, Math.round(size)) };
    }).filter((l) => l.price > 0);
  return { bids: side(bid, -1, "b"), asks: side(ask, 1, "a") };
}
