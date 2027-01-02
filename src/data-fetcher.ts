import axios from 'axios';
import { AnalystRecommendation, StockData } from './types';
import * as dotenv from 'dotenv';
import YahooFinance from 'yahoo-finance2';

dotenv.config();

export class DataFetcher {
  /**
   * Fetch stock data from Yahoo Finance
   */
  static async fetchStockData(symbol: string): Promise<StockData> {
    const yfinanceFetcher = new YFinanceDataFetcher();
    return yfinanceFetcher.fetchStockData(symbol);
  }

  /**
   * Fetch multiple stocks with rate limiting to avoid throttling
   */
  static async fetchMultipleStocks(symbols: string[]): Promise<StockData[]> {
    const results: StockData[] = [];
    const delayMs = 500; // 500ms delay between requests to avoid rate limiting
    
    for (let i = 0; i < symbols.length; i++) {
      try {
        const data = await this.fetchStockData(symbols[i]);
        results.push(data);
      } catch (error) {
        console.error(`Failed to fetch ${symbols[i]}: ${error instanceof Error ? error.message : String(error)}`);
        // Continue with next symbol instead of failing entire batch
      }
      
      // Add delay between requests (except after last one)
      if (i < symbols.length - 1) {
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }
    
    return results;
  }

  /**
   * Validate ticker symbol format
   */
  static isValidSymbol(symbol: string): boolean {
    // Basic validation: 1-5 uppercase letters
    return /^[A-Z]{1,5}$/.test(symbol.toUpperCase());
  }
}/**
 * Example: Alpha Vantage integration
 * Requires API key from https://www.alphavantage.co/
 */
export class AlphaVantageDataFetcher {
  private apiKey: string;
  private baseUrl = 'https://www.alphavantage.co/query';

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async fetchFundamentals(symbol: string): Promise<any> {
    try {
      const response = await axios.get(this.baseUrl, {
        params: {
          function: 'OVERVIEW',
          symbol: symbol.toUpperCase(),
          apikey: this.apiKey
        },
        timeout: 10000
      });

      if (response.data.Note) {
        throw new Error('API rate limit reached. Please try again later.');
      }

      if (!response.data.Symbol) {
        throw new Error(`Symbol ${symbol} not found`);
      }

      return response.data;
    } catch (error) {
      console.error(`Error fetching Alpha Vantage data: ${error}`);
      throw error;
    }
  }

  async fetchLatestPrice(symbol: string): Promise<number> {
    try {
      const response = await axios.get(this.baseUrl, {
        params: {
          function: 'GLOBAL_QUOTE',
          symbol: symbol.toUpperCase(),
          apikey: this.apiKey
        },
        timeout: 10000
      });

      const quote = response.data['Global Quote'];
      
      // Debug: Log the response to see format
      if (!quote || Object.keys(quote).length === 0) {
        console.log(`No quote data for ${symbol}, API response:`, response.data);
        return 0;
      }

      const price = parseFloat(quote['05. price'] || quote.price || 0);
      if (price > 0) {
        return price;
      }
      
      console.log(`Empty price for ${symbol}, quote data:`, quote);
      return 0;
    } catch (error) {
      console.error(`Error fetching latest price: ${error}`);
      return 0; // Return 0 if price fetch fails
    }
  }

  async parseStockData(symbol: string, fundamentals: any, latestPrice: number): Promise<StockData> {
    // Alpha Vantage field names mapping
    const safeParse = (value: any): number | null => {
      if (value === undefined || value === null || value === 'None' || value === '') return null;
      const parsed = parseFloat(value);
      return isNaN(parsed) ? null : parsed;
    };

    // Use real-time price from GLOBAL_QUOTE endpoint
    // If price is 0, it means API rate limit was hit or price fetch failed
    const currentPrice = latestPrice;

    // ROE comes as decimal (0.34 = 34%), need to multiply by 100
    const roe = safeParse(fundamentals.ReturnOnEquityTTM);
    const roePercent = roe ? roe * 100 : 0;

    // Dividend yield comes as decimal (0.0093 = 0.93%), need to multiply by 100
    const dividendYield = safeParse(fundamentals.DividendYield);
    const dividendYieldPercent = dividendYield ? dividendYield * 100 : 0;

    // Profit margin comes as decimal (0.393 = 39.3%)
    const profitMargin = safeParse(fundamentals.ProfitMargin);
    const profitMarginPercent = profitMargin ? profitMargin * 100 : null;

    // Earnings growth comes as decimal (0.234 = 23.4%)
    const earningsGrowth = safeParse(fundamentals.QuarterlyEarningsGrowthYOY);
    const earningsGrowthPercent = earningsGrowth ? earningsGrowth * 100 : null;

    // Revenue growth comes as decimal (0.183 = 18.3%)
    const revenueGrowth = safeParse(fundamentals.QuarterlyRevenueGrowthYOY);
    const revenueGrowthPercent = revenueGrowth ? revenueGrowth * 100 : null;

    // Calculate price position: where price sits in 52-week range (0-100%)
    // 0% = at 52-week low (undervalued)
    // 100% = at 52-week high (overvalued)
    const low = safeParse(fundamentals['52WeekLow']);
    const high = safeParse(fundamentals['52WeekHigh']);
    let pricePosition: number | null = null;
    if (low && high && low !== high) {
      pricePosition = ((currentPrice - low) / (high - low)) * 100;
    }

    return {
      symbol: symbol.toUpperCase(),
      company_name: fundamentals.Name || 'Unknown',
      analyst_recommendation: null,
      price: currentPrice,
      pe_ratio: safeParse(fundamentals.PERatio) || safeParse(fundamentals.TrailingPE),
      pb_ratio: safeParse(fundamentals.PriceToBookRatio),
      dividend_yield: dividendYieldPercent,
      debt_to_equity: safeParse(fundamentals.DebtToEquity),
      current_ratio: safeParse(fundamentals.CurrentRatio),
      roe: roePercent,
      earnings_per_share: safeParse(fundamentals.EPS) || safeParse(fundamentals.DilutedEPSTTM),
      book_value_per_share: safeParse(fundamentals.BookValue),
      market_cap: safeParse(fundamentals.MarketCapitalization),
      fifty_two_week_high: safeParse(fundamentals['52WeekHigh']),
      fifty_two_week_low: safeParse(fundamentals['52WeekLow']),
      profit_margin: profitMarginPercent,
      earnings_growth: earningsGrowthPercent,
      revenue_growth: revenueGrowthPercent,
      price_position: pricePosition,
      ytd_change: null  // Alpha Vantage doesn't provide YTD data, use null
    };
  }
}

type QuarterlyMetric = 'totalRevenue' | 'netIncome' | 'dilutedEPS' | 'basicEPS' | 'dividendPerShare'
type QuarterlyFundamentals = Partial<Record<QuarterlyMetric, number>>

function sumLastFourQuarters<T extends QuarterlyFundamentals>(
  quarters: T[],
  metric: QuarterlyMetric,
  endIndex = quarters.length
): number | null {
  const firstIndex = endIndex - 4
  if (firstIndex < 0) return null

  const values = quarters.slice(firstIndex, endIndex).map((quarter) => quarter[metric])
  if (values.length !== 4 || !values.every((value): value is number => (
    typeof value === 'number' && Number.isFinite(value)
  ))) {
    return null
  }

  return values.reduce((total, value) => total + value, 0)
}

function calculateGrowth(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null || previous === 0) return null
  return ((current - previous) / Math.abs(previous)) * 100
}

function finiteNumber(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function getAnalystRatingKey(value: string | undefined): string | null {
  if (!value) return null

  const ratings: Record<string, string> = {
    strongbuy: 'Strong Buy',
    buy: 'Buy',
    hold: 'Hold',
    underperform: 'Underperform',
    sell: 'Sell',
    strongsell: 'Strong Sell'
  }
  return ratings[value.replace(/[\s_-]/g, '').toLowerCase()] ?? null
}

/**
 * YFinance data fetcher using yahoo-finance2
 * Uses Yahoo chart and fundamentals time-series endpoints, which do not require a crumb.
 */
export class YFinanceDataFetcher {
  private static lastRequestTime = 0;
  private static readonly MIN_DELAY_MS = 1000;
  // Keep Yahoo's in-memory cookie and crumb cache across ticker requests.
  private static readonly yahooFinance = new YahooFinance({
    suppressNotices: ['yahooSurvey'],
    validation: { logErrors: false }
  });
  
  private static async throttle() {
    const now = Date.now();
    const timeSinceLastRequest = now - YFinanceDataFetcher.lastRequestTime;
    if (timeSinceLastRequest < YFinanceDataFetcher.MIN_DELAY_MS) {
      await new Promise(resolve => 
        setTimeout(resolve, YFinanceDataFetcher.MIN_DELAY_MS - timeSinceLastRequest)
      );
    }
    YFinanceDataFetcher.lastRequestTime = Date.now();
  }
  
  async fetchStockData(symbol: string): Promise<StockData> {
    await YFinanceDataFetcher.throttle();
    const yearStart = new Date(new Date().getFullYear(), 0, 1)
    const chart = await YFinanceDataFetcher.yahooFinance.chart(symbol, {
      period1: yearStart,
      interval: '1d'
    })

    await YFinanceDataFetcher.throttle()
    const fundamentals = await YFinanceDataFetcher.yahooFinance.fundamentalsTimeSeries(symbol, {
      period1: new Date(Date.now() - 5 * 365 * 24 * 60 * 60 * 1000),
      type: 'quarterly',
      module: 'all'
    })

    type FundamentalsRecord = (typeof fundamentals)[number]
    type AllFundamentalsRecord = Extract<FundamentalsRecord, { TYPE: 'ALL' }>
    const quarters = fundamentals
      .filter((record): record is AllFundamentalsRecord => record.TYPE === 'ALL')
      .sort((a, b) => a.date.getTime() - b.date.getTime())
    if (quarters.length === 0) {
      throw new Error('Yahoo Finance returned no financial time-series data')
    }

    const price = finiteNumber(chart.meta.regularMarketPrice)
    if (price === null || price <= 0) {
      throw new Error('Yahoo Finance returned no valid chart price')
    }

    const latest = quarters[quarters.length - 1]
    const previousYear = quarters.length >= 5 ? quarters[quarters.length - 5] : null
    const latestEquity = finiteNumber(
      latest.stockholdersEquity ?? latest.totalEquityGrossMinorityInterest ?? latest.commonStockEquity
    )
    const previousEquity = previousYear
      ? finiteNumber(previousYear.stockholdersEquity ?? previousYear.totalEquityGrossMinorityInterest ?? previousYear.commonStockEquity)
      : null
    const averageEquity = latestEquity !== null && previousEquity !== null
      ? (latestEquity + previousEquity) / 2
      : latestEquity
    const shares = finiteNumber(
      latest.ordinarySharesNumber ?? latest.shareIssued ?? latest.dilutedAverageShares
    )
    const ttmRevenue = sumLastFourQuarters(quarters, 'totalRevenue')
    const priorTtmRevenue = sumLastFourQuarters(quarters, 'totalRevenue', quarters.length - 4)
    const ttmNetIncome = sumLastFourQuarters(quarters, 'netIncome')
    const priorTtmNetIncome = sumLastFourQuarters(quarters, 'netIncome', quarters.length - 4)
    const eps = sumLastFourQuarters(quarters, 'dilutedEPS')
      ?? sumLastFourQuarters(quarters, 'basicEPS')
    const annualDividends = sumLastFourQuarters(quarters, 'dividendPerShare')
    const bookValue = latestEquity !== null && shares !== null && shares > 0
      ? latestEquity / shares
      : null
    const fiftyTwoWeekHigh = finiteNumber(chart.meta.fiftyTwoWeekHigh)
    const fiftyTwoWeekLow = finiteNumber(chart.meta.fiftyTwoWeekLow)
    const pricePosition = fiftyTwoWeekLow !== null &&
      fiftyTwoWeekHigh !== null &&
      fiftyTwoWeekHigh !== fiftyTwoWeekLow
      ? ((price - fiftyTwoWeekLow) / (fiftyTwoWeekHigh - fiftyTwoWeekLow)) * 100
      : null
    const ytdBaseline = finiteNumber(chart.meta.chartPreviousClose)
    const ytdChange = ytdBaseline !== null && ytdBaseline > 0
      ? ((price - ytdBaseline) / ytdBaseline) * 100
      : null
    const currentAssets = finiteNumber(latest.currentAssets)
    const currentLiabilities = finiteNumber(latest.currentLiabilities)
    const totalDebt = finiteNumber(latest.totalDebt)
    let analystRecommendation: AnalystRecommendation | null = null
    try {
      await YFinanceDataFetcher.throttle()
      const summary = await YFinanceDataFetcher.yahooFinance.quoteSummary(symbol, {
        modules: ['financialData', 'recommendationTrend']
      })
      const financialData = summary.financialData
      const trend = summary.recommendationTrend?.trend.find((item) => item.period === '0m')
        ?? summary.recommendationTrend?.trend[0]
      const voteCount = trend
        ? trend.strongBuy + trend.buy + trend.hold + trend.sell + trend.strongSell
        : null
      const analystCount = finiteNumber(financialData?.numberOfAnalystOpinions) ?? voteCount
      const rating = getAnalystRatingKey(financialData?.recommendationKey)

      if (rating || analystCount !== null || trend) {
        analystRecommendation = {
          rating,
          analystCount,
          recommendationMean: finiteNumber(financialData?.recommendationMean),
          targetMeanPrice: finiteNumber(financialData?.targetMeanPrice),
          strongBuy: trend?.strongBuy ?? null,
          buy: trend?.buy ?? null,
          hold: trend?.hold ?? null,
          sell: trend?.sell ?? null,
          strongSell: trend?.strongSell ?? null
        }
      }
    } catch (error) {
      console.warn(`Failed to fetch analyst recommendations for ${symbol}: ${error instanceof Error ? error.message : String(error)}`)
    }

    return {
      symbol: symbol.toUpperCase(),
      company_name: chart.meta.longName || chart.meta.shortName || symbol.toUpperCase(),
      analyst_recommendation: analystRecommendation,
      price,
      pe_ratio: eps !== null && eps !== 0 ? price / eps : null,
      pb_ratio: bookValue !== null && bookValue > 0 ? price / bookValue : null,
      dividend_yield: annualDividends !== null && annualDividends > 0
        ? Math.min((annualDividends / price) * 100, 20)
        : 0,
      debt_to_equity: totalDebt !== null && latestEquity !== null && latestEquity !== 0
        ? (totalDebt / latestEquity) * 100
        : null,
      current_ratio: currentAssets !== null && currentLiabilities !== null && currentLiabilities !== 0
        ? currentAssets / currentLiabilities
        : null,
      roe: ttmNetIncome !== null && averageEquity !== null && averageEquity !== 0
        ? (ttmNetIncome / averageEquity) * 100
        : 0,
      earnings_per_share: eps,
      book_value_per_share: bookValue,
      market_cap: shares !== null ? price * shares : null,
      fifty_two_week_high: fiftyTwoWeekHigh,
      fifty_two_week_low: fiftyTwoWeekLow,
      profit_margin: ttmNetIncome !== null && ttmRevenue !== null && ttmRevenue !== 0
        ? (ttmNetIncome / ttmRevenue) * 100
        : null,
      earnings_growth: calculateGrowth(ttmNetIncome, priorTtmNetIncome),
      revenue_growth: calculateGrowth(ttmRevenue, priorTtmRevenue),
      price_position: pricePosition,
      ytd_change: ytdChange
    }
  }
}
