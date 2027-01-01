import { FormEvent, useCallback, useEffect, useState } from 'react'
import './App.css'
import { api, RatesSnapshot } from './api'
import Watchlist from './components/Watchlist'
import IndustryBrowser from './components/IndustryBrowser'
import MarketTicker from './components/MarketTicker'
import MarketsPage from './components/MarketsPage'
import QuoteLookup from './components/QuoteLookup'

type View = 'home' | 'markets' | 'about' | 'watchlist' | 'industries' | 'quote'

function readRouteFromHash(): { view: View; symbol: string | null } {
  const params = new URLSearchParams(window.location.hash.slice(1))
  const requestedView = params.get('view')
  const view: View = requestedView === 'home' ||
    requestedView === 'markets' ||
    requestedView === 'about' ||
    requestedView === 'watchlist' ||
    requestedView === 'industries' ||
    requestedView === 'quote'
    ? requestedView
    : 'home'

  return { view, symbol: params.get('symbol') }
}

function App() {
  const [initialRoute] = useState(readRouteFromHash)
  const [view, setView] = useState<View>(initialRoute.view)
  const [quoteInput, setQuoteInput] = useState(initialRoute.symbol ?? '')
  const [selectedQuote, setSelectedQuote] = useState<string | null>(initialRoute.symbol)
  const [rates, setRates] = useState<RatesSnapshot | null>(null)
  const [ratesLoading, setRatesLoading] = useState(false)
  const [ratesError, setRatesError] = useState('')
  useEffect(() => {
    const syncRouteFromHash = () => {
      const route = readRouteFromHash()
      setView(route.view)
      setSelectedQuote(route.symbol)
      if (route.symbol) setQuoteInput(route.symbol)
    }

    window.addEventListener('hashchange', syncRouteFromHash)
    return () => window.removeEventListener('hashchange', syncRouteFromHash)
  }, [])

  const navigateTo = (nextView: View, symbol = selectedQuote) => {
    const nextSymbol = symbol?.trim() || null
    const params = new URLSearchParams({ view: nextView })
    if (nextSymbol) params.set('symbol', nextSymbol)

    setView(nextView)
    setSelectedQuote(nextSymbol)
    if (nextSymbol) setQuoteInput(nextSymbol)

    const nextHash = `#${params.toString()}`
    if (window.location.hash !== nextHash) window.location.hash = nextHash
  }

  const loadRates = useCallback(async () => {
    try {
      setRatesLoading(true)
      setRatesError('')
      const snapshot = await api.getRates()
      setRates(snapshot)
    } catch (err) {
      setRatesError(err instanceof Error ? err.message : 'Failed to load rates')
    } finally {
      setRatesLoading(false)
    }
  }, [])

  useEffect(() => {
    loadRates()
  }, [loadRates])

  const onQuoteSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const query = quoteInput.trim()
    if (!query) return

    navigateTo('quote', query)
  }

  return (
    <div className="app">
      <header className="site-header">
        <div className="site-header-inner">
          <div className="site-brand">
            <svg className="site-brand-mark" viewBox="0 0 48 48" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id="brand-gradient" x1="8" y1="40" x2="40" y2="8" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#8b5cf6" />
                  <stop offset="1" stopColor="#18c6ff" />
                </linearGradient>
              </defs>
              <path d="M7 39h8V27H7v12Zm13 0h8V20h-8v19Zm13 0h8V12h-8v27Z" fill="url(#brand-gradient)" />
              <path d="m8 20 12-8 8 3 12-10M31 5h9v9" stroke="#18c6ff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="site-brand-copy">
              <strong>Market Analysis Dashboard</strong>
              <small>Analyze. Compare. Invest with Confidence.</small>
            </span>
          </div>

          <nav className="site-nav" aria-label="Main navigation">
            <button
              className={`site-nav-link ${view === 'home' ? 'active' : ''}`}
              onClick={() => navigateTo('home')}
              type="button"
            >
              <span aria-hidden="true">⌂</span> Home
            </button>
            <button
              className={`site-nav-link ${view === 'markets' ? 'active' : ''}`}
              onClick={() => navigateTo('markets')}
              type="button"
            >
              <span aria-hidden="true">⌁</span> Markets
            </button>
            <button
              className={`site-nav-link ${view === 'watchlist' ? 'active' : ''}`}
              onClick={() => navigateTo('watchlist')}
              type="button"
            >
              <span aria-hidden="true">☆</span> Watchlist
            </button>
            <button
              className={`site-nav-link ${view === 'about' ? 'active' : ''}`}
              onClick={() => navigateTo('about')}
              type="button"
            >
              <span aria-hidden="true">ⓘ</span> About
            </button>
          </nav>

          <form className="quote-search-form" onSubmit={onQuoteSearch}>
            <input
              type="search"
              value={quoteInput}
              onChange={(e) => setQuoteInput(e.target.value)}
              placeholder="Search ticker or company (AAPL, Apple, MFA...)"
              aria-label="Search stock symbol"
            />
            <button className="btn quote-search-submit" type="submit">Search</button>
          </form>
        </div>
      </header>

      <main className="main-content">
        {view === 'home' && (
          <>
            <section className="market-hero">
              <svg className="market-hero-chart" viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="hero-line-gradient" x1="0" y1="1" x2="1" y2="0">
                    <stop stopColor="#1377e8" stopOpacity=".12" />
                    <stop offset="1" stopColor="#11caff" stopOpacity=".95" />
                  </linearGradient>
                  <linearGradient id="hero-bars-gradient" x1="0" y1="0" x2="0" y2="1">
                    <stop stopColor="#198aff" stopOpacity=".27" />
                    <stop offset="1" stopColor="#198aff" stopOpacity=".01" />
                  </linearGradient>
                </defs>
                <path d="M0 250h1000M0 190h1000M0 130h1000M0 70h1000" stroke="#2b5a8b" strokeOpacity=".2" />
                <path d="M20 287V236h22v51m31 0v-62h22v62m31 0v-82h22v82m31 0v-70h22v70m31 0v-105h22v105m31 0v-125h22v125m31 0v-96h22v96m31 0v-128h22v128m31 0v-150h22v150m31 0v-133h22v133m31 0v-171h22v171m31 0v-142h22v142m31 0v-185h22v185m31 0v-166h22v166m31 0v-205h22v205m31 0v-177h22v177m31 0v-218h22v218m31 0v-199h22v199m31 0v-238h22v238m31 0v-214h22v214" fill="url(#hero-bars-gradient)" />
                <path d="m0 249 83-4 49 10 69-2 64-29 44 14 71-52 57 16 70-41 56 24 65-48 59 20 76-61 52 15 71-69 83 21 55-43" stroke="url(#hero-line-gradient)" strokeWidth="3" fill="none" />
                <path d="m0 249 83-4 49 10 69-2 64-29 44 14 71-52 57 16 70-41 56 24 65-48 59 20 76-61 52 15 71-69 83 21 55-43v303H0Z" fill="url(#hero-bars-gradient)" opacity=".42" />
                <circle cx="451" cy="186" r="4" fill="#168bff" />
                <circle cx="646" cy="151" r="4" fill="#169dff" />
                <circle cx="795" cy="84" r="4" fill="#16bdff" />
                <circle cx="945" cy="42" r="4" fill="#16d0ff" />
              </svg>
              <div className="market-hero-copy">
                <h2>
                  Smarter Market Insights<br />
                  for Better <span>Investment Decisions</span>
                </h2>
                <p>
                  Explore industry classifications, track market trends, and evaluate opportunities
                  with comprehensive data and intuitive tools.
                </p>
              </div>
            </section>

            <MarketTicker rates={rates} />
          </>
        )}

        <div style={{ display: view === 'markets' ? 'block' : 'none' }}>
          <MarketsPage rates={rates} loading={ratesLoading} error={ratesError} onRefresh={loadRates} />
        </div>
        <section className="about-page" style={{ display: view === 'about' ? 'block' : 'none' }}>
          <span className="market-eyebrow">ABOUT THE PROJECT</span>
          <h2>Market Analysis Dashboard</h2>
          <p className="about-page-intro">
            A research and educational tool for exploring market conditions, industry groups, and
            public-company fundamentals. It is not investment advice.
          </p>
          <div className="about-page-grid">
            <article>
              <h3>Data Sources</h3>
              <p>
                Market quotes, historical prices, and company fundamentals are retrieved from Yahoo
                Finance. Industry classifications are sourced from TradingView Scanner data.
              </p>
              <p>Market data may be delayed or incomplete; availability can vary by instrument.</p>
            </article>
            <article>
              <h3>Methodology</h3>
              <p>
                Company analysis combines Piotroski F-Score quality signals with a multi-factor
                value score. Industry outlooks combine industry ETF proxy performance with relevant
                Treasury, commodity, and volatility signals.
              </p>
              <p>Scores are informational summaries, not forecasts or recommendations.</p>
            </article>
            <article>
              <h3>Technology</h3>
              <p>
                The application is built with React and TypeScript, Vite for the frontend, and a
                Node.js/Express API for market data and analysis.
              </p>
            </article>
          </div>
        </section>

        <div style={{ display: view === 'watchlist' ? 'block' : 'none' }}>
          <Watchlist />
        </div>
        <div style={{ display: view === 'home' || view === 'industries' ? 'block' : 'none' }}>
          <IndustryBrowser market={rates} />
        </div>
        <div style={{ display: view === 'quote' ? 'block' : 'none' }}>
          <QuoteLookup symbol={selectedQuote} />
        </div>
      </main>
    </div>
  )
}

export default App
