# Tradeboard starter

The data layer for [Tradeboard](https://ssych.com/case-studies/tradeboard), with no screens yet. Paste `PROMPT.md` into Claude Code and it builds the three screens, Markets, Trade and Holdings, with the free [ssych](https://ssych.com) components.

- `src/lib/market.ts`: US stock prices, candles and order books, read from `/api/market`
- `src/lib/feed.ts`: where they come from: Alpaca's free market data (IEX live, the whole market 15 minutes late), or a simulated feed (`src/lib/sim.ts`) when no keys are set
- `src/lib/signals.ts`: buy and sell signals from a 9/21 EMA crossover
- `src/app/api`: an Alpaca paper trading account: balances, trades, value history, orders
- `src/components/stock-icon.tsx` and `public/marks`: the company marks

## Run it

1. `npm install`
2. Optional: get free Alpaca paper keys at [alpaca.markets](https://alpaca.markets) and put them in `.env.local` (see `.env.example`). Without keys the market screens run on simulated prices, and the account routes ask for keys.
3. Open Claude Code in this folder and paste the contents of `PROMPT.md`.
4. `npm run dev`

The paper account uses fake money. Nothing here touches a real brokerage account.

## Good to know

- US stocks trade 9:30 to 16:00 New York time on weekdays. Out of hours the prices hold at the last trade, `/api/market/clock` says when the market opens, and Alpaca keeps a market order until the open.
- No free feed carries US stock depth, so the order book is modelled around the live best bid and ask (`src/lib/book.ts` has the formula).
