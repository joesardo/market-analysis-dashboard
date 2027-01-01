import express, { Request, Response } from 'express'
import cors from 'cors'
import fs from 'fs'
import path from 'path'
import { IndustryBuilder } from './src/industry-builder'
import { DataFetcher } from './src/data-fetcher'
import { PiotroskiEvaluator } from './src/piotroski-evaluator'
import { ValueEvaluator } from './src/value-evaluator'

const app = express()
const PORT = Number(process.env.PORT) || 3000
const WATCHLIST_PATH = path.join(__dirname, 'watchlist.json')

app.use(cors())
app.use(express.json())

// Helper function to add timeout to async operations
async function withTimeout<T>(promise: Promise<T>, timeoutMs: number = 15000): Promise<T> {
  let timeoutHandle: NodeJS.Timeout | undefined
  const timeoutPromise = new Promise<T>((_, reject) => {
    timeoutHandle = setTimeout(() => {
      reject(new Error(`Request timeout after ${timeoutMs}ms`))
    }, timeoutMs)
  })
  
  try {
    const result = await Promise.race([promise, timeoutPromise])
    if (timeoutHandle) clearTimeout(timeoutHandle)
    return result
  } catch (error) {
    if (timeoutHandle) clearTimeout(timeoutHandle)
    throw error
  }
}

function normalizeYield(symbol: string, rawValue: number | null): number | null {
  if (rawValue === null || Number.isNaN(rawValue)) return null
  // Yahoo often returns ^IRX/^TNX as yield * 10 (e.g., 42.5 => 4.25%)
  if ((symbol === '^IRX' || symbol === '^TNX') && rawValue > 20) {
    return rawValue / 10
  }
  return rawValue
}

function getRatesRegime(threeMonth: number | null, tenYear: number | null, shortChange: number | null, tenYearChange: number | null) {
  const avgChange = [shortChange, tenYearChange].filter((v): v is number => v !== null)
  const trendBasis = avgChange.length ? avgChange.reduce((a, b) => a + b, 0) / avgChange.length : 0

  let trend: 'rising' | 'falling' | 'stable' = 'stable'
  if (trendBasis > 0.35) trend = 'rising'
  else if (trendBasis < -0.35) trend = 'falling'

  let level: 'high' | 'normal' | 'low' = 'normal'
  if (tenYear !== null && tenYear >= 4.0) level = 'high'
  else if (tenYear !== null && tenYear <= 2.5) level = 'low'

  let curve: 'inverted' | 'normal' | 'steep' = 'normal'
  if (threeMonth !== null && tenYear !== null) {
    const spread = tenYear - threeMonth
    if (spread < -0.25) curve = 'inverted'
    else if (spread > 1.5) curve = 'steep'
  }

  return {
    level,
    trend,
    curve,
    summary: `${level.toUpperCase()} rates, ${trend.toUpperCase()} trend, ${curve.toUpperCase()} curve`
  }
}

interface MarketRatePoint {
  symbol: string
  label: string
  value: number | null
  changePct: number | null
  history: number[]
}

type MarketIndex = MarketRatePoint

interface MarketRatesSnapshot {
  timestamp: string
  rates: {
    threeMonth: MarketRatePoint
    tenYear: MarketRatePoint
    gold: MarketRatePoint
    silver: MarketRatePoint
    crudeOil: MarketRatePoint
    naturalGas: MarketRatePoint
  }
  marketIndicators: {
    volatility: MarketRatePoint
  }
  indexes: MarketIndex[]
  warnings: string[]
  regime: ReturnType<typeof getRatesRegime>
}

const MARKET_RATES_CACHE_MS = 5 * 60 * 1000
let marketRatesCache: { data: MarketRatesSnapshot; fetchedAt: number } | null = null
let marketRatesRequest: Promise<MarketRatesSnapshot> | null = null

async function fetchMarketRates(yf: any): Promise<MarketRatesSnapshot> {
  const instruments = [
    { symbol: '^IRX', label: '3-Month Treasury' },
    { symbol: '^TNX', label: '10-Year Treasury' },
    { symbol: 'GC=F', label: 'Gold' },
    { symbol: 'SI=F', label: 'Silver' },
    { symbol: 'CL=F', label: 'Crude Oil (WTI)' },
    { symbol: 'NG=F', label: 'Natural Gas' },
    { symbol: '^VIX', label: 'Volatility Index (VIX)' },
    { symbol: '^GSPC', label: 'S&P 500' },
    { symbol: '^DJI', label: 'Dow Jones' },
    { symbol: '^IXIC', label: 'Nasdaq Composite' }
  ]
  const startDate = new Date(Date.now() - 400 * 24 * 60 * 60 * 1000)
  const data = new Map<string, MarketIndex>()
  const warnings: string[] = []

  for (const { symbol, label } of instruments) {
    try {
      const chart = await withTimeout<{
        meta?: {
          regularMarketPrice?: number
          regularMarketTime?: Date
        }
        quotes?: { date?: Date; close?: number | null }[]
      }>(yf.chart(symbol, { period1: startDate, interval: '1d' }), 10000)

      const quotes = (chart?.quotes ?? []).filter(
        (point): point is { date?: Date; close: number } =>
          typeof point.close === 'number' && Number.isFinite(point.close)
      )
      const rawHistory = quotes.map((point) => point.close)
      const rawValue = typeof chart?.meta?.regularMarketPrice === 'number'
        ? chart.meta.regularMarketPrice
        : rawHistory[rawHistory.length - 1] ?? null
      const marketDate = chart?.meta?.regularMarketTime?.toISOString().slice(0, 10) ?? null
      let marketDayQuoteIndex = -1
      if (marketDate) {
        quotes.forEach((point, index) => {
          if (point.date?.toISOString().slice(0, 10) === marketDate) {
            marketDayQuoteIndex = index
          }
        })
      }
      const previousQuoteIndex = marketDayQuoteIndex >= 0
        ? marketDayQuoteIndex - 1
        : quotes.length - 1
      const previousValue = previousQuoteIndex >= 0
        ? quotes[previousQuoteIndex].close
        : null
      const changePct = rawValue !== null && previousValue !== null && previousValue !== 0
        ? ((rawValue - previousValue) / previousValue) * 100
        : null
      const history = rawHistory.map((value) => normalizeYield(symbol, value) ?? value)

      data.set(symbol, {
        symbol,
        label,
        value: normalizeYield(symbol, rawValue),
        changePct,
        history
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown chart error'
      console.warn(`Failed to fetch ${label} market data: ${message}`)
      warnings.push(`${label} data is unavailable.`)
      data.set(symbol, { symbol, label, value: null, changePct: null, history: [] })
    }
  }

  if ([...data.values()].every((item) => item.value === null)) {
    throw new Error('Yahoo Finance returned no market data. Try refreshing later.')
  }

  const get = (symbol: string) => data.get(symbol)!

  const rates = {
    threeMonth: get('^IRX'),
    tenYear: get('^TNX'),
    gold: get('GC=F'),
    silver: get('SI=F'),
    crudeOil: get('CL=F'),
    naturalGas: get('NG=F')
  }

  return {
    timestamp: new Date().toISOString(),
    rates,
    marketIndicators: { volatility: get('^VIX') },
    indexes: ['^GSPC', '^DJI', '^IXIC'].map((symbol) => data.get(symbol)!),
    warnings,
    regime: getRatesRegime(
      rates.threeMonth.value,
      rates.tenYear.value,
      rates.threeMonth.changePct,
      rates.tenYear.changePct
    )
  }
}

interface IndustryProxyPoint {
  symbol: string
  label: string
  value: number | null
  changePct: number | null
  monthChangePct: number | null
  history: number[]
}

interface IndustryProxySnapshot {
  timestamp: string
  proxies: Record<string, IndustryProxyPoint>
  warnings: string[]
}

const INDUSTRY_PROXY_INSTRUMENTS = [
  { symbol: 'SOXX', label: 'Semis ETF' },
  { symbol: 'IGV', label: 'Software ETF' },
  { symbol: 'IYZ', label: 'Telecom ETF' },
  { symbol: 'KBE', label: 'Bank ETF' },
  { symbol: 'KRE', label: 'Regional Bank ETF' },
  { symbol: 'KIE', label: 'Insurance ETF' },
  { symbol: 'VNQ', label: 'REIT ETF' },
  { symbol: 'XHB', label: 'Homebuilder ETF' },
  { symbol: 'XBI', label: 'Biotech ETF' },
  { symbol: 'IHE', label: 'Pharmaceutical ETF' },
  { symbol: 'IHI', label: 'Medical Device ETF' },
  { symbol: 'IHF', label: 'Healthcare Provider ETF' },
  { symbol: 'XLV', label: 'Healthcare ETF' },
  { symbol: 'XRT', label: 'Retail ETF' },
  { symbol: 'XLP', label: 'Consumer Staples ETF' },
  { symbol: 'XLY', label: 'Consumer Discretionary ETF' },
  { symbol: 'ITA', label: 'Aerospace & Defense ETF' },
  { symbol: 'XLI', label: 'Industrial ETF' },
  { symbol: 'CARZ', label: 'Automotive ETF' },
  { symbol: 'XLE', label: 'Energy ETF' },
  { symbol: 'XOP', label: 'Oil & Gas Exploration ETF' },
  { symbol: 'OIH', label: 'Oil Services ETF' },
  { symbol: 'AMLP', label: 'Pipeline ETF' },
  { symbol: 'IYT', label: 'Transportation ETF' },
  { symbol: 'GDX', label: 'Gold Miners ETF' },
  { symbol: 'SIL', label: 'Silver Miners ETF' },
  { symbol: 'SLX', label: 'Steel ETF' },
  { symbol: 'XLB', label: 'Materials ETF' },
  { symbol: 'XLU', label: 'Utilities ETF' },
  { symbol: 'XLC', label: 'Media & Communications ETF' },
  { symbol: 'IPAY', label: 'Payments ETF' },
  { symbol: 'XLF', label: 'Financials ETF' },
  { symbol: 'XLK', label: 'Technology ETF' },
  { symbol: 'XLRE', label: 'Real Estate ETF' },
  { symbol: 'ICLN', label: 'Clean Energy ETF' },
  { symbol: 'MOO', label: 'Agribusiness ETF' },
  { symbol: 'SPY', label: 'Broad Market ETF' }
] as const

const INDUSTRY_PROXY_CACHE_MS = 5 * 60 * 1000
let industryProxyCache: { data: IndustryProxySnapshot; fetchedAt: number } | null = null
let industryProxyRequest: Promise<IndustryProxySnapshot> | null = null

async function fetchIndustryProxies(yf: any): Promise<IndustryProxySnapshot> {
  const startDate = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000)
  const proxies: Record<string, IndustryProxyPoint> = {}
  const warnings: string[] = []
  let nextInstrument = 0

  const fetchNextProxy = async () => {
    while (nextInstrument < INDUSTRY_PROXY_INSTRUMENTS.length) {
      const { symbol, label } = INDUSTRY_PROXY_INSTRUMENTS[nextInstrument++]
      try {
        const chart = await withTimeout<{
          meta?: {
            regularMarketPrice?: number
            regularMarketTime?: Date
          }
          quotes?: { date?: Date; close?: number | null }[]
        }>(yf.chart(symbol, { period1: startDate, interval: '1d' }), 10000)

        const quotes = (chart?.quotes ?? []).filter(
          (point): point is { date?: Date; close: number } =>
            typeof point.close === 'number' && Number.isFinite(point.close)
        )
        const value = typeof chart?.meta?.regularMarketPrice === 'number'
          ? chart.meta.regularMarketPrice
          : quotes[quotes.length - 1]?.close ?? null
        const marketDate = chart?.meta?.regularMarketTime?.toISOString().slice(0, 10) ?? null
        let marketDayQuoteIndex = -1
        if (marketDate) {
          quotes.forEach((point, index) => {
            if (point.date?.toISOString().slice(0, 10) === marketDate) marketDayQuoteIndex = index
          })
        }
        const previousQuoteIndex = marketDayQuoteIndex >= 0
          ? marketDayQuoteIndex - 1
          : quotes.length - 1
        const previousValue = previousQuoteIndex >= 0 ? quotes[previousQuoteIndex].close : null
        const changePct = value !== null && previousValue !== null && previousValue !== 0
          ? ((value - previousValue) / previousValue) * 100
          : null
        const monthBaseIndex = quotes.length - 22
        const monthBaseValue = monthBaseIndex >= 0 ? quotes[monthBaseIndex].close : null
        const monthChangePct = value !== null && monthBaseValue !== null && monthBaseValue !== 0
          ? ((value - monthBaseValue) / monthBaseValue) * 100
          : null

        proxies[symbol] = {
          symbol,
          label,
          value,
          changePct,
          monthChangePct,
          history: quotes.slice(-30).map((point) => point.close)
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown chart error'
        console.warn(`Failed to fetch ${label} (${symbol}) data: ${message}`)
        warnings.push(`${label} (${symbol}) data is unavailable.`)
        proxies[symbol] = {
          symbol,
          label,
          value: null,
          changePct: null,
          monthChangePct: null,
          history: []
        }
      }
    }
  }

  await Promise.all(Array.from({ length: 5 }, () => fetchNextProxy()))
  if (Object.values(proxies).every((proxy) => proxy.value === null)) {
    throw new Error('No industry ETF proxy data is currently available.')
  }

  return { timestamp: new Date().toISOString(), proxies, warnings }
}

// GET /api/industries
app.get('/api/industries', async (_req: Request, res: Response) => {
  try {
    const industries = await IndustryBuilder.getIndustries()
    // Transform to array format for frontend
    const result: { [key: string]: any[] } = {}
    Object.values(industries).forEach((industry: any) => {
      result[industry.name] = industry.symbols.map((symbol: string) => ({ symbol }))
    })
    res.json(result)
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch industries' })
  }
})

// GET /api/market/industry-proxies
app.get('/api/market/industry-proxies', async (_req: Request, res: Response) => {
  if (industryProxyCache && Date.now() - industryProxyCache.fetchedAt < INDUSTRY_PROXY_CACHE_MS) {
    res.json(industryProxyCache.data)
    return
  }

  try {
    const YahooFinance = require('yahoo-finance2').default
    const yf = new YahooFinance({
      suppressNotices: ['yahooSurvey'],
      validation: { logErrors: false }
    })
    const request = industryProxyRequest ?? fetchIndustryProxies(yf)
    industryProxyRequest = request
    const data = await request
    industryProxyCache = { data, fetchedAt: Date.now() }
    res.json(data)
  } catch (error) {
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Failed to fetch industry proxy data'
    })
  } finally {
    industryProxyRequest = null
  }
})

// GET /api/market/rates
app.get('/api/market/rates', async (_req: Request, res: Response) => {
  if (marketRatesCache && Date.now() - marketRatesCache.fetchedAt < MARKET_RATES_CACHE_MS) {
    res.json(marketRatesCache.data)
    return
  }

  try {
    const YahooFinance = require('yahoo-finance2').default
    const yf = new YahooFinance({
      suppressNotices: ['yahooSurvey'],
      validation: { logErrors: false }
    })
    const request = marketRatesRequest ?? fetchMarketRates(yf)
    marketRatesRequest = request
    const data = await request
    marketRatesCache = { data, fetchedAt: Date.now() }
    res.json(data)
  } catch (error) {
    if (marketRatesCache) {
      res.json({
        ...marketRatesCache.data,
        warnings: [
          ...marketRatesCache.data.warnings,
          'Showing cached market data because the latest refresh failed.'
        ]
      })
      return
    }

    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to fetch rates'
    })
  } finally {
    marketRatesRequest = null
  }
})

// GET /api/evaluate/symbol/:symbolOrQuery
app.get('/api/evaluate/symbol/:symbolOrQuery', async (req: Request, res: Response) => {
  try {
    const rawQuery = String(req.params.symbolOrQuery || '').trim()
    if (!rawQuery) {
      return res.status(400).json({ error: 'Symbol or company query is required.' })
    }

    let symbol = rawQuery.toUpperCase()
    let matchedName: string | null = null

    // If user did not provide a direct ticker, resolve it from company-name search
    if (!DataFetcher.isValidSymbol(symbol)) {
      const YahooFinance = require('yahoo-finance2').default
      const yf = new YahooFinance({
        suppressNotices: ['yahooSurvey'],
        validation: { logErrors: false }
      })

      const searchResult = await yf.search(rawQuery, {
        quotesCount: 25,
        newsCount: 0,
        enableFuzzyQuery: true
      })

      const quotes = Array.isArray(searchResult?.quotes) ? searchResult.quotes : []

      const normalizedQuery = rawQuery.toUpperCase()
      const candidates = quotes
        .filter((q: any) => {
          if (!q?.symbol) return false
          const quoteSymbol = String(q.symbol).toUpperCase()
          // Keep symbols compatible with current validation rules
          return /^[A-Z]{1,5}$/.test(quoteSymbol)
        })
        .map((q: any) => {
          const quoteSymbol = String(q.symbol).toUpperCase()
          const type = String(q.quoteType || q.typeDisp || '').toUpperCase()
          const shortName = String(q.shortname || '')
          const longName = String(q.longname || '')
          const name = `${shortName} ${longName}`.toUpperCase()

          let typeScore = 0
          if (type.includes('EQUITY') || type.includes('STOCK')) typeScore = 100
          else if (type.includes('ETF')) typeScore = 90
          else if (type.includes('MUTUAL') || type.includes('FUND')) typeScore = 80

          let nameScore = 0
          if (quoteSymbol === normalizedQuery) nameScore = 100
          else if (quoteSymbol.startsWith(normalizedQuery)) nameScore = 50
          else if (name.includes(normalizedQuery)) nameScore = 30

          return {
            q,
            score: typeScore + nameScore,
            hasPreferredType: typeScore > 0
          }
        })
        .sort((a: any, b: any) => b.score - a.score)

      // Prefer stock/ETF/fund matches, then fallback to any ticker-like result
      const match = candidates.find((c: any) => c.hasPreferredType)?.q || candidates[0]?.q

      if (!match?.symbol) {
        return res.status(404).json({ error: `No stock ticker match found for "${rawQuery}"` })
      }

      symbol = String(match.symbol).toUpperCase()
      matchedName = String(match.shortname || match.longname || '') || null
    }

    if (!DataFetcher.isValidSymbol(symbol)) {
      return res.status(400).json({ error: 'Could not resolve a valid stock ticker from input.' })
    }

    const data = await withTimeout(DataFetcher.fetchStockData(symbol), 15000)

    const piotroskiScore = PiotroskiEvaluator.calculateFScore(data)
    const piotroskiGrade = PiotroskiEvaluator.getGrade(piotroskiScore)
    const piotroskiReasons = PiotroskiEvaluator.getReasons(data, piotroskiScore)

    const { score: valueScore, warning: valueWarning } = ValueEvaluator.calculateAdjustedValueScore(data, piotroskiScore)
    const valueGrade = ValueEvaluator.getGrade(valueScore)
    const valueReasons = ValueEvaluator.getReasons(data)

    let recommendation = 'HOLD'
    if (piotroskiScore >= 8) recommendation = 'STRONG_BUY'
    else if (piotroskiScore >= 6) recommendation = 'BUY'
    else if (piotroskiScore >= 4) recommendation = 'HOLD'
    else if (piotroskiScore >= 2) recommendation = 'SELL'
    else recommendation = 'STRONG_SELL'

    res.json({
      query: rawQuery,
      symbol,
      matched_name: matchedName,
      company_name: data.company_name,
      price: data.price,
      analyst_recommendation: data.analyst_recommendation,
      ytd_change: data.ytd_change,
      market_cap: data.market_cap,
      market_cap_category: getMarketCapCategory(data.market_cap),
      recommendation,
      valueWarning,
      piotroski: {
        score: piotroskiScore,
        grade: piotroskiGrade,
        reasons: piotroskiReasons
      },
      value: {
        score: valueScore,
        grade: valueGrade,
        reasons: valueReasons
      },
      metrics: {
        pe_ratio: data.pe_ratio,
        pb_ratio: data.pb_ratio,
        dividend_yield: data.dividend_yield,
        debt_to_equity: data.debt_to_equity,
        current_ratio: data.current_ratio,
        roe: data.roe,
        earnings_growth: data.earnings_growth,
        revenue_growth: data.revenue_growth,
        price_position: data.price_position
      }
    })
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to evaluate symbol'
    })
  }
})

// Helper function to classify market cap
function getMarketCapCategory(marketCap: number | null): string {
  if (!marketCap || marketCap === 0) return 'N/A'
  const billionsMC = marketCap / 1_000_000_000
  if (billionsMC >= 200) return 'Mega'
  if (billionsMC >= 10) return 'Large'
  if (billionsMC >= 2) return 'Mid'
  if (billionsMC >= 0.3) return 'Small'
  if (billionsMC >= 0.05) return 'Micro'
  return 'Penny'
}

// Helper function to process stocks in batches with progress callback
async function evaluateStocksSequentially(
  symbols: string[], 
  onProgress?: (current: number, total: number, result?: any) => void,
  onFailure?: (symbol: string, message: string, current: number, total: number) => void
): Promise<any[]> {
  const results: any[] = []
  const failures: { symbol: string; message: string }[] = []
  const batchSize = 1 // Fully sequential (batch size 1) to avoid any parallel API calls to Yahoo Finance

  for (let i = 0; i < symbols.length; i += batchSize) {
    const batch = symbols.slice(i, i + batchSize)
    
    // Process this batch sequentially
    const batchPromises = batch.map(async (symbol: string) => {
      try {
        const data = await withTimeout(DataFetcher.fetchStockData(symbol), 15000)
        const piotroskiScore = PiotroskiEvaluator.calculateFScore(data)
        const { score: valueScore, warning: valueWarning } = ValueEvaluator.calculateAdjustedValueScore(data, piotroskiScore)
        const result = {
          symbol,
          company_name: data.company_name,
          analyst_recommendation: data.analyst_recommendation,
          piotroskiScore,
          valueScore,
          valueWarning,
          market_cap: data.market_cap,
          market_cap_category: getMarketCapCategory(data.market_cap),
          price: data.price
        }
        
        // Report individual result immediately for lazy loading
        if (onProgress) {
          onProgress(i + batch.length, symbols.length, result)
        }
        
        return result
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        console.error(`Failed to evaluate ${symbol}: ${message}`)
        failures.push({ symbol, message })
        onFailure?.(symbol, message, i + batch.length, symbols.length)
        return null
      }
    })

    // Wait for entire batch to complete before moving to next
    const batchResults = await Promise.all(batchPromises)
    results.push(...batchResults.filter((result) => result !== null))
  }

  if (results.length === 0 && failures.length > 0) {
    const firstFailure = failures[0]
    throw new Error(`Could not evaluate any stocks. First failure for ${firstFailure.symbol}: ${firstFailure.message}`)
  }

  return results
}

// POST /api/evaluate/industry
app.post('/api/evaluate/industry', async (req: Request, res: Response) => {
  try {
    const { industry } = req.body
    if (!industry) {
      return res.status(400).json({ error: 'Industry name required' })
    }

    const industries = await IndustryBuilder.getIndustries()
    
    // Find the industry by comparing with the name
    let targetIndustry: any = null
    for (const [_, industryData] of Object.entries(industries)) {
      if ((industryData as any).name === industry) {
        targetIndustry = industryData
        break
      }
    }

    if (!targetIndustry || !targetIndustry.symbols || targetIndustry.symbols.length === 0) {
      return res.status(404).json({ error: 'Industry not found' })
    }

    // Evaluate stocks sequentially to avoid rate limiting
    const results = await evaluateStocksSequentially(targetIndustry.symbols)
    const sorted = results.sort((a: any, b: any) => {
      if (b.piotroskiScore !== a.piotroskiScore) {
        return b.piotroskiScore - a.piotroskiScore
      }
      return b.valueScore - a.valueScore
    })
    res.json(sorted)
  } catch (error) {
    res.status(500).json({ error: 'Failed to evaluate industry' })
  }
})

// POST /api/evaluate/watchlist
app.post('/api/evaluate/watchlist', async (req: Request, res: Response) => {
  try {
    const { tickers } = req.body
    if (!Array.isArray(tickers) || tickers.length === 0) {
      return res.status(400).json({ error: 'Tickers array required' })
    }

    // Use sequential fetching for watchlist too
    const results = await evaluateStocksSequentially(tickers.map(t => t.toUpperCase()))
    const sorted = results.sort((a: any, b: any) => {
      if (b.piotroskiScore !== a.piotroskiScore) {
        return b.piotroskiScore - a.piotroskiScore
      }
      return b.valueScore - a.valueScore
    })
    res.json(sorted)
  } catch (error) {
    res.status(500).json({ error: 'Failed to evaluate watchlist' })
  }
})

// Helper to read watchlist.json
function readWatchlist(): { tickers: string[]; lastUpdated: string } {
  try {
    const data = fs.readFileSync(WATCHLIST_PATH, 'utf-8')
    return JSON.parse(data)
  } catch (err) {
    return { tickers: [], lastUpdated: new Date().toISOString() }
  }
}

// Helper to write watchlist.json
function writeWatchlist(tickers: string[]): void {
  const data = {
    tickers,
    lastUpdated: new Date().toISOString()
  }
  fs.writeFileSync(WATCHLIST_PATH, JSON.stringify(data, null, 2), 'utf-8')
}

// GET /api/watchlist - Get current watchlist
app.get('/api/watchlist', (_req: Request, res: Response) => {
  try {
    const watchlist = readWatchlist()
    res.json(watchlist)
  } catch (error) {
    res.status(500).json({ error: 'Failed to read watchlist' })
  }
})

// POST /api/watchlist/add - Add ticker to watchlist
app.post('/api/watchlist/add', (req: Request, res: Response) => {
  try {
    const { ticker } = req.body
    if (!ticker) {
      return res.status(400).json({ error: 'Ticker required' })
    }

    const watchlist = readWatchlist()
    const symbol = ticker.toUpperCase().trim()

    if (watchlist.tickers.includes(symbol)) {
      return res.status(400).json({ error: `${symbol} is already in watchlist` })
    }

    watchlist.tickers.push(symbol)
    writeWatchlist(watchlist.tickers)

    res.json({ success: true, tickers: watchlist.tickers })
  } catch (error) {
    res.status(500).json({ error: 'Failed to add ticker to watchlist' })
  }
})

// POST /api/watchlist/remove - Remove ticker from watchlist
app.post('/api/watchlist/remove', (req: Request, res: Response) => {
  try {
    const { ticker } = req.body
    if (!ticker) {
      return res.status(400).json({ error: 'Ticker required' })
    }

    const watchlist = readWatchlist()
    const symbol = ticker.toUpperCase().trim()
    const originalLength = watchlist.tickers.length

    watchlist.tickers = watchlist.tickers.filter(t => t !== symbol)

    if (watchlist.tickers.length === originalLength) {
      return res.status(404).json({ error: `${symbol} not found in watchlist` })
    }

    writeWatchlist(watchlist.tickers)
    res.json({ success: true, tickers: watchlist.tickers })
  } catch (error) {
    res.status(500).json({ error: 'Failed to remove ticker from watchlist' })
  }
})

// POST /api/watchlist/clear - Clear all tickers from watchlist
app.post('/api/watchlist/clear', (_req: Request, res: Response) => {
  try {
    writeWatchlist([])
    res.json({ success: true, tickers: [] })
  } catch (error) {
    res.status(500).json({ error: 'Failed to clear watchlist' })
  }
})

// POST /api/watchlist/set - Set entire watchlist
app.post('/api/watchlist/set', (req: Request, res: Response) => {
  try {
    const { tickers } = req.body
    if (!Array.isArray(tickers)) {
      return res.status(400).json({ error: 'Tickers array required' })
    }

    const normalizedTickers = tickers.map(t => t.toUpperCase().trim())
    writeWatchlist(normalizedTickers)

    res.json({ success: true, tickers: normalizedTickers })
  } catch (error) {
    res.status(500).json({ error: 'Failed to set watchlist' })
  }
})

// GET /api/evaluate/industry-stream - Server-Sent Events for streaming results
app.get('/api/evaluate/industry-stream', async (req: Request, res: Response) => {
  try {
    const industry = req.query.industry as string
    if (!industry) {
      res.setHeader('Content-Type', 'text/event-stream')
      res.setHeader('Cache-Control', 'no-cache')
      res.setHeader('Connection', 'keep-alive')
      res.setHeader('Access-Control-Allow-Origin', '*')
      res.write('data: ' + JSON.stringify({ error: 'Industry name required', type: 'error' }) + '\n\n')
      res.end()
      return
    }

    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('Access-Control-Allow-Origin', '*')

    const industries = await IndustryBuilder.getIndustries()
    
    // Find the industry
    let targetIndustry: any = null
    for (const [_, industryData] of Object.entries(industries)) {
      if ((industryData as any).name === industry) {
        targetIndustry = industryData
        break
      }
    }

    if (!targetIndustry || !targetIndustry.symbols || targetIndustry.symbols.length === 0) {
      res.write('data: ' + JSON.stringify({ error: 'Industry not found', type: 'error' }) + '\n\n')
      res.end()
      return
    }

    // Evaluate with progress callback
    const failedSymbols: string[] = []
    const failedDetails: { symbol: string; message: string }[] = []
    const results = await evaluateStocksSequentially(
      targetIndustry.symbols,
      (current, total, result) => {
        if (result) {
          res.write('data: ' + JSON.stringify({ type: 'progress', result, current, total }) + '\n\n')
        }
      },
      (symbol, message, current, total) => {
        failedSymbols.push(symbol)
        failedDetails.push({ symbol, message })
        res.write('data: ' + JSON.stringify({ type: 'skipped', symbol, current, total }) + '\n\n')
      }
    )

    // Send final results for sorting (primary: F-score, secondary: value score)
    const sorted = results.sort((a: any, b: any) => {
      if (b.piotroskiScore !== a.piotroskiScore) {
        return b.piotroskiScore - a.piotroskiScore
      }
      return b.valueScore - a.valueScore
    })
    res.write('data: ' + JSON.stringify({ type: 'complete', results: sorted, failedSymbols, failedDetails }) + '\n\n')
    res.end()
  } catch (error) {
    console.error('Error in industry-stream:', error)
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'text/event-stream')
      res.setHeader('Cache-Control', 'no-cache')
      res.setHeader('Connection', 'keep-alive')
      res.setHeader('Access-Control-Allow-Origin', '*')
    }
    res.write('data: ' + JSON.stringify({
      error: error instanceof Error ? error.message : 'Failed to evaluate industry',
      type: 'error'
    }) + '\n\n')
    res.end()
  }
})

app.listen(PORT, () => {
  console.log(`Stock Evaluation API running on http://localhost:${PORT}`)
})
