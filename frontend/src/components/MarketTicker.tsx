import { RatePoint, RatesSnapshot } from '../api'
import { formatInstrumentValue } from '../market-format'

interface MarketTickerProps {
  rates: RatesSnapshot | null
}

function formatChange(changePct: number | null | undefined) {
  if (changePct === null || changePct === undefined) return 'Change unavailable'
  const sign = changePct > 0 ? '+' : ''
  const arrow = changePct > 0 ? '▲' : changePct < 0 ? '▼' : ''
  return `${sign}${changePct.toFixed(2)}%${arrow ? ` ${arrow}` : ''}`
}

function getChangeClass(changePct: number | null | undefined) {
  if (changePct === null || changePct === undefined || changePct === 0) return 'ticker-change-neutral'
  return changePct > 0 ? 'ticker-change-positive' : 'ticker-change-negative'
}

function MarketTicker({ rates }: MarketTickerProps) {
  const indexes = rates?.indexes ?? []
  const tickers: { id: string; label: string; marker: string; quote?: RatePoint }[] = [
    { id: 'sp500', label: 'S&P 500', marker: '↗', quote: indexes.find((index) => index.symbol === '^GSPC') },
    { id: 'nasdaq', label: 'Nasdaq', marker: 'N', quote: indexes.find((index) => index.symbol === '^IXIC') },
    { id: 'dow', label: 'Dow Jones', marker: '▰', quote: indexes.find((index) => index.symbol === '^DJI') },
    { id: 'crude', label: 'WTI Crude', marker: '◆', quote: rates?.rates.crudeOil },
    { id: 'gold', label: 'Gold', marker: '▰', quote: rates?.rates.gold }
  ]

  return (
    <section className="market-ticker-strip" aria-label="Market snapshot">
      <div className="market-ticker-list">
        {tickers.map(({ id, label, marker, quote }) => (
          <div className={`market-ticker-item ticker-${id}`} key={id}>
            <span className="market-ticker-marker" aria-hidden="true">{marker}</span>
            <div className="market-ticker-quote">
              <span className="market-ticker-label">{label}</span>
              <strong>{formatInstrumentValue(quote)}</strong>
            </div>
            <span className={`market-ticker-change ${getChangeClass(quote?.changePct)}`}>
              {formatChange(quote?.changePct)}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}

export default MarketTicker
