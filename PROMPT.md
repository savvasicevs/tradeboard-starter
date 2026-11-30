Build Tradeboard: a dark, three-screen trading dashboard (Markets, Trade, Holdings) on the data already in this app. The data layer is done: `src/lib/market.ts` (US stock prices, hourly and daily candles, the order book and the market clock, read from `/api/market`), `src/lib/signals.ts` (9/21 EMA crossover signals) and the Alpaca paper account routes in `src/app/api` (`/api/account`, `/api/trades`, `/api/history`, `/api/order`). Read them first. Use the ssych components below for every chart, table and control; write only the layout and the data mapping around them.

## 1. Setup

1. Add the ssych registry to `components.json`: `"registries": { "@ssych": "https://ssych.com/r/{name}.json" }`
2. Install, one command each: `npx shadcn@latest add @ssych/<name> --yes --overwrite` for stat-tile, ticker-tape, market-heatmap, watchlist-stack, segmented-control, candlestick, depth-chart, order-book, order-ticket, trade-journal-table, balance-header, graph-comparison, holdings-table.
3. Read each installed file in `src/components/ui` for its props before using it. Every one takes `className`; pass `w-full max-w-none` (plus your own spacing) so it fills its grid cell.
4. Append to `src/app/globals.css`:

```css
.dark { color-scheme: dark; }
.dark {
  --chart-1: #489ffa;
  --chart-2: #4dbe95;
  --chart-3: #c27c58;
  --chart-4: #e9ec89;
  --chart-5: #c88fcf;
  --chart-amber: #e8b45a;
}
```

## 2. Shell

- Root layout: Sora from `next/font/google` as `--font-geist-sans`, `className="dark ..."` on `<html>`, `bg-black text-foreground` on `<body>`.
- Header and main share one column: `mx-auto w-full max-w-[1512px] px-8`; main adds `pb-16 pt-2`.
- Header, left aligned, `flex items-center gap-6 py-4`: a small mark and "Tradeboard" (15px semibold), then right beside it a pill nav with Markets `/`, Trade `/trade/AAPL`, Holdings `/holdings`: track `rounded-full bg-foreground/[0.05] p-0.5`, each link `rounded-full px-3.5 py-1.5 text-[13px]`, active `bg-foreground/[0.09] text-foreground`, others `text-foreground/55`.
- Company marks: `stockIcon` from `src/components/stock-icon.tsx` (already in the app), passed to every component's `renderIcon`.

- `Panel`, `src/components/panel.tsx`, the box every table sits in: outer `rounded-3xl bg-foreground/[0.06] p-1.5`; an optional title row `flex items-center justify-between px-2.5 pb-1.5 pt-1` (a string title is an h2 `py-1.5 text-[15px] font-semibold`); inner `overflow-hidden rounded-[18px] bg-foreground/[0.025]`, with `pt-3` when an `inset` prop is set. No borders on panels.
- Style rules: no borders or outlines on cards, fills only; sentence case, never uppercase labels; numbers `tabular-nums`; up `var(--chart-up)`, down `var(--chart-down)`; a BUY/SELL pill is `rounded-full px-2 py-0.5 text-[11.5px] font-medium` on a 16% `color-mix` of its colour.

## 3. Markets (`/`), client component

- Data: `getTickers()` sorted by `quoteVolume` (the day's dollar volume), and `getClock()`, both refreshed every 10 s; `latest(await getCandles(s))` per symbol for its last signal; `getCandles(s, "1h", 8)` closes per symbol for the day's sparkline (the previous session's last hour, then this session's).
- State `watched`: the top 8 symbols by volume to start. The list, the map, the figures and the table all show only watched stocks.
- Market hours: while the market is closed the figures are the last session's, so say "last session" where you would say "today", and show `clockLine(clock)` ("Market closed · opens Mon 9:30 ET"). When `clock.source` is `"simulated"`, add "Simulated prices" to that line.
- Top to bottom, `space-y-6`:
  1. `TickerTape` over all tickers, full width.
  2. A row `flex items-end justify-between`: left, "Volume today, N watched stocks · <clock line>" (13px, /50) over the total watched volume as `$X.XXB` (40px semibold); right, `StatTile` with three items: latest signal BUY, latest signal SELL, up today, each as `n of N`.
  3. A grid `lg:grid-cols-[minmax(0,1fr)_380px] gap-6`: left `MarketHeatmap` sized by the day's volume in billions (`sizeLabel="Volume"`, `formatSize` as `$X.XXB`), its `height` set to the measured height of the right column (ResizeObserver) so both read as one row; right `WatchlistStack` titled "Trending": `stocks` = watched stocks, `candidates` = the rest, add and remove update `watched`, selecting a stock opens `/trade/<SYMBOL>`.
  4. `Panel` "Watched markets": a 5-column grid table `grid-cols-[1.5fr_1fr_0.7fr_1fr_1.3fr]` (Stock: 24px mark, then ticker and name on one line, the name at /45; Price with 2 decimals, 4 below $1; Day change, Volume in $B (or $M below a billion), Latest signal pill + how long ago), each row a link to its Trade screen, rows split by `border-t border-foreground/[0.05]`.

## 4. Trade (`/trade/[symbol]`), client component

- Data, every 5 s: `getTickers([symbol])`, `getDepth(symbol, 120)`, `getCandles(symbol)` (1h, 200, regular session only), `getClock()`. Once: `/api/account` balances and `/api/trades` rows. `signals(candles)` for the signal list.
- Top to bottom, `space-y-5`:
  1. A row of stock chips for all `SYMBOLS` (mark + ticker, `rounded-full`, active one brighter), each a link.
  2. A grid `xl:grid-cols-[minmax(0,1fr)_300px_340px] items-start gap-5`:
     - Chart, book and ticket sit straight on the page: no Panel or card around any of them.
     - Chart column: a head row with the mark, name, `AAPL · USD`, the day's change ("today", or "last session" while closed), the clock line and a "Signal: BUY/SELL" pill, and on the right a `SegmentedControl` Price | Depth. Below it `Candlestick` (last 72 candles, `times` = each candle's time because the market closes overnight (if the installed Candlestick has no `times` prop, add `times?: number[]` and read a bar's time as `times?.[i] ?? start + i * interval`), volume as a multiple of their average, the signals as `markers`, `height={470}`) or `DepthChart` (`unit="shares"`, `sizeDp={0}`, `height={470}`, reaches about 100 ticks wide: `[r, r / 2.5, r / 5]`, `r = min(5, 100 × tick ÷ price × 100)`).
     - `OrderBook`, 11 rows, `tick` from `tickOf(price)` (a cent, 0.0001 below $1), `groupings` of 1, 5, 10 and 50 ticks, `priceDp` from `dpOf(price)`, `unit="shares"`, `sizeDp={0}`; pass the same tick to `DepthChart`. Under it one quiet line: "Best bid and ask live; the levels behind them are modelled."
     - `OrderTicket`, rendered only once the price is in, `base` the symbol and `quote="USD"`, market by default, `feeRate={0}` (no commission), `sizeDp={3}` (fractional shares), keyed on the symbol and both balances so it resets after a fill, `defaultAmount` 0.5 above $500, 1 above $20, else 10, its balances from `/api/account` (cash is the `USD` line); `onSubmit` POSTs `{ symbol, side: "BUY"|"SELL", usd: total }` to `/api/order` (a limit: `{ symbol, side, type: "limit", qty, price }`), then shows the result as a line below the ticket (filled, or "Queued for the open" while the market is closed) and reloads balances and trades.
  3. `Panel` with `inset`, its title a `SegmentedControl` Signals | Your trades (`className="dark:border-transparent dark:bg-foreground/[0.06]"`): Signals shows `TradeJournalTable` with each signal as a $1,000 trade held to the next opposite signal (BUY = long, SELL = short, the newest still open); Your trades shows the `/api/trades` rows for this stock, or a one-line empty state.

## 5. Holdings (`/holdings`), client component

- Data: `/api/account` (balances already sorted by value, cash first as `USD`, and `dayChange`), `/api/trades`, and `getCandles(s, "1d", 252)` for each of `SYMBOLS` (a year of trading days).
- Top to bottom, `space-y-6`:
  1. A row: `BalanceHeader` with the total value and the day's move (`dayChange`, period "today"); on the right "Alpaca paper account · N positions" (13px, /45).
  2. `GraphComparison` "Your stocks over the year": one series per held stock that has candles (daily closes), periods 1M/3M/6M/1Y as 21/63/126/252 closes (trading days), the 4 largest selected, `max={5}`, `height={300}`.
  3. `Panel` with `inset`, its title a `SegmentedControl` Holdings | Trades: `HoldingsTable` "Largest holdings" (the 10 largest, cash included: value, price, day change, share of the total) or `TradeJournalTable` with all paper trades.

When done, run `npm run build` and fix anything it reports.
