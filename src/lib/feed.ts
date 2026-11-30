// Server only: the market data behind /api/market. With Alpaca keys it is the real market
// (Alpaca's free plan: the IEX feed live, the whole market 15 minutes late); without keys it
// is the simulated feed (src/lib/sim.ts), so the app runs for anyone.
import { data, hasKeys, paper } from "./alpaca";
import { modelBook } from "./book";
import { DAY, inSession, isOpen, nyParts, nyTime } from "./hours";
import { SYMBOLS, tickOf, type Candle, type Clock, type Level, type Source, type Ticker } from "./market";
import { simCandles, simClock, simDayShares, simTicker } from "./sim";

export const source = (): Source => (hasKeys() ? "alpaca" : "simulated");

type Trade = { p: number; t: string };
type Quote = { bp: number; ap: number; t: string };
type Bar = { t: string; o: number; h: number; l: number; c: number; v: number; vw?: number };
type Snap = { latestTrade?: Trade; latestQuote?: Quote; dailyBar?: Bar; prevDailyBar?: Bar };

const newest = <T extends { t: string }>(xs: (T | undefined)[]) => xs.filter((x): x is T => !!x).sort((a, b) => Date.parse(b.t) - Date.parse(a.t))[0];

/** every board stock in two calls: IEX (live) and the whole market (15 minutes late) */
async function snapshots(): Promise<{ tickers: Ticker[]; shares: Record<string, number> }> {
  const q = SYMBOLS.join(",");
  const [iex, sip] = await Promise.all([
    data<Record<string, Snap>>(`/stocks/snapshots?symbols=${q}&feed=iex`),
    data<Record<string, Snap>>(`/stocks/snapshots?symbols=${q}&feed=delayed_sip`).catch(() => ({}) as Record<string, Snap>),
  ]);
  const shares: Record<string, number> = {};
  const tickers = SYMBOLS.flatMap((symbol) => {
    const a = iex[symbol] ?? {}, b = sip[symbol] ?? {};
    const trade = newest([a.latestTrade, b.latestTrade]);
    if (!trade) return [];
    // the day's bar from the whole market; in a session's first 15 minutes only IEX has it yet
    const fresh = a.dailyBar && b.dailyBar && Date.parse(a.dailyBar.t) > Date.parse(b.dailyBar.t);
    const day = fresh ? a.dailyBar! : b.dailyBar ?? a.dailyBar;
    const prevClose = fresh ? b.dailyBar!.c : (b.prevDailyBar ?? a.prevDailyBar)?.c ?? trade.p;
    // the price is the last trade in market hours; after the bell, the session's close (late trades do not move it)
    const inHours = isOpen(Date.parse(trade.t));
    const last = inHours || !day ? trade.p : day.c;
    const tick = tickOf(last);
    // the best bid and ask: the newest quote that is a real market; out of hours, one tick either side of the close
    const sane = (x?: Quote) => x && x.bp > 0 && x.ap > x.bp && (x.ap - x.bp) / last < 0.005;
    const quote = inHours ? newest([a.latestQuote, b.latestQuote].filter(sane)) : undefined;
    shares[symbol] = day?.v ?? 0;
    return [{
      symbol,
      lastPrice: last,
      prevClose,
      priceChangePercent: prevClose ? ((last - prevClose) / prevClose) * 100 : 0,
      quoteVolume: day ? day.v * (day.vw ?? day.c) : 0,
      highPrice: Math.max(day?.h ?? last, last),
      lowPrice: Math.min(day?.l ?? last, last),
      bid: quote?.bp ?? +(last - tick).toFixed(4),
      ask: quote?.ap ?? +(last + tick).toFixed(4),
      time: inHours || !day ? Date.parse(trade.t) : Date.parse(day.t),
    }];
  });
  return { tickers, shares };
}

export async function getClock(): Promise<Clock> {
  if (!hasKeys()) return simClock();
  const c = await paper<{ is_open: boolean; next_open: string; next_close: string }>("/clock", 30_000);
  return { open: c.is_open, nextOpen: Date.parse(c.next_open), nextClose: Date.parse(c.next_close), source: "alpaca" };
}

export async function getTickers(symbols: string[]): Promise<Ticker[]> {
  const want = symbols.filter((s) => SYMBOLS.includes(s));
  if (!hasKeys()) return want.map((s) => simTicker(s));
  const { tickers } = await snapshots();
  return tickers.filter((t) => want.includes(t.symbol));
}

export async function getCandles(symbol: string, interval: "1h" | "1d", limit: number): Promise<Candle[]> {
  if (!SYMBOLS.includes(symbol)) return [];
  if (!hasKeys()) return simCandles(symbol, interval, limit);
  const now = Date.now();
  // a free key reads whole-market bars up to 15 minutes ago; the live price is folded in below
  const end = new Date(now - 16 * 60_000).toISOString();
  const tradingDays = interval === "1d" ? limit : Math.ceil(limit / 7) + 2;
  const start = new Date(now - (tradingDays * 7 / 5 + 15) * DAY).toISOString();
  const tf = interval === "1d" ? "1Day" : "1Hour";
  // Alpaca pages a long range: follow the page tokens
  const url = `/stocks/${symbol}/bars?timeframe=${tf}&start=${start}&end=${end}&limit=10000&feed=sip&adjustment=split`;
  const raw: Bar[] = [];
  let token: string | null = null;
  for (let page = 0; page < 10; page++) {
    const r: { bars: Bar[] | null; next_page_token?: string | null } = await data(token ? `${url}&page_token=${encodeURIComponent(token)}` : url, 60_000);
    raw.push(...(r.bars ?? []));
    token = r.next_page_token ?? null;
    if (!token) break;
  }
  let bars: Candle[] = raw.map((b) => ({ time: Date.parse(b.t), open: b.o, high: b.h, low: b.l, close: b.c, volume: b.v }));
  // hourly: the regular session only, so a chart has no thin overnight bars. Alpaca's calendar
  // knows the holidays and the early closes (13:00 the day after Thanksgiving)
  if (interval === "1h") {
    const days = await paper<{ date: string; close: string }[]>(`/calendar?start=${start.slice(0, 10)}&end=${end.slice(0, 10)}`, 3_600_000).catch(() => null);
    const closes = new Map(days?.map((d) => [d.date, +d.close.slice(0, 2) * 60 + +d.close.slice(3, 5)]));
    bars = bars.filter((b) => {
      if (!days) return inSession(b.time);
      const p = nyParts(b.time);
      const close = closes.get(`${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`);
      return close !== undefined && p.h >= 9 && p.h * 60 < close;
    });
  }
  const clock = await getClock().catch(() => null);
  const t = clock?.open ? (await getTickers([symbol]))[0] : null;
  if (t && bars.length) {
    const p = nyParts(now);
    const stamp = interval === "1h" ? nyTime(p.y, p.m, p.d, p.h) : nyTime(p.y, p.m, p.d);
    const last = bars.at(-1)!;
    if (last.time === stamp) bars[bars.length - 1] = { ...last, close: t.lastPrice, high: Math.max(last.high, t.lastPrice), low: Math.min(last.low, t.lastPrice) };
    else if (stamp > last.time) bars.push({ time: stamp, open: last.close, high: Math.max(last.close, t.lastPrice), low: Math.min(last.close, t.lastPrice), close: t.lastPrice, volume: 0 });
  }
  return bars.slice(-limit);
}

export async function getDepth(symbol: string, limit: number): Promise<{ bids: Level[]; asks: Level[]; modelled: true }> {
  if (!SYMBOLS.includes(symbol)) return { bids: [], asks: [], modelled: true };
  const n = Math.min(200, Math.max(10, limit));
  if (!hasKeys()) {
    const t = simTicker(symbol);
    return { ...modelBook(symbol, t.bid, t.ask, simDayShares(symbol), n, tickOf(t.lastPrice)), modelled: true };
  }
  const { tickers, shares } = await snapshots();
  const t = tickers.find((x) => x.symbol === symbol);
  if (!t) return { bids: [], asks: [], modelled: true };
  return { ...modelBook(symbol, t.bid, t.ask, shares[symbol] ?? 0, n, tickOf(t.lastPrice)), modelled: true };
}
