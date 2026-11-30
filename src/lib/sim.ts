// The simulated feed: what the app shows when no Alpaca keys are set, so it runs for anyone
// with no sign-up. Every price is a pure function of the symbol and the time, so every
// visitor, refresh and chart agrees, and it trades only in market hours (9:30 to 16:00 New
// York, weekdays; holidays are not skipped).
//   · price(t)  = anchor × e^(wave(τ) − wave(τ0)),  t0 = 2026-11-27 16:00 New York
//   · τ         = trading time: the market hours before t (6.5 a weekday), so a session opens
//                 where the last one closed and nothing moves overnight
//   · wave(τ)   = Σ amplitude × sin(2π τ ÷ period + phase), five periods from 60 sessions to
//                 2.5 hours, the phases fixed per symbol, plus a random step each trading hour
//   · volume    = the symbol's usual day ÷ 6.5 hours, × a U across the day (busy at the bells)
// Nothing here is a real quote: the screens label it "Simulated prices".
import { hash } from "./book";
import { HOUR, isOpen, nextBell, nyParts, nyTime, pastSessions } from "./hours";
import type { Candle, Clock, Ticker } from "./market";

/** the last close before t0 and the usual shares traded a day */
const ANCHOR: Record<string, { price: number; shares: number; vol: number }> = {
  AAPL: { price: 358.54, shares: 45e6, vol: 1 },
  MSFT: { price: 492.85, shares: 20e6, vol: 0.9 },
  NVDA: { price: 150.49, shares: 190e6, vol: 1.6 },
  GOOGL: { price: 274.96, shares: 28e6, vol: 1.1 },
  AMZN: { price: 254.12, shares: 35e6, vol: 1.2 },
  META: { price: 628.96, shares: 13e6, vol: 1.3 },
  TSLA: { price: 400, shares: 80e6, vol: 2.2 },
  NFLX: { price: 60.93, shares: 30e6, vol: 1.4 },
  SPOT: { price: 620.38, shares: 1.6e6, vol: 1.5 },
  SNAP: { price: 5.19, shares: 25e6, vol: 2 },
  SMCI: { price: 23.76, shares: 25e6, vol: 2.4 },
};
const T0 = nyTime(2026, 11, 27, 16);
const PERIODS = [60 * 6.5, 23 * 6.5, 6 * 6.5, 9, 2.5].map((h) => h * HOUR);
const AMPS = [0.09, 0.04, 0.018, 0.007, 0.003];
const SESSION = 6.5 * HOUR;

/** weekdays in the New York calendar days before day number d (day 0 = 1970-01-01, a Thursday) */
function weekdaysBefore(d: number): number {
  const weeks = Math.floor(d / 7);
  let n = weeks * 5;
  for (let k = weeks * 7; k < d; k++) n += (k + 3) % 7 < 5 ? 1 : 0; // (k + 3) % 7: Monday is 0
  return n;
}

/** trading time at t: every full session before t's day, plus the part of t's session gone by */
function tradingTime(t: number): number {
  const p = nyParts(t);
  const day = Math.round(Date.UTC(p.y, p.m - 1, p.d) / 86_400_000);
  const weekday = (day + 3) % 7 < 5;
  const into = weekday ? Math.min(SESSION, Math.max(0, t - nyTime(p.y, p.m, p.d, 9, 30))) : 0;
  return weekdaysBefore(day) * SESSION + into;
}

function wave(sym: string, t: number): number {
  const a = ANCHOR[sym]?.vol ?? 1;
  let w = 0;
  PERIODS.forEach((p, i) => (w += AMPS[i] * a * Math.sin((2 * Math.PI * t) / p + hash(`${sym}:phase:${i}`) * 2 * Math.PI)));
  // a random step each trading hour, eased across the hour so the line has no jumps
  const h = Math.floor(t / HOUR), f = (t - h * HOUR) / HOUR;
  const n = (k: number) => (hash(`${sym}:n:${k}`) - 0.5) * 0.006 * a;
  return w + n(h) * (1 - f) + n(h + 1) * f;
}

export const priceAt = (sym: string, t: number) => {
  const p = (ANCHOR[sym]?.price ?? 100) * Math.exp(wave(sym, tradingTime(t)) - wave(sym, tradingTime(T0)));
  return Math.round(p * 100) / 100;
};

/** the last moment the market traded at or before t */
function lastTraded(t: number): number {
  if (isOpen(t)) return t;
  const s = pastSessions(t, 1)[0];
  return Math.min(t, s.close);
}

/** a bar over [from, to): eight samples give the open, high, low and close */
function bar(sym: string, from: number, to: number, shares: number): Candle {
  const ps = Array.from({ length: 9 }, (_, i) => priceAt(sym, from + ((to - from) * i) / 8));
  return { time: from, open: ps[0], high: Math.max(...ps), low: Math.min(...ps), close: ps[8], volume: Math.round(shares) };
}

/** the session's share of volume at minute m after the open: a U, heavier at the bells */
const busy = (m: number) => 0.6 + 1.4 * ((m - 195) / 195) ** 2;

export function simCandles(sym: string, interval: "1h" | "1d", limit: number, now = Date.now()): Candle[] {
  const day = ANCHOR[sym]?.shares ?? 10e6;
  const sessions = pastSessions(now, interval === "1d" ? limit : Math.ceil(limit / 7) + 1).reverse();
  if (interval === "1d") {
    return sessions.map((s) => {
      const end = Math.min(s.close, now);
      const c = bar(sym, s.open, end, day * (0.7 + 0.6 * hash(`${sym}:d:${s.open}`)) * ((end - s.open) / (s.close - s.open)));
      // a daily bar is stamped at New York midnight, as Alpaca stamps them
      const p = nyParts(s.open);
      return { ...c, time: nyTime(p.y, p.m, p.d) };
    }).slice(-limit);
  }
  const out: Candle[] = [];
  for (const s of sessions) {
    const p = nyParts(s.open);
    for (let h = 9; h <= 15; h++) {
      const stamp = nyTime(p.y, p.m, p.d, h);
      const from = Math.max(stamp, s.open), to = Math.min(stamp + HOUR, s.close, now);
      if (from >= now) break;
      const m = (from - s.open) / 60_000;
      out.push({ ...bar(sym, from, to, (day / 6.5) * busy(m) * ((to - from) / HOUR) * (0.7 + 0.6 * hash(`${sym}:h:${stamp}`))), time: stamp });
    }
  }
  return out.slice(-limit);
}

export function simTicker(sym: string, now = Date.now()): Ticker {
  const t = lastTraded(now);
  const before = pastSessions(t, 2)[1];
  const last = priceAt(sym, t);
  const prevClose = priceAt(sym, before.close);
  const day = simCandles(sym, "1d", 1, t)[0];
  // a spread of one to three cents, the bid at or just under the last trade
  const ticks = 1 + Math.floor(hash(`${sym}:s:${Math.floor(now / 60_000)}`) * 3);
  const bid = Math.round((last - Math.floor(ticks / 2) * 0.01) * 100) / 100;
  return {
    symbol: sym,
    lastPrice: last,
    prevClose,
    priceChangePercent: ((last - prevClose) / prevClose) * 100,
    quoteVolume: day.volume * ((day.open + day.close) / 2),
    highPrice: day.high,
    lowPrice: day.low,
    bid,
    ask: Math.round((bid + ticks * 0.01) * 100) / 100,
    time: t,
  };
}

export const simDayShares = (sym: string) => ANCHOR[sym]?.shares ?? 10e6;

export function simClock(now = Date.now()): Clock {
  return { open: isOpen(now), ...nextBell(now), source: "simulated" };
}
