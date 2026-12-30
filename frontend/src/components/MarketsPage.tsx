import { useState } from 'react'
import { MarketIndex, RatePoint, RatesSnapshot } from '../api'
import { formatInstrumentValue } from '../market-format'
import './MarketsPage.css'

type PerformanceRange = '1M' | '3M' | '6M' | '1Y'

const PERFORMANCE_RANGES: { label: PerformanceRange; days: number; description: string }[] = [
  { label: '1M', days: 21, description: '1 month' },
  { label: '3M', days: 63, description: '3 months' },
  { label: '6M', days: 126, description: '6 months' },
  { label: '1Y', days: 252, description: '1 year' }
]

interface MarketsPageProps {
  rates: RatesSnapshot | null
  loading: boolean
  error: string
  onRefresh: () => void
}

function formatPercent(value: number | null) {
  if (value === null || !Number.isFinite(value)) return 'Unavailable'
  return `${value > 0 ? '+' : ''}${value.toFixed(2)}%`
}

function changeClass(value: number | null) {
  if (value === null || value === 0) return 'market-change-neutral'
  return value > 0 ? 'market-change-positive' : 'market-change-negative'
}

function getHistory(point: RatePoint | undefined) {
  return point?.history ?? []
}

function getPerformance(history: number[], range: PerformanceRange) {
  const rangeInfo = PERFORMANCE_RANGES.find((item) => item.label === range)!
  const points = history.slice(-rangeInfo.days)
  if (points.length < 2 || points[0] === 0) return null
  return ((points[points.length - 1] - points[0]) / points[0]) * 100
}

function HistoryChart({ values, large = false, negative = false }: {
  values: number[]
  large?: boolean
  negative?: boolean
}) {
  if (values.length < 2) {
    return <div className="market-history-empty">Historical data is unavailable.</div>
  }

  const width = 1000
  const height = large ? 260 : 90
  const padding = large ? 12 : 5
  const min = Math.min(...values)
  const max = Math.max(...values)
  const spread = max - min || 1
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * width
    const y = height - padding - ((value - min) / spread) * (height - padding * 2)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const line = points.join(' ')

  return (
    <svg
      className={`market-history-chart ${large ? 'market-history-chart-large' : ''} ${negative ? 'market-history-chart-negative' : ''}`}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Historical market performance chart"
      preserveAspectRatio="none"
    >
      {large && [0.25, 0.5, 0.75].map((position) => (
        <line
          key={position}
          x1="0"
          x2={width}
          y1={height * position}
          y2={height * position}
          className="market-chart-gridline"
        />
      ))}
      {large && (
        <polygon
          points={`0,${height} ${line} ${width},${height}`}
          className="market-chart-area"
        />
      )}
      <polyline points={line} className="market-chart-line" />
    </svg>
  )
}

function MarketValueCard({ point, showHistory = false }: { point: RatePoint; showHistory?: boolean }) {
  return (
    <article className="market-value-card">
      <div className="market-value-card-heading">
        <span>{point.label}</span>
        <span className={changeClass(point.changePct)}>{formatPercent(point.changePct)}</span>
      </div>
      <strong className="market-value-card-value">{formatInstrumentValue(point)}</strong>
      {showHistory && (
        <HistoryChart
          values={getHistory(point)}
          negative={point.changePct !== null && point.changePct < 0}
        />
      )}
    </article>
  )
}

function IndexPerformance({ indexes }: { indexes: MarketIndex[] }) {
  const [selectedSymbol, setSelectedSymbol] = useState('^GSPC')
  const [range, setRange] = useState<PerformanceRange>('1M')
  const selectedIndex = indexes.find((index) => index.symbol === selectedSymbol) ?? indexes[0]
  const history = getHistory(selectedIndex)
  const period = PERFORMANCE_RANGES.find((item) => item.label === range)!
  const chartValues = history.slice(-period.days)
  const performance = getPerformance(history, range)

  return (
    <>
      <div className="market-index-selector" role="group" aria-label="Select market index">
        {indexes.map((index) => (
          <button
            key={index.symbol}
            className={`market-index-option ${selectedIndex?.symbol === index.symbol ? 'selected' : ''}`}
            onClick={() => setSelectedSymbol(index.symbol)}
            type="button"
            aria-pressed={selectedIndex?.symbol === index.symbol}
          >
            <span>{index.label}</span>
            <strong>{formatInstrumentValue(index)}</strong>
            <small className={changeClass(index.changePct)}>{formatPercent(index.changePct)} today</small>
          </button>
        ))}
      </div>

      {selectedIndex && (
        <div className="market-performance-panel">
          <div className="market-performance-heading">
            <div>
              <span className="market-eyebrow">{selectedIndex.symbol}</span>
              <h4>{selectedIndex.label} — Historical Performance</h4>
            </div>
            <div className="market-performance-current">
              <strong>{formatInstrumentValue(selectedIndex)}</strong>
              <span className={changeClass(performance)}>{formatPercent(performance)}</span>
            </div>
          </div>
          <div className="market-performance-controls" role="group" aria-label="Historical performance range">
            {PERFORMANCE_RANGES.map((item) => (
              <button
                key={item.label}
                className={range === item.label ? 'selected' : ''}
                onClick={() => setRange(item.label)}
                type="button"
                aria-pressed={range === item.label}
              >
                {item.label}
              </button>
            ))}
            <span>Change over {period.description}</span>
          </div>
          <HistoryChart
            values={chartValues}
            large
            negative={selectedIndex.changePct !== null && selectedIndex.changePct < 0}
          />
          <p className="market-data-note">
            Performance uses available daily closing prices. Current index values may update during market hours.
          </p>
        </div>
      )}
      {!selectedIndex && <p className="market-history-empty">Index data is unavailable.</p>}
    </>
  )
}

function TreasuryCurve({ threeMonth, tenYear, curve }: {
  threeMonth: RatePoint
  tenYear: RatePoint
  curve: string
}) {
  const shortYield = threeMonth.value
  const longYield = tenYear.value
  const spreadBps = shortYield !== null && longYield !== null
    ? Math.round((longYield - shortYield) * 100)
    : null
  const values = [shortYield, longYield].filter((value): value is number => value !== null)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const spread = max - min || 1
  const shortY = shortYield === null ? 75 : 105 - ((shortYield - min) / spread) * 70
  const longY = longYield === null ? 75 : 105 - ((longYield - min) / spread) * 70

  return (
    <div className="treasury-curve-layout">
      <div className="treasury-curve-chart">
        {shortYield !== null && longYield !== null ? (
          <svg viewBox="0 0 700 150" role="img" aria-label="Treasury yield curve from 3-month to 10-year maturities">
            <line x1="55" x2="645" y1="118" y2="118" className="market-chart-gridline" />
            <path d={`M 95 ${shortY} L 605 ${longY}`} className="treasury-curve-line" />
            <circle cx="95" cy={shortY} r="6" className="treasury-curve-point" />
            <circle cx="605" cy={longY} r="6" className="treasury-curve-point" />
            <text x="95" y="143" textAnchor="middle">3-Month</text>
            <text x="605" y="143" textAnchor="middle">10-Year</text>
          </svg>
        ) : (
          <div className="market-history-empty">Yield curve data is unavailable.</div>
        )}
      </div>
      <div className="treasury-spread-card">
        <span>10Y–3M spread</span>
        <strong className={spreadBps !== null && spreadBps < 0 ? 'market-change-negative' : 'market-change-positive'}>
          {spreadBps === null ? 'Unavailable' : `${spreadBps > 0 ? '+' : ''}${spreadBps} bps`}
        </strong>
        <small className={`curve-status curve-status-${curve}`}>{curve} curve</small>
      </div>
    </div>
  )
}

export default function MarketsPage({ rates, loading, error, onRefresh }: MarketsPageProps) {
  const indexes = rates?.indexes ?? []
  const commodities = rates
    ? [rates.rates.gold, rates.rates.silver, rates.rates.crudeOil, rates.rates.naturalGas]
    : []
  const volatility = rates?.marketIndicators.volatility

  return (
    <div className="markets-page">
      <header className="markets-page-header">
        <div>
          <span className="market-eyebrow">DETAILED MARKET RESEARCH</span>
          <h2>Markets</h2>
          <p>Historical performance, Treasury yields, commodities, and volatility in one place.</p>
        </div>
        <button className="btn markets-refresh" onClick={onRefresh} disabled={loading} type="button">
          {loading ? 'Refreshing…' : 'Refresh data'}
        </button>
      </header>

      {error && <div className="market-page-error" role="alert">{error}</div>}
      {loading && !rates && <div className="market-page-message">Loading market data…</div>}
      {!loading && !rates && !error && (
        <div className="market-page-message">Market data is not available yet. Try refreshing.</div>
      )}
      {rates && (
        <>
          {rates.warnings?.map((warning) => (
            <p className="market-warning" key={warning} role="status">{warning}</p>
          ))}

          <section className="market-research-section">
            <div className="market-research-section-heading">
              <div>
                <h3>Major Indexes</h3>
                <p>Daily changes and historical performance</p>
              </div>
            </div>
            {indexes.length > 0
              ? <IndexPerformance indexes={indexes} />
              : <div className="market-history-empty">Major index data is unavailable.</div>}
          </section>

          <section className="market-research-section">
            <div className="market-research-section-heading">
              <div>
                <h3>Treasury Yields</h3>
                <p>Short- and long-term yields, spread, and curve shape</p>
              </div>
            </div>
            <div className="market-value-grid market-value-grid-two">
              <MarketValueCard point={rates.rates.threeMonth} />
              <MarketValueCard point={rates.rates.tenYear} />
            </div>
            <TreasuryCurve
              threeMonth={rates.rates.threeMonth}
              tenYear={rates.rates.tenYear}
              curve={rates.regime.curve}
            />
            <p className="market-data-note">
              The curve visualization connects the available 3-month and 10-year Treasury maturities.
            </p>
          </section>

          <section className="market-research-section">
            <div className="market-research-section-heading">
              <div>
                <h3>Commodities</h3>
                <p>Recent prices and daily changes</p>
              </div>
            </div>
            <div className="market-value-grid">
              {commodities.map((point) => (
                <MarketValueCard key={point.symbol} point={point} showHistory />
              ))}
            </div>
          </section>

          <section className="market-research-section">
            <div className="market-research-section-heading">
              <div>
                <h3>Market Volatility</h3>
                <p>VIX level and recent trend</p>
              </div>
            </div>
            {volatility
              ? <MarketValueCard point={volatility} showHistory />
              : <div className="market-history-empty">Volatility data is unavailable.</div>}
          </section>

          <p className="market-data-timestamp">
            Data timestamp: {new Date(rates.timestamp).toLocaleString()}
          </p>
        </>
      )}
    </div>
  )
}
