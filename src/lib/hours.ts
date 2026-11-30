// US stock market hours, in New York time: 9:30 to 16:00, Monday to Friday.
// The live feed asks Alpaca's clock, which also knows the holidays; this file is the
// calendar for everything else (the simulated feed, which bars count as the session).

const NY = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  weekday: "short",
});

export const HOUR = 3_600_000;
export const DAY = 86_400_000;
const OPEN_MIN = 9 * 60 + 30;
const CLOSE_MIN = 16 * 60;

/** a moment's date and time on the New York clock */
export function nyParts(t: number) {
  const p = Object.fromEntries(NY.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, weekday: p.weekday as string };
}

/** a New York wall-clock time as a moment (ms since epoch) */
export function nyTime(y: number, m: number, d: number, h = 0, min = 0): number {
  const guess = Date.UTC(y, m - 1, d, h, min);
  const p = nyParts(guess);
  const off = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min) - guess;
  return guess - off;
}

const isWeekday = (y: number, m: number, d: number) => {
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return wd !== 0 && wd !== 6;
};

/** the New York calendar day `offset` days from t's, as y/m/d */
function dayFrom(t: number, offset: number) {
  const p = nyParts(t);
  const u = new Date(Date.UTC(p.y, p.m - 1, p.d + offset));
  return { y: u.getUTCFullYear(), m: u.getUTCMonth() + 1, d: u.getUTCDate() };
}

/** one regular session: its open and close, as moments */
export type Session = { open: number; close: number };

function sessionOn(y: number, m: number, d: number): Session | null {
  return isWeekday(y, m, d) ? { open: nyTime(y, m, d, 9, 30), close: nyTime(y, m, d, 16) } : null;
}

/** the regular sessions that have started by t, newest first */
export function pastSessions(t: number, count: number): Session[] {
  const out: Session[] = [];
  for (let k = 0; out.length < count && k < count * 2 + 10; k++) {
    const { y, m, d } = dayFrom(t, -k);
    const s = sessionOn(y, m, d);
    if (s && s.open <= t) out.push(s);
  }
  return out;
}

export function isOpen(t: number): boolean {
  const p = nyParts(t);
  const min = p.h * 60 + p.min;
  return isWeekday(p.y, p.m, p.d) && min >= OPEN_MIN && min < CLOSE_MIN;
}

/** the next open after t, and the close of the session t is in (or the next one) */
export function nextBell(t: number): { nextOpen: number; nextClose: number } {
  let nextOpen = 0, nextClose = 0;
  for (let k = 0; k < 10 && (!nextOpen || !nextClose); k++) {
    const { y, m, d } = dayFrom(t, k);
    const s = sessionOn(y, m, d);
    if (!s) continue;
    if (!nextOpen && s.open > t) nextOpen = s.open;
    if (!nextClose && s.close > t) nextClose = s.close;
  }
  return { nextOpen, nextClose };
}

/** an hourly bar counts when it starts 9:00 to 15:00 New York time on a weekday (the 9:00 bar holds 9:30 to 10:00) */
export function inSession(barStart: number): boolean {
  const p = nyParts(barStart);
  return isWeekday(p.y, p.m, p.d) && p.h >= 9 && p.h <= 15;
}

/** "Mon 9:30 ET" */
export function bellLabel(t: number): string {
  const p = nyParts(t);
  return `${p.weekday} ${p.h}:${String(p.min).padStart(2, "0")} ET`;
}
