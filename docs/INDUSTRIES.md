# Industry Lists

The application uses TradingView industry classifications to group stocks for CLI and web screening. The current industry list is stored in `all-stocks-by-industry.json`.

## Refresh Industry Data

```bash
npm run fetch:industries
node clean-tickers.js
```

The fetch command retrieves classifications from TradingView's scanner API. The cleaner removes invalid ticker symbols from the downloaded industry list.

## Screen an Industry

```bash
npm run dev -- --industry "Software - Application"
npm run dev -- --industry "Semiconductors"
```

Industry names are matched case-insensitively. The web UI provides searchable industry cards with stock counts and streaming evaluation.

## Other CLI Examples

```bash
# Evaluate individual stocks
npm run dev -- AAPL MSFT GOOGL

# Evaluate the user's watchlist
npm run dev -- --watchlist

# Rank stocks from the available industry lists
npm run dev -- --top 10
```
