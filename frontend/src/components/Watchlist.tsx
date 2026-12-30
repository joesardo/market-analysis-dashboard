import { FormEvent, useEffect, useState } from 'react'
import { api, Stock } from '../api'
import AnalystRating from './AnalystRating'
import MarketCapIndicator from './MarketCapIndicator'
import { ScoreIndicator } from './ScoreBar'
import './Watchlist.css'

export default function Watchlist() {
  const [ticker, setTicker] = useState('')
  const [watchlist, setWatchlist] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [results, setResults] = useState<Stock[]>([])
  const [showResults, setShowResults] = useState(false)

  useEffect(() => {
    const loadWatchlist = async () => {
      try {
        const data = await api.getWatchlist()
        setWatchlist(data.tickers)
      } catch (err) {
        setError(`Failed to load saved watchlist: ${err instanceof Error ? err.message : 'Unknown error'}`)
      }
    }
    loadWatchlist()
  }, [])

  const addTicker = async () => {
    const symbol = ticker.toUpperCase().trim()
    if (!symbol) {
      setError('Please enter a ticker symbol')
      return
    }

    try {
      setAdding(true)
      setError('')
      const updatedTickers = await api.addToWatchlist(symbol)
      setWatchlist(updatedTickers)
      setTicker('')
      setSuccess(`Added ${symbol} to watchlist`)
      setTimeout(() => setSuccess(''), 3000)
    } catch (err) {
      setError(`Failed to add ${symbol}: ${err instanceof Error ? err.message : 'Unknown error'}`)
    } finally {
      setAdding(false)
    }
  }

  const removeTicker = async (symbol: string) => {
    try {
      setError('')
      const updatedTickers = await api.removeFromWatchlist(symbol)
      setWatchlist(updatedTickers)
      setSuccess(`Removed ${symbol} from watchlist`)
      setTimeout(() => setSuccess(''), 3000)
    } catch (err) {
      setError(`Failed to remove ${symbol}: ${err instanceof Error ? err.message : 'Unknown error'}`)
    }
  }

  const evaluateWatchlist = async () => {
    if (watchlist.length === 0) {
      setError('Watchlist is empty')
      return
    }

    try {
      setLoading(true)
      setError('')
      setShowResults(false)

      const stocks = await api.evaluateWatchlist(watchlist)
      setResults(stocks)
      setShowResults(true)
    } catch (err) {
      setError(`Failed to evaluate watchlist: ${err instanceof Error ? err.message : 'Unknown error'}`)
    } finally {
      setLoading(false)
    }
  }

  const clearWatchlist = async () => {
    if (!window.confirm('Clear all tickers from watchlist?')) return

    try {
      setError('')
      const updatedTickers = await api.clearWatchlist()
      setWatchlist(updatedTickers)
      setSuccess('Watchlist cleared')
      setTimeout(() => setSuccess(''), 3000)
    } catch (err) {
      setError(`Failed to clear watchlist: ${err instanceof Error ? err.message : 'Unknown error'}`)
    }
  }

  return (
    <div className="watchlist-page">
      <header className="watchlist-page-header">
        <div>
          <span className="watchlist-eyebrow">PERSONAL MARKET TRACKER</span>
          <h2>Watchlist</h2>
          <p>Keep an eye on companies and review their latest quality and value scores.</p>
        </div>
        <div className="watchlist-summary">
          <span className="watchlist-summary-icon" aria-hidden="true">☆</span>
          <div>
            <strong>{watchlist.length}</strong>
            <span>{watchlist.length === 1 ? 'company tracked' : 'companies tracked'}</span>
          </div>
        </div>
      </header>

      {error && <div className="watchlist-message watchlist-message-error" role="alert">{error}</div>}
      {success && <div className="watchlist-message watchlist-message-success" role="status">{success}</div>}

      <div className="watchlist-workspace">
        <section className="watchlist-panel watchlist-add-panel">
          <div className="watchlist-panel-heading">
            <span className="watchlist-panel-icon" aria-hidden="true">＋</span>
            <div>
              <h3>Add a company</h3>
              <p>Enter a ticker symbol to save it to this browser.</p>
            </div>
          </div>
          <form
            className="watchlist-add-form"
            onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault()
              void addTicker()
            }}
          >
            <label htmlFor="watchlist-ticker">Ticker symbol</label>
            <div className="watchlist-input-row">
              <input
                id="watchlist-ticker"
                type="text"
                placeholder="e.g. AAPL"
                value={ticker}
                onChange={(event) => setTicker(event.target.value)}
                autoComplete="off"
                maxLength={12}
              />
              <button className="watchlist-primary-button" type="submit" disabled={adding}>
                {adding ? 'Adding…' : 'Add ticker'}
              </button>
            </div>
          </form>
          <p className="watchlist-local-note">
            <span aria-hidden="true">▣</span>
            Saved locally in this browser; it is not synced across devices.
          </p>
        </section>

        <section className="watchlist-panel watchlist-symbols-panel">
          <div className="watchlist-panel-title-row">
            <div>
              <h3>Your companies</h3>
              <p>Manage symbols and run a fresh evaluation.</p>
            </div>
            <span className="watchlist-count-badge">{watchlist.length}</span>
          </div>

          {watchlist.length === 0 ? (
            <div className="watchlist-empty-state">
              <span className="watchlist-empty-icon" aria-hidden="true">☆</span>
              <strong>Your watchlist is empty</strong>
              <p>Add a ticker above to start tracking a company.</p>
            </div>
          ) : (
            <>
              <ul className="watchlist-symbol-list">
                {watchlist.map((symbol) => (
                  <li className="watchlist-symbol-row" key={symbol}>
                    <span className="watchlist-symbol-mark" aria-hidden="true">
                      {symbol.slice(0, 2)}
                    </span>
                    <div className="watchlist-symbol-copy">
                      <strong>{symbol}</strong>
                      <span>Saved ticker</span>
                    </div>
                    <button
                      className="watchlist-remove-button"
                      onClick={() => removeTicker(symbol)}
                      type="button"
                      aria-label={`Remove ${symbol} from watchlist`}
                      title={`Remove ${symbol}`}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
              <div className="watchlist-actions">
                <button
                  className="watchlist-primary-button"
                  onClick={evaluateWatchlist}
                  disabled={loading}
                  type="button"
                >
                  {loading ? 'Evaluating…' : 'Evaluate companies'}
                </button>
                <button className="watchlist-secondary-button" onClick={clearWatchlist} type="button">
                  Clear watchlist
                </button>
              </div>
            </>
          )}
        </section>
      </div>

      {showResults && (
        <section className="watchlist-results-section">
          <div className="watchlist-panel-title-row">
            <div>
              <span className="watchlist-eyebrow">FUNDAMENTAL SNAPSHOT</span>
              <h3>Latest evaluations</h3>
              <p>Quality, valuation, market capitalization, and analyst consensus.</p>
            </div>
            <span className="watchlist-count-badge">{results.length}</span>
          </div>
          {results.length === 0 ? (
            <div className="watchlist-empty-state">
              <strong>No evaluations were returned</strong>
              <p>Try again later or check that the market data service is available.</p>
            </div>
          ) : (
            <div className="watchlist-results-grid">
              {results.map((stock) => (
                <article className="watchlist-result-card" key={stock.symbol}>
                  <div className="watchlist-result-heading">
                    <div>
                      <strong>{stock.symbol}</strong>
                      <span>{stock.company_name || 'Company evaluation'}</span>
                    </div>
                    <MarketCapIndicator marketCap={stock.market_cap} category={stock.market_cap_category} />
                  </div>
                  <div className="watchlist-result-scores">
                    <div>
                      <span>Quality score</span>
                      <ScoreIndicator score={stock.piotroskiScore} max={9} />
                    </div>
                    <div>
                      <span>Value score</span>
                      <ScoreIndicator score={stock.valueScore} max={100} />
                    </div>
                  </div>
                  {stock.valueWarning && (
                    <p className="watchlist-value-warning" title={stock.valueWarning}>
                      <span aria-hidden="true">!</span>
                      {stock.valueWarning}
                    </p>
                  )}
                  <div className="watchlist-analyst">
                    <span>Analyst consensus</span>
                    <AnalystRating recommendation={stock.analyst_recommendation} />
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
