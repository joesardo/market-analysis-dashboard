const API_URL = import.meta.env.VITE_API_URL || '/api'
const WATCHLIST_STORAGE_KEY = 'stock-evaluation-js:watchlist'
const STREAM_INITIAL_TIMEOUT_MS = 60_000

interface StoredWatchlist {
  tickers: string[]
  lastUpdated: string
}

function isStoredWatchlist(value: unknown): value is StoredWatchlist {
  return (
    typeof value === 'object' &&
    value !== null &&
    'tickers' in value &&
    Array.isArray(value.tickers) &&
    value.tickers.every((ticker): ticker is string => typeof ticker === 'string') &&
    'lastUpdated' in value &&
    typeof value.lastUpdated === 'string'
  )
}

function readStoredWatchlist(): StoredWatchlist {
  const stored = window.localStorage.getItem(WATCHLIST_STORAGE_KEY)
  if (!stored) {
    return { tickers: [], lastUpdated: new Date().toISOString() }
  }

  const watchlist: unknown = JSON.parse(stored)
  if (!isStoredWatchlist(watchlist)) {
    throw new Error('Saved watchlist data is invalid')
  }

  return watchlist
}

function saveStoredWatchlist(tickers: string[]): string[] {
  window.localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify({
    tickers,
    lastUpdated: new Date().toISOString()
  }))
  return tickers
}

export interface Stock {
  symbol: string
  company_name?: string
  analyst_recommendation?: AnalystRecommendation | null
  piotroskiScore: number
  valueScore: number
  valueWarning?: string | null
  market_cap?: number | null
  market_cap_category?: string
  price?: number
  quality?: number
  value?: number
}

export interface StockEvaluationFailure {
  symbol: string
  message: string
}

export interface AnalystRecommendation {
  rating: string | null
  analystCount: number | null
  recommendationMean: number | null
  targetMeanPrice: number | null
  strongBuy: number | null
  buy: number | null
  hold: number | null
  sell: number | null
  strongSell: number | null
}

export interface SectorData {
  name: string
  stocks: Stock[]
}

export interface IndustryData {
  name: string
  stocks: Stock[]
}

export interface DetailedQuote {
  query: string
  symbol: string
  matched_name: string | null
  company_name: string
  price: number
  ytd_change: number | null
  market_cap: number | null
  market_cap_category: string
  recommendation: string
  analyst_recommendation: AnalystRecommendation | null
  valueWarning: string | null
  piotroski: {
    score: number
    grade: string
    reasons: string[]
  }
  value: {
    score: number
    grade: string
    reasons: string[]
  }
  metrics: {
    pe_ratio: number | null
    pb_ratio: number | null
    dividend_yield: number
    debt_to_equity: number | null
    current_ratio: number | null
    roe: number
    earnings_growth: number | null
    revenue_growth: number | null
    price_position: number | null
  }
}

export interface RatePoint {
  symbol: string
  label: string
  value: number | null
  changePct: number | null
}

export interface MarketIndex extends RatePoint {
  history: number[]
}

export interface RatesRegime {
  level: 'high' | 'normal' | 'low'
  trend: 'rising' | 'falling' | 'stable'
  curve: 'inverted' | 'normal' | 'steep'
  summary: string
}

export interface RatesSnapshot {
  timestamp: string
  rates: {
    threeMonth: RatePoint
    tenYear: RatePoint
    gold: RatePoint
    crudeOil: RatePoint
  }
  marketIndicators: {
    volatility: RatePoint
  }
  indexes?: MarketIndex[]
  warnings?: string[]
  regime: RatesRegime
}

export const api = {
  async getRates(): Promise<RatesSnapshot> {
    const response = await fetch(`${API_URL}/market/rates`)
    const data = await response.json()

    if (!response.ok) {
      throw new Error(data?.error || 'Failed to fetch market rates')
    }

    return data
  },

  async getQuote(query: string): Promise<DetailedQuote> {
    const response = await fetch(`${API_URL}/evaluate/symbol/${encodeURIComponent(query.trim())}`)
    const data = await response.json()

    if (!response.ok) {
      throw new Error(data?.error || 'Failed to fetch quote')
    }

    return data
  },

  async getSectors(): Promise<Record<string, Stock[]>> {
    try {
      const response = await fetch(`${API_URL}/sectors`)
      if (!response.ok) throw new Error('Failed to fetch sectors')
      return response.json()
    } catch (error) {
      console.error('Error fetching sectors:', error)
      return {}
    }
  },

  async getIndustries(): Promise<Record<string, Stock[]>> {
    try {
      const response = await fetch(`${API_URL}/industries`)
      if (!response.ok) throw new Error('Failed to fetch industries')
      return response.json()
    } catch (error) {
      console.error('Error fetching industries:', error)
      return {}
    }
  },

  async evaluateSector(sectorName: string): Promise<Stock[]> {
    try {
      const response = await fetch(`${API_URL}/evaluate/sector`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sector: sectorName })
      })
      if (!response.ok) throw new Error('Failed to evaluate sector')
      return response.json()
    } catch (error) {
      console.error('Error evaluating sector:', error)
      return []
    }
  },

  async evaluateSectorStream(
    sectorName: string,
    onResult: (result: Stock) => void,
    onComplete: (allResults: Stock[], failedSymbols: string[], failedDetails: StockEvaluationFailure[]) => void,
    onError: (error: string) => void
  ): Promise<void> {
    try {
      console.log(`[Stream] Connecting to /evaluate/sector-stream for ${sectorName}`)
      const url = `${API_URL}/evaluate/sector-stream?sector=${encodeURIComponent(sectorName)}`
      console.log(`[Stream] URL: ${url}`)
      
      const eventSource = new EventSource(url)
      const allResults: Stock[] = []
      let hasReceivedData = false

      const timeout = setTimeout(() => {
        if (!hasReceivedData) {
          console.error('[Stream] Timeout - no data received')
          eventSource.close()
          onError('Connection timeout - no data received')
        }
      }, STREAM_INITIAL_TIMEOUT_MS)

      eventSource.onmessage = (event) => {
        hasReceivedData = true
        clearTimeout(timeout)
        console.log(`[Stream] Message:`, event.data.substring(0, 100))
        
        try {
          const data = JSON.parse(event.data)
          console.log(`[Stream] Parsed:`, data.type, data.symbol || '')
          
          if (data.type === 'progress' && data.result) {
            onResult(data.result)
            allResults.push(data.result)
          } else if (data.type === 'complete') {
            console.log(`[Stream] Complete`)
            onComplete(data.results || allResults, data.failedSymbols || [], data.failedDetails || [])
            eventSource.close()
          } else if (data.type === 'error') {
            console.error(`[Stream] Error from server:`, data.error)
            onError(data.error || 'Unknown error')
            eventSource.close()
          }
        } catch (err) {
          console.error('[Stream] Parse error:', err, event.data)
        }
      }

      eventSource.onerror = (error) => {
        clearTimeout(timeout)
        console.error('[Stream] EventSource error:', error)
        console.error('[Stream] ReadyState:', eventSource.readyState)
        eventSource.close()
        onError('Connection error')
      }
      
      eventSource.onopen = () => {
        console.log('[Stream] Connection opened')
      }
    } catch (error) {
      console.error('[Stream] Exception:', error)
      onError(error instanceof Error ? error.message : 'Unknown error')
    }
  },

  async evaluateIndustry(industryName: string): Promise<Stock[]> {
    try {
      const response = await fetch(`${API_URL}/evaluate/industry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ industry: industryName })
      })
      if (!response.ok) throw new Error('Failed to evaluate industry')
      return response.json()
    } catch (error) {
      console.error('Error evaluating industry:', error)
      return []
    }
  },

  async evaluateIndustryStream(
    industryName: string,
    onResult: (result: Stock) => void,
    onComplete: (allResults: Stock[], failedSymbols: string[], failedDetails: StockEvaluationFailure[]) => void,
    onError: (error: string) => void
  ): Promise<void> {
    try {
      console.log(`[Stream] Connecting to /evaluate/industry-stream for ${industryName}`)
      const url = `${API_URL}/evaluate/industry-stream?industry=${encodeURIComponent(industryName)}`
      console.log(`[Stream] URL: ${url}`)
      
      const eventSource = new EventSource(url)
      const allResults: Stock[] = []
      let hasReceivedData = false

      const timeout = setTimeout(() => {
        if (!hasReceivedData) {
          console.error('[Stream] Timeout - no data received')
          eventSource.close()
          onError('Connection timeout - no data received')
        }
      }, STREAM_INITIAL_TIMEOUT_MS)

      eventSource.onmessage = (event) => {
        hasReceivedData = true
        clearTimeout(timeout)
        console.log(`[Stream] Message:`, event.data.substring(0, 100))
        
        try {
          const data = JSON.parse(event.data)
          console.log(`[Stream] Parsed:`, data.type, data.symbol || '')
          
          if (data.type === 'progress' && data.result) {
            onResult(data.result)
            allResults.push(data.result)
          } else if (data.type === 'complete') {
            console.log(`[Stream] Complete`)
            onComplete(data.results || allResults, data.failedSymbols || [], data.failedDetails || [])
            eventSource.close()
          } else if (data.type === 'error') {
            console.error(`[Stream] Error from server:`, data.error)
            onError(data.error || 'Unknown error')
            eventSource.close()
          }
        } catch (err) {
          console.error('[Stream] Parse error:', err, event.data)
        }
      }

      eventSource.onerror = (error) => {
        clearTimeout(timeout)
        console.error('[Stream] EventSource error:', error)
        console.error('[Stream] ReadyState:', eventSource.readyState)
        eventSource.close()
        onError('Connection error')
      }
      
      eventSource.onopen = () => {
        console.log('[Stream] Connection opened')
      }
    } catch (error) {
      console.error('[Stream] Exception:', error)
      onError(error instanceof Error ? error.message : 'Unknown error')
    }
  },

  async evaluateWatchlist(tickers: string[]): Promise<Stock[]> {
    try {
      const response = await fetch(`${API_URL}/evaluate/watchlist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tickers })
      })
      if (!response.ok) throw new Error('Failed to evaluate watchlist')
      return response.json()
    } catch (error) {
      console.error('Error evaluating watchlist:', error)
      return []
    }
  },

  async getWatchlist(): Promise<{ tickers: string[]; lastUpdated: string }> {
    return readStoredWatchlist()
  },

  async addToWatchlist(ticker: string): Promise<string[]> {
    const symbol = ticker.toUpperCase().trim()
    if (!symbol) throw new Error('Ticker required')
    const watchlist = readStoredWatchlist()
    if (watchlist.tickers.includes(symbol)) {
      throw new Error(`${symbol} is already in watchlist`)
    }
    return saveStoredWatchlist([...watchlist.tickers, symbol])
  },

  async removeFromWatchlist(ticker: string): Promise<string[]> {
    const symbol = ticker.toUpperCase().trim()
    if (!symbol) throw new Error('Ticker required')
    const tickers = readStoredWatchlist().tickers
    if (!tickers.includes(symbol)) {
      throw new Error(`${symbol} not found in watchlist`)
    }
    return saveStoredWatchlist(tickers.filter((savedTicker) => savedTicker !== symbol))
  },

  async clearWatchlist(): Promise<string[]> {
    return saveStoredWatchlist([])
  },

  async setWatchlist(tickers: string[]): Promise<string[]> {
    return saveStoredWatchlist(tickers.map((ticker) => ticker.toUpperCase().trim()))
  }
}
