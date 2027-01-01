import { useState, useEffect, useRef } from 'react'
import { api, IndustryProxyPoint, IndustryProxySnapshot, RatePoint, RatesSnapshot } from '../api'
import { formatInstrumentValue } from '../market-format'
import AnalystRating from './AnalystRating'
import MarketCapIndicator from './MarketCapIndicator'
import { ScoreIndicator } from './ScoreBar'
import './IndustryBrowser.css'

interface Industry {
  name: string
  count: number
}

interface IndustryBrowserProps {
  market: RatesSnapshot | null
}

const INDUSTRY_PROXY_RULES: { terms: string[]; symbol: string }[] = [
  { terms: ['semiconductor'], symbol: 'SOXX' },
  { terms: ['computer communications', 'telecommunications equipment'], symbol: 'IYZ' },
  { terms: ['electronic components'], symbol: 'SOXX' },
  { terms: ['electronic equipment', 'electronic production equipment', 'electronics distributors'], symbol: 'XLI' },
  { terms: ['computer peripherals', 'computer processing hardware'], symbol: 'XLK' },
  { terms: ['software'], symbol: 'IGV' },
  { terms: ['data processing services'], symbol: 'IPAY' },
  { terms: ['major telecommunications', 'specialty telecommunications', 'wireless telecommunications'], symbol: 'IYZ' },
  { terms: ['regional banks', 'savings banks'], symbol: 'KRE' },
  { terms: ['major banks'], symbol: 'KBE' },
  { terms: ['insurance'], symbol: 'KIE' },
  { terms: ['real estate investment trusts', 'reit'], symbol: 'VNQ' },
  { terms: ['real estate development', 'homebuilding'], symbol: 'XHB' },
  { terms: ['biotechnology'], symbol: 'XBI' },
  { terms: ['pharmaceutical'], symbol: 'IHE' },
  { terms: ['medical specialties'], symbol: 'IHI' },
  { terms: ['managed health care', 'hospital/nursing', 'medical/nursing', 'health industry'], symbol: 'IHF' },
  { terms: ['medical'], symbol: 'XLV' },
  { terms: ['internet retail', 'specialty stores', 'department stores', 'discount stores', 'electronics/appliance stores', 'retail'], symbol: 'XRT' },
  { terms: ['electronics/appliances'], symbol: 'XLY' },
  { terms: ['food', 'beverages', 'household/personal care', 'tobacco', 'drugstore'], symbol: 'XLP' },
  { terms: ['motor vehicles', 'auto parts'], symbol: 'CARZ' },
  { terms: ['restaurants', 'hotels/resorts', 'casinos/gaming', 'movies/entertainment', 'recreational products'], symbol: 'XLY' },
  { terms: ['aerospace'], symbol: 'ITA' },
  { terms: ['air freight', 'airlines', 'railroads', 'marine shipping', 'trucking', 'transportation'], symbol: 'IYT' },
  { terms: ['oilfield', 'contract drilling'], symbol: 'OIH' },
  { terms: ['pipelines'], symbol: 'AMLP' },
  { terms: ['oil & gas production'], symbol: 'XOP' },
  { terms: ['integrated oil', 'oil refining'], symbol: 'XLE' },
  { terms: ['precious metals', 'gold'], symbol: 'GDX' },
  { terms: ['silver'], symbol: 'SIL' },
  { terms: ['steel'], symbol: 'SLX' },
  { terms: ['alternative power'], symbol: 'ICLN' },
  { terms: ['utilities', 'gas distributors', 'water utilities'], symbol: 'XLU' },
  { terms: ['telecommunications', 'cable/satellite', 'broadcasting', 'publishing', 'media', 'advertising'], symbol: 'XLC' },
  { terms: ['chemicals', 'aluminum', 'metals/minerals', 'construction materials', 'forest products', 'containers/packaging', 'pulp & paper', 'textiles'], symbol: 'XLB' },
  { terms: ['agricultural'], symbol: 'MOO' }
]

const GROUP_PROXY_SYMBOL: Record<string, string> = {
  Technology: 'XLK',
  Financials: 'XLF',
  Healthcare: 'XLV',
  Consumer: 'XLY',
  Energy: 'XLE',
  Industrials: 'XLI',
  Materials: 'XLB',
  Utilities: 'XLU',
  Transportation: 'IYT',
  'Media & Telecom': 'XLC',
  'Real Estate': 'XLRE',
  Distribution: 'XLI',
  Other: 'SPY'
}

function getIndustryProxySymbol(industryName: string): string {
  const name = industryName.toLowerCase()
  const match = INDUSTRY_PROXY_RULES.find(({ terms }) => terms.some((term) => name.includes(term)))
  return match?.symbol ?? GROUP_PROXY_SYMBOL[getIndustryGroup(industryName)] ?? 'SPY'
}

const GROUP_ORDER = [
  'Technology',
  'Financials',
  'Healthcare',
  'Consumer',
  'Energy',
  'Industrials',
  'Materials',
  'Utilities',
  'Transportation',
  'Media & Telecom',
  'Real Estate',
  'Distribution',
  'Other'
]

function getIndustryGroup(name: string): string {
  const n = name.toLowerCase()

  if (
    n.includes('semiconductor') ||
    n.includes('computer') ||
    n.includes('software') ||
    n.includes('information technology') ||
    n.includes('data processing') ||
    n.includes('electronic') ||
    n.includes('internet')
  ) return 'Technology'

  if (
    n.includes('bank') ||
    n.includes('insurance') ||
    n.includes('investment') ||
    n.includes('financial') ||
    n.includes('finance') ||
    n.includes('leasing') ||
    n.includes('trusts/mutual funds')
  ) return 'Financials'

  if (
    n.includes('pharmaceutical') ||
    n.includes('biotech') ||
    n.includes('medical') ||
    n.includes('health') ||
    n.includes('hospital') ||
    n.includes('nursing')
  ) return 'Healthcare'

  if (
    n.includes('retail') ||
    n.includes('store') ||
    n.includes('restaurant') ||
    n.includes('apparel') ||
    n.includes('footwear') ||
    n.includes('consumer') ||
    n.includes('food') ||
    n.includes('beverages') ||
    n.includes('tobacco') ||
    n.includes('hotel') ||
    n.includes('resort') ||
    n.includes('cruise') ||
    n.includes('gaming') ||
    n.includes('home furnishings') ||
    n.includes('home improvement')
  ) return 'Consumer'

  if (
    n.includes('oil') ||
    n.includes('gas') ||
    n.includes('coal') ||
    n.includes('drilling') ||
    n.includes('refining') ||
    n.includes('oilfield') ||
    n.includes('pipeline')
  ) return 'Energy'

  if (
    n.includes('industrial') ||
    n.includes('machinery') ||
    n.includes('manufacturing') ||
    n.includes('aerospace') ||
    n.includes('defense') ||
    n.includes('building products') ||
    n.includes('engineering') ||
    n.includes('construction') ||
    n.includes('commercial services') ||
    n.includes('office equipment') ||
    n.includes('tools & hardware')
  ) return 'Industrials'

  if (
    n.includes('steel') ||
    n.includes('metals') ||
    n.includes('minerals') ||
    n.includes('aluminum') ||
    n.includes('chemicals') ||
    n.includes('forest products') ||
    n.includes('pulp') ||
    n.includes('paper') ||
    n.includes('textiles') ||
    n.includes('packaging') ||
    n.includes('construction materials')
  ) return 'Materials'

  if (
    n.includes('utilities') ||
    n.includes('power generation') ||
    n.includes('gas distributors') ||
    n.includes('water utilities')
  ) return 'Utilities'

  if (
    n.includes('railroad') ||
    n.includes('transportation') ||
    n.includes('air freight') ||
    n.includes('airlines') ||
    n.includes('shipping') ||
    n.includes('trucking') ||
    n.includes('courier')
  ) return 'Transportation'

  if (
    n.includes('telecommunications') ||
    n.includes('cable') ||
    n.includes('satellite') ||
    n.includes('broadcasting') ||
    n.includes('publishing') ||
    n.includes('media') ||
    n.includes('advertising')
  ) return 'Media & Telecom'

  if (
    n.includes('real estate') ||
    n.includes('reit') ||
    n.includes('homebuilding')
  ) return 'Real Estate'

  if (
    n.includes('distributor') ||
    n.includes('distribution') ||
    n.includes('wholesale')
  ) return 'Distribution'

  return 'Other'
}

type OutlookKind = 'tailwind' | 'mild-tailwind' | 'mixed' | 'mild-headwind' | 'headwind'

type OutlookTone = {
  kind: OutlookKind
  label: string
  reason: string
}

type MarketDriver = {
  label: string
  value: string
  change: string
  impact: string
  history: number[]
}

function getIndustryFactorImpact(industryName: string, label: string): string {
  const name = industryName.toLowerCase()
  if (label === '10Y–3M yield spread') return 'Yield curve shape can widen or compress bank lending margins.'
  if (label === 'Silver (input costs)') return 'Silver is an electronics input; price rises can increase component costs.'
  if (label === 'Silver') return 'Silver prices influence precious-metals producers’ realized revenue.'
  if (label === 'Gold') return 'Gold prices influence miners’ realized revenue.'
  if (label === 'Natural gas') return 'Natural gas is a feedstock and energy cost for chemical producers.'
  if (label === 'Crude oil') {
    if (['integrated oil', 'oil & gas', 'oilfield', 'oil drilling', 'independent oil'].some((term) => name.includes(term))) {
      return 'Crude prices affect energy producers’ realized revenue.'
    }
    return 'Crude prices are a major fuel-cost input for transportation.'
  }
  if (label === '10-Year Treasury') {
    if (name.includes('insurance')) return 'Yields influence insurers’ investment income.'
    if (['retail', 'stores', 'restaurants', 'hotels', 'apparel', 'motor vehicles'].some((term) => name.includes(term))) {
      return 'Rates affect consumer financing and discretionary demand.'
    }
    if (name.includes('distributor') || name.includes('wholesale')) {
      return 'Rates affect inventory financing and working-capital costs.'
    }
    if (['real estate', 'reit', 'homebuilding', 'utilities'].some((term) => name.includes(term))) {
      return 'Yields affect borrowing costs and income-asset valuations.'
    }
    return 'Yields are a key discount-rate input for long-duration businesses.'
  }
  if (label === 'VIX volatility') return 'VIX tracks market-wide risk appetite and volatility.'
  return 'Recent market history for this industry-sensitive factor.'
}

function getIndustryMarketDrivers(industryName: string, market: RatesSnapshot | null): MarketDriver[] {
  if (!market) return []

  const name = industryName.toLowerCase()
  const has = (...terms: string[]) => terms.some((term) => name.includes(term))
  const pointDriver = (label: string, point: RatePoint | undefined): MarketDriver | null => {
    if (!point) return null
    return {
      label,
      value: formatInstrumentValue(point),
      change: point.changePct === null
        ? 'Change unavailable'
        : `${point.changePct > 0 ? '+' : ''}${point.changePct.toFixed(2)}% today`,
      impact: getIndustryFactorImpact(industryName, label),
      history: point.history.slice(-30)
    }
  }

  let primary: MarketDriver | null = null
  if (has('major banks', 'regional banks', 'savings banks')) {
    const shortYield = market.rates.threeMonth.value
    const longYield = market.rates.tenYear.value
    if (shortYield !== null && longYield !== null) {
      const spread = longYield - shortYield
      const historyLength = Math.min(
        market.rates.threeMonth.history.length,
        market.rates.tenYear.history.length
      )
      const shortHistory = market.rates.threeMonth.history.slice(-historyLength)
      const longHistory = market.rates.tenYear.history.slice(-historyLength)
      primary = {
        label: '10Y–3M yield spread',
        value: `${spread > 0 ? '+' : ''}${Math.round(spread * 100)} bps`,
        change: market.regime.curve === 'inverted' ? 'Inverted curve' : `${market.regime.curve} curve`,
        impact: getIndustryFactorImpact(industryName, '10Y–3M yield spread'),
        history: longHistory.map((value, index) => value - shortHistory[index]).slice(-30)
      }
    }
  } else if (has('electronic components', 'electronic equipment', 'electronic production equipment',
    'computer peripherals', 'computer processing hardware', 'semiconductors')) {
    primary = pointDriver('Silver (input costs)', market.rates.silver)
  } else if (has('silver')) {
    primary = pointDriver('Silver', market.rates.silver)
  } else if (has('gold', 'precious metals')) {
    primary = pointDriver('Gold', market.rates.gold)
  } else if (has('natural gas', 'gas utilities', 'fertilizer', 'chemicals')) {
    primary = pointDriver('Natural gas', market.rates.naturalGas)
  } else if (has('oil', 'petroleum', 'drilling', 'oilfield', 'refining', 'airlines', 'trucking', 'shipping', 'railroad')) {
    primary = pointDriver('Crude oil', market.rates.crudeOil)
  } else if (
    has('real estate', 'reit', 'homebuilding', 'electric utilities', 'water utilities', 'software',
      'internet', 'semiconductor', 'computer', 'electronic', 'biotech', 'investment managers',
      'insurance', 'information technology')
  ) {
    primary = pointDriver('10-Year Treasury', market.rates.tenYear)
  }

  const volatilityValue = market.marketIndicators.volatility.value
  const isRiskSensitive = has(
    'software', 'internet', 'semiconductor', 'computer', 'electronic', 'biotechnology',
    'specialty stores', 'department stores', 'restaurants', 'hotels', 'banks', 'investment',
    'airlines', 'trucking', 'shipping', 'railroad'
  )
  const isDefensive = has('food', 'beverages', 'tobacco', 'utilities', 'water utilities')
  if (!primary && volatilityValue !== null &&
    ((isRiskSensitive && (volatilityValue >= 25 || volatilityValue <= 15)) ||
      (isDefensive && volatilityValue >= 25))) {
    primary = pointDriver('VIX volatility', market.marketIndicators.volatility)
  }
  return primary ? [primary] : []
}

function getIndustryMarketOutlook(
  industryName: string,
  market: RatesSnapshot | null,
  proxy: IndustryProxyPoint | null
): OutlookTone {
  if (!market) {
    return { kind: 'mixed', label: 'Mixed', reason: 'Market data unavailable' }
  }

  const signals: { score: number; weight: number; reason: string }[] = []
  const n = industryName.toLowerCase()
  const regime = market.regime
  const isHigh = regime.level === 'high'
  const isLow = regime.level === 'low'
  const isRising = regime.trend === 'rising'
  const isFalling = regime.trend === 'falling'
  const isInverted = regime.curve === 'inverted'
  const has = (...terms: string[]) => terms.some((term) => n.includes(term))
  const addSignal = (score: number, weight: number, reason: string) => {
    if (score !== 0) signals.push({ score, weight, reason })
  }

  const isReit = has('real estate investment trusts', 'reit')
  const isHomebuilder = has('real estate development', 'homebuilding')
  const isBank = has('regional banks', 'major banks', 'savings banks')
  const isInsurer = has('insurance')
  const isBroker = has('investment banks/brokers', 'investment managers', 'investment trusts/mutual funds')
  const isUtility = has('electric utilities', 'water utilities', 'gas distributors', 'alternative power generation')
  const isMedia = has('telecommunications', 'cable/satellite', 'broadcasting', 'media conglomerates')
  const isGrowth = has('software', 'internet', 'semiconductor', 'computer', 'electronic')
  const isDiscretionary = has(
    'apparel', 'specialty stores', 'department stores', 'discount stores', 'restaurants',
    'hotels/resorts/cruise lines', 'casinos/gaming', 'recreational products', 'motor vehicles'
  )
  const isStaples = has('food', 'beverages', 'tobacco', 'household/personal care', 'drugstore chains')
  const isEnergyProducer = has('integrated oil', 'oil & gas', 'oilfield', 'oil drilling', 'independent oil')
  const isGoldLinked = has('gold', 'precious metals')
  const isSilverInputSensitive = has(
    'electronic components', 'electronic equipment', 'electronic production equipment',
    'computer peripherals', 'computer processing hardware', 'semiconductors'
  )
  const isNaturalGasInputSensitive = has('chemicals', 'fertilizer')
  const isTransport = has('airlines', 'trucking', 'marine shipping', 'air freight', 'railroads')
  const fallbackGroup = getIndustryGroup(industryName)

  if (isReit || isHomebuilder || isUtility) {
    if (isHigh || isRising) {
      addSignal(-2, 1.25, isUtility
        ? 'High or rising rates can pressure utility financing and valuations'
        : 'High or rising rates can pressure real-estate financing and demand')
    } else if (isLow || isFalling) {
      addSignal(2, 1.25, 'Low or falling rates can ease financing costs and support valuations')
    }
  } else if (isBank) {
    if (isInverted) addSignal(-1, 1.25, 'An inverted yield curve can pressure bank lending margins')
    else if (isHigh) addSignal(1, 1.25, 'Higher rates with a non-inverted curve can support bank lending margins')
    else if (isFalling) addSignal(-1, 1.25, 'Falling rates can compress bank lending margins')
  } else if (isInsurer) {
    if (isHigh) addSignal(1, 1.25, "Higher yields can support insurers' investment income")
    else if (isLow && isFalling) addSignal(-1, 1.25, "Low and falling yields can pressure insurers' investment income")
  } else if (isBroker) {
    if (isFalling) addSignal(1, 1.25, 'Falling rates may support risk appetite and transaction activity')
    else if (isHigh && isRising) addSignal(-1, 1.25, 'High and rising rates can tighten financing conditions')
  } else if (isMedia || isGrowth) {
    if (isHigh || isRising) addSignal(-1, 1.25, 'Higher discount rates can weigh on long-duration valuations')
    else if (isLow || isFalling) addSignal(1, 1.25, 'Lower discount rates can support long-duration valuations')
  } else if (isDiscretionary) {
    if (isHigh || isRising) addSignal(-1, 1.25, 'Higher rates can weigh on consumer financing and discretionary demand')
    else if (isLow || isFalling) addSignal(1, 1.25, 'Easier rates can support consumer financing and discretionary demand')
  } else if (isTransport) {
    if (isHigh || isRising) addSignal(-1, 1.25, 'Higher rates can add financing pressure to transport businesses')
    else if (isFalling) addSignal(1, 1.25, 'Falling rates can ease transport financing conditions')
  } else if (fallbackGroup === 'Financials' && isInverted) {
    addSignal(-1, 1.25, 'An inverted yield curve can pressure spread-dependent financial businesses')
  }

  const oilChange = market.rates.crudeOil.changePct
  if (oilChange !== null && Math.abs(oilChange) >= 1.5) {
    if (isEnergyProducer) {
      addSignal(Math.sign(oilChange), 1, `Crude oil ${oilChange > 0 ? 'rose' : 'fell'} ${Math.abs(oilChange).toFixed(1)}% today, affecting energy producers`)
    } else if (isTransport) {
      addSignal(-Math.sign(oilChange), 1, `Crude oil ${oilChange > 0 ? 'rose' : 'fell'} ${Math.abs(oilChange).toFixed(1)}% today, affecting fuel costs`)
    }
  }

  const goldChange = market.rates.gold.changePct
  if (isGoldLinked && goldChange !== null && Math.abs(goldChange) >= 1.5) {
    addSignal(Math.sign(goldChange), 1, `Gold ${goldChange > 0 ? 'rose' : 'fell'} ${Math.abs(goldChange).toFixed(1)}% today, affecting precious-metals producers`)
  }

  const silverChange = market.rates.silver.changePct
  if (isSilverInputSensitive && silverChange !== null && Math.abs(silverChange) >= 1.5) {
    addSignal(
      -Math.sign(silverChange),
      1,
      `Silver ${silverChange > 0 ? 'rose' : 'fell'} ${Math.abs(silverChange).toFixed(1)}% today, changing electronics input-cost pressure`
    )
  }

  const naturalGasChange = market.rates.naturalGas.changePct
  if (isNaturalGasInputSensitive && naturalGasChange !== null && Math.abs(naturalGasChange) >= 1.5) {
    addSignal(
      -Math.sign(naturalGasChange),
      1,
      `Natural gas ${naturalGasChange > 0 ? 'rose' : 'fell'} ${Math.abs(naturalGasChange).toFixed(1)}% today, changing chemical input-cost pressure`
    )
  }

  const volatility = market.marketIndicators?.volatility.value
  const isRiskSensitive = isGrowth || isDiscretionary || isBank || isBroker || isTransport
  if (volatility !== null && volatility !== undefined) {
    if (volatility >= 25 && isRiskSensitive) {
      addSignal(-1, 0.75, `Elevated VIX (${volatility.toFixed(1)}) signals weaker risk appetite`)
    } else if (volatility <= 15 && isRiskSensitive) {
      addSignal(1, 0.75, `Low VIX (${volatility.toFixed(1)}) signals calmer risk conditions`)
    } else if (volatility >= 25 && (isStaples || isUtility)) {
      addSignal(1, 0.75, `Elevated VIX (${volatility.toFixed(1)}) can favor defensive industries`)
    }
  }

  if (proxy?.monthChangePct !== null && proxy?.monthChangePct !== undefined &&
    Math.abs(proxy.monthChangePct) >= 2) {
    addSignal(
      Math.sign(proxy.monthChangePct),
      1,
      `${proxy.label} (${proxy.symbol}) ${proxy.monthChangePct > 0 ? 'gained' : 'lost'} ${Math.abs(proxy.monthChangePct).toFixed(1)}% over the past month`
    )
  }

  const totalWeight = signals.reduce((total, signal) => total + signal.weight, 0)
  const score = totalWeight
    ? signals.reduce((total, signal) => total + signal.score * signal.weight, 0) / totalWeight
    : 0
  const reason = signals.length
    ? signals.map((signal) => signal.reason).join('; ')
    : 'No clear directional signal in rates, commodities, volatility, or industry-proxy performance'

  if (score >= 1.5) return { kind: 'tailwind', label: 'Tailwind', reason }
  if (score >= 0.5) return { kind: 'mild-tailwind', label: 'Mild Tailwind', reason }
  if (score <= -1.5) return { kind: 'headwind', label: 'Headwind', reason }
  if (score <= -0.5) return { kind: 'mild-headwind', label: 'Mild Headwind', reason }
  return { kind: 'mixed', label: 'Mixed', reason }
}

function MarketDriverSparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null

  const min = Math.min(...values)
  const spread = Math.max(...values) - min || 1
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * 80
    const y = 20 - ((value - min) / spread) * 16
    return `${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')

  return (
    <svg className="industry-driver-sparkline" viewBox="0 0 80 22" aria-hidden="true">
      <polyline points={points} />
    </svg>
  )
}

function formatMarketChange(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'Unavailable'
  return `${value > 0 ? '+' : ''}${value.toFixed(2)}%`
}

function changeTone(value: number | null): string {
  if (value === null || value === 0) return 'industry-change-neutral'
  return value > 0 ? 'industry-change-positive' : 'industry-change-negative'
}

function getProxyDisplayLabel(label: string): string {
  return label
    .replace(/ ETF$/, '')
    .replace(/^Telecommunications$/, 'Telecom')
    .replace(/^Semiconductor$/, 'Semis')
    .replace(/^Biotechnology$/, 'Biotech')
}

function IndustryMarketDetails({
  proxy,
  factor,
  loading
}: {
  proxy: IndustryProxyPoint | null
  factor: MarketDriver | null
  loading: boolean
}) {
  return (
    <div className={`industry-market-details${factor ? ' has-factor' : ''}`}>
      {proxy ? (
        <div className="industry-proxy-performance">
          <div className="industry-proxy-heading">
            <span title="ETF proxy; its holdings may not exactly match this industry">
              {proxy.symbol} · {getProxyDisplayLabel(proxy.label)}
            </span>
            <strong className={changeTone(proxy.monthChangePct)}>
              {formatMarketChange(proxy.monthChangePct)} <small>1M</small>
            </strong>
          </div>
          <div className="industry-proxy-periods">
            <span className={changeTone(proxy.changePct)}>
              1D {formatMarketChange(proxy.changePct)}
            </span>
            <span>{formatInstrumentValue({
              symbol: proxy.symbol,
              label: proxy.label,
              value: proxy.value,
              changePct: proxy.changePct,
              history: proxy.history
            })}</span>
          </div>
          <MarketDriverSparkline values={proxy.history} />
        </div>
      ) : (
        <div className="industry-proxy-unavailable">
          {loading ? 'Loading industry ETF data…' : 'Industry ETF proxy unavailable'}
        </div>
      )}
      {factor && (
        <div className="industry-factor-detail">
          <span>{factor.label}</span>
          <strong>{factor.value}</strong>
          <small>{factor.change}</small>
          <small className="industry-factor-impact">{factor.impact}</small>
          <MarketDriverSparkline values={factor.history} />
        </div>
      )}
    </div>
  )
}

function getIndustryIconKind(name: string): string {
  const industry = name.toLowerCase()
  if (industry.includes('semiconductor')) return 'chip'
  if (industry.includes('software')) return 'cloud'
  if (industry.includes('hardware') || industry.includes('computer')) return 'monitor'
  if (industry.includes('communication') || industry.includes('network')) return 'network'
  if (industry.includes('service') || industry.includes('database')) return 'database'
  if (industry.includes('cybersecurity') || industry.includes('security')) return 'shield'
  return 'layers'
}

function IndustryIcon({ name }: { name: string }) {
  const kind = getIndustryIconKind(name)
  return (
    <span className="industry-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {kind === 'chip' && (
          <>
            <rect x="6" y="6" width="12" height="12" rx="2" />
            <path d="M9 9h6v6H9zM9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4" />
          </>
        )}
        {kind === 'cloud' && <path d="M7 18h10a4 4 0 0 0 .4-8A6 6 0 0 0 6 9a4.5 4.5 0 0 0 1 9Z" />}
        {kind === 'monitor' && <><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M8 21h8m-4-4v4" /></>}
        {kind === 'network' && <><circle cx="12" cy="12" r="3" /><circle cx="5" cy="6" r="2" /><circle cx="19" cy="6" r="2" /><circle cx="5" cy="18" r="2" /><circle cx="19" cy="18" r="2" /><path d="m7 7.5 3 2.5m7-2.5-3 2.5m-7 6.5 3-2.5m7 2.5-3-2.5" /></>}
        {kind === 'database' && <><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></>}
        {kind === 'shield' && <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />}
        {kind === 'layers' && <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></>}
      </svg>
    </span>
  )
}

function IndustryBrowser({ market }: IndustryBrowserProps) {
  const [industries, setIndustries] = useState<Industry[]>([])
  const [industryProxies, setIndustryProxies] = useState<IndustryProxySnapshot | null>(null)
  const [industryProxyLoading, setIndustryProxyLoading] = useState(true)
  const [industryProxyError, setIndustryProxyError] = useState('')
  const [selectedIndustry, setSelectedIndustry] = useState<string>('')
  const [isBrowseCollapsed, setIsBrowseCollapsed] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [sectorFilter, setSectorFilter] = useState('all')
  const [outlookFilter, setOutlookFilter] = useState('all')
  const [sortOrder, setSortOrder] = useState('name-asc')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [results, setResults] = useState<any[]>([])
  const [showResults, setShowResults] = useState(false)
  const resultsRef = useRef<HTMLDivElement | null>(null)

  // Load industries from backend
  useEffect(() => {
    const loadIndustries = async () => {
      try {
        setLoading(true)
        setError('')

        const industryData = await api.getIndustries()
        const industryList = Object.entries(industryData).map(([name, stocks]) => ({
          name,
          count: stocks.length
        }))
        setIndustries(industryList)
      } catch (err) {
        setError('Failed to load industries. Check that the stock API is available.')
      } finally {
        setLoading(false)
      }
    }

    loadIndustries()
  }, [])

  useEffect(() => {
    let cancelled = false
    api.getIndustryProxies()
      .then((snapshot) => {
        if (!cancelled) setIndustryProxies(snapshot)
      })
      .catch((err) => {
        if (!cancelled) {
          setIndustryProxyError(err instanceof Error ? err.message : 'Failed to load industry ETF data')
        }
      })
      .finally(() => {
        if (!cancelled) setIndustryProxyLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const filteredIndustries = industries.filter((industry) => {
    if (!industry.name.toLowerCase().includes(searchTerm.trim().toLowerCase())) return false
    if (sectorFilter !== 'all' && getIndustryGroup(industry.name) !== sectorFilter) return false
    const proxySymbol = getIndustryProxySymbol(industry.name)
    const proxy = industryProxies?.proxies[proxySymbol] ?? null
    if (outlookFilter !== 'all' &&
      getIndustryMarketOutlook(industry.name, market, proxy).kind !== outlookFilter) return false
    return true
  })

  const groupedIndustries = filteredIndustries.reduce<Record<string, Industry[]>>((acc, industry) => {
    const group = getIndustryGroup(industry.name)
    if (!acc[group]) acc[group] = []
    acc[group].push(industry)
    return acc
  }, {})

  const sortedGroups = Object.entries(groupedIndustries)
    .map(([group, items]) => ({
      group,
      items: [...items].sort((a, b) => {
        if (sortOrder === 'stocks-desc') return b.count - a.count || a.name.localeCompare(b.name)
        if (sortOrder === 'stocks-asc') return a.count - b.count || a.name.localeCompare(b.name)
        return a.name.localeCompare(b.name)
      }),
      totalStocks: items.reduce((sum, i) => sum + i.count, 0)
    }))
    .sort((a, b) => {
      const aIndex = GROUP_ORDER.indexOf(a.group)
      const bIndex = GROUP_ORDER.indexOf(b.group)
      const normalizedA = aIndex === -1 ? GROUP_ORDER.length : aIndex
      const normalizedB = bIndex === -1 ? GROUP_ORDER.length : bIndex
      return normalizedA - normalizedB
    })

  const evaluateIndustry = async (industryName: string) => {
    try {
      setLoading(true)
      setShowResults(true)
      setIsBrowseCollapsed(true)
      setError('')
      setResults([])

      await api.evaluateIndustryStream(
        industryName,
        (result) => {
          // Add each result as it arrives
          setResults(prev => {
            const newResults = [...prev, result]
            return newResults.sort((a: any, b: any) => {
              if (b.piotroskiScore !== a.piotroskiScore) {
                return b.piotroskiScore - a.piotroskiScore
              }
              return b.valueScore - a.valueScore
            })
          })
        },
        (allResults, failedSymbols, failedDetails) => {
          if (failedSymbols.length > 0) {
            const detailsBySymbol = new Map(failedDetails.map(({ symbol, message }) => [symbol, message]))
            const failedPreview = failedSymbols.map((symbol) => {
              const message = detailsBySymbol.get(symbol)
              const shortMessage = message && message.length > 140
                ? `${message.slice(0, 137)}...`
                : message
              return shortMessage ? `${symbol}: ${shortMessage}` : symbol
            }).join('; ')
            setError(`${failedSymbols.length} stocks could not be evaluated: ${failedPreview}.`)
          } else if (allResults.length === 0) {
            setError('No stock results were returned.')
          }
          setLoading(false)
        },
        (error) => {
          setError(error || 'Failed to evaluate industry')
          setLoading(false)
        }
      )
    } catch (err) {
      setError('Failed to evaluate industry')
      setLoading(false)
    }
  }

  const jumpToResults = () => {
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="industry-browser">
      <h2 className="industry-page-title">Industries</h2>

      {error && <div className="error">{error}</div>}

      <section className="card industry-browser-panel" aria-label="Browse industries">
        <div className="industry-browser-banner">
          <div className="industry-banner-copy">
            <IndustryIcon name="industry" />
            <div>
              <h3>Browse Industries</h3>
              <p>
                Explore 120+ granular industry classifications. Outlooks combine market-wide rates, commodity moves,
                and volatility with each industry’s sensitivities.
              </p>
            </div>
          </div>
          <div className="industry-header-actions">
            {showResults && results.length > 0 && (
              <button className="btn btn-secondary" onClick={jumpToResults} type="button">
                Jump to Results
              </button>
            )}
            <button
              className="btn industry-evaluate-button"
              onClick={() => selectedIndustry && evaluateIndustry(selectedIndustry)}
              disabled={loading || !selectedIndustry}
              title={selectedIndustry ? `Evaluate ${selectedIndustry}` : 'Select an industry first'}
              type="button"
            >
              <span aria-hidden="true">◎</span>
              {loading ? 'Evaluating...' : selectedIndustry ? `Evaluate ${selectedIndustry}` : 'Select Industry to Evaluate'}
            </button>
            <button
              className="btn btn-secondary industry-collapse-button"
              onClick={() => setIsBrowseCollapsed((v) => !v)}
              type="button"
            >
              <span aria-hidden="true">{isBrowseCollapsed ? '⌄' : '⌃'}</span>
              {isBrowseCollapsed ? 'Expand List' : 'Collapse List'}
            </button>
          </div>
        </div>

        {!isBrowseCollapsed && (
          <>
            <div className="industry-search">
              <span aria-hidden="true" className="industry-search-icon">⌕</span>
              <input
                type="search"
                placeholder="Search industries (e.g., semiconductors, banks, energy...)"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Search industries"
              />
            </div>

            <div className="industry-filters">
              <label>
                <span>Sector</span>
                <select value={sectorFilter} onChange={(e) => setSectorFilter(e.target.value)}>
                  <option value="all">All Sectors</option>
                  {GROUP_ORDER.map((group) => <option key={group} value={group}>{group}</option>)}
                </select>
              </label>
              <label>
                <span>Outlook</span>
                <select value={outlookFilter} onChange={(e) => setOutlookFilter(e.target.value)}>
                  <option value="all">All Outlooks</option>
                  <option value="tailwind">Tailwind</option>
                  <option value="mild-tailwind">Mild Tailwind</option>
                  <option value="mixed">Mixed</option>
                  <option value="mild-headwind">Mild Headwind</option>
                  <option value="headwind">Headwind</option>
                </select>
              </label>
              <label>
                <span>Sort By</span>
                <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value)}>
                  <option value="name-asc">Industry Name (A–Z)</option>
                  <option value="stocks-desc">Most Stocks</option>
                  <option value="stocks-asc">Fewest Stocks</option>
                </select>
              </label>
              <div className="industry-market-note">
                <span aria-hidden="true">ⓘ</span>
                ETF proxies approximate industry performance; they are not exact baskets.
              </div>
            </div>

            {industryProxyError && (
              <p className="industry-proxy-warning" role="status">
                Industry ETF data unavailable: {industryProxyError}. Rate and commodity signals remain available.
              </p>
            )}

            {loading ? null : filteredIndustries.length === 0 ? (
              <div className="industry-empty-state">
                {industries.length === 0
                  ? 'No industries available'
                  : 'No industries match these filters. Try changing your search or selections.'}
              </div>
            ) : (
              <div className="industry-groups">
                {sortedGroups.map(({ group, items, totalStocks }) => (
                  <section className="industry-group" key={group} aria-label={`${group} industries`}>
                    <div className="industry-group-heading">
                      <div className="industry-group-title">
                        <IndustryIcon name={group} />
                        <h3>{group}</h3>
                      </div>
                      <span>{items.length} industries · {totalStocks.toLocaleString()} stocks</span>
                    </div>

                    <div className="industry-card-grid">
                      {items.map((industry) => {
                        const proxySymbol = getIndustryProxySymbol(industry.name)
                        const proxy = industryProxies?.proxies[proxySymbol] ?? null
                        const outlook = getIndustryMarketOutlook(industry.name, market, proxy)
                        const drivers = getIndustryMarketDrivers(industry.name, market)
                        const isSelected = selectedIndustry === industry.name
                        return (
                          <button
                            key={industry.name}
                            className={`industry-card${isSelected ? ' selected' : ''}`}
                            onClick={() => setSelectedIndustry(industry.name)}
                            type="button"
                            aria-pressed={isSelected}
                          >
                            <div className="industry-card-heading">
                              <IndustryIcon name={industry.name} />
                              <div className="industry-card-name">
                                <h4>{industry.name}</h4>
                                <span>{industry.count.toLocaleString()} stocks</span>
                              </div>
                              <span
                                className={`industry-outlook-badge outlook-${outlook.kind}`}
                                role="img"
                                aria-label={`Market outlook: ${outlook.label}. ${outlook.reason}`}
                                title={`${outlook.label}: ${outlook.reason}`}
                              >
                                <span aria-hidden="true" className="industry-outlook-icon">
                                  {outlook.kind === 'mixed' ? '−' : outlook.kind.includes('headwind') || outlook.kind === 'headwind' ? '↘' : '↗'}
                                </span>
                              </span>
                            </div>
                            <IndustryMarketDetails
                              proxy={proxy}
                              factor={drivers[0] ?? null}
                              loading={industryProxyLoading}
                            />
                          </button>
                        )
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </>
        )}

        {loading && (
          <div className="industry-loading" role="status">
            <span className="industry-spinner" />
            <span>Fetching stocks...</span>
          </div>
        )}
      </section>

      {showResults && results.length > 0 && (
        <div ref={resultsRef} className="card" style={{
          animation: 'fadeIn 0.3s ease-in',
          opacity: 1,
        }}>
          <div className="card-title">📊 SUMMARY - {selectedIndustry} Industry ({results.length} stocks)</div>
          <table>
            <thead>
              <tr>
                <th>Symbol</th>
                <th>Company</th>
                <th>Market Cap</th>
                <th>Piotroski F-Score</th>
                <th>Value Score</th>
                <th>Analyst Rating</th>
              </tr>
            </thead>
            <tbody>
              {results
                .sort((a, b) => b.piotroskiScore - a.piotroskiScore)
                .map((stock) => (
                  <tr key={stock.symbol}>
                    <td><strong>{stock.symbol}</strong></td>
                    <td style={{ fontSize: '0.875rem', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis' }}>{stock.company_name}</td>
                    <td>
                      <MarketCapIndicator marketCap={stock.market_cap} category={stock.market_cap_category} />
                    </td>
                    <td><ScoreIndicator score={stock.piotroskiScore} max={9} /></td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <ScoreIndicator score={stock.valueScore} max={100} />
                        {stock.valueWarning ? (
                          <span title={stock.valueWarning} style={{ cursor: 'help' }}>⚠️</span>
                        ) : null}
                      </div>
                    </td>
                    <td><AnalystRating recommendation={stock.analyst_recommendation} /></td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      <style>{`
        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }
      `}</style>
    </div>
  )
}

export default IndustryBrowser
