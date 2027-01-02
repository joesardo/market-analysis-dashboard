import { useState, useEffect, useRef } from 'react'
import { api, IndustryProxyPoint, IndustryProxySnapshot, RatePoint, RatesSnapshot, Stock } from '../api'
import { formatInstrumentValue } from '../market-format'
import AnalystRating from './AnalystRating'
import './IndustryBrowser.css'

interface Industry {
  name: string
  count: number
}

interface IndustryResult extends Stock {
  piotroskiScore: number
  valueScore: number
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
}

function getIndustryFactorImpact(industryName: string, label: string): string {
  const name = industryName.toLowerCase()
  if (label === '10Y–3M yield spread') return 'Yield curve shape can widen or compress bank lending margins.'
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
    if (name.includes('investment managers')) return 'Rates affect asset yields and financing activity.'
    return 'Yields affect borrowing costs and income-asset valuations.'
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
      impact: getIndustryFactorImpact(industryName, label)
    }
  }

  let primary: MarketDriver | null = null
  if (has('major banks', 'regional banks', 'savings banks')) {
    const shortYield = market.rates.threeMonth.value
    const longYield = market.rates.tenYear.value
    if (shortYield !== null && longYield !== null) {
      const spread = longYield - shortYield
      primary = {
        label: '10Y–3M yield spread',
        value: `${spread > 0 ? '+' : ''}${Math.round(spread * 100)} bps`,
        change: market.regime.curve === 'inverted' ? 'Inverted curve' : `${market.regime.curve} curve`,
        impact: getIndustryFactorImpact(industryName, '10Y–3M yield spread')
      }
    }
  } else if (has('silver')) {
    primary = pointDriver('Silver', market.rates.silver)
  } else if (has('gold', 'precious metals')) {
    primary = pointDriver('Gold', market.rates.gold)
  } else if (has('fertilizer', 'chemicals')) {
    primary = pointDriver('Natural gas', market.rates.naturalGas)
  } else if (has('oil', 'petroleum', 'drilling', 'oilfield', 'refining', 'airlines', 'trucking', 'shipping', 'railroad')) {
    primary = pointDriver('Crude oil', market.rates.crudeOil)
  } else if (
    has('real estate', 'reit', 'homebuilding', 'electric utilities', 'water utilities', 'gas distributors',
      'insurance', 'investment managers')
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
  const isGrowth = has('software', 'internet', 'semiconductor', 'computer', 'electronic')
  const isDiscretionary = has(
    'apparel', 'specialty stores', 'department stores', 'discount stores', 'restaurants',
    'hotels/resorts/cruise lines', 'casinos/gaming', 'recreational products', 'motor vehicles'
  )
  const isStaples = has('food', 'beverages', 'tobacco', 'household/personal care', 'drugstore chains')
  const isEnergyProducer = has('integrated oil', 'oil & gas', 'oilfield', 'oil drilling', 'independent oil')
  const isGoldLinked = has('gold', 'precious metals')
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
    const x = 2 + (index / (values.length - 1)) * 76
    const y = 19 - ((value - min) / spread) * 14
    return `${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')

  return (
    <svg className="industry-driver-sparkline" viewBox="0 0 80 22" preserveAspectRatio="none" aria-hidden="true">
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
    <div className="industry-market-details">
      <div className="industry-proxy-performance">
        {proxy ? (
          <>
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
          </>
        ) : (
          <div className="industry-proxy-unavailable">
            {loading ? 'Loading industry ETF data…' : 'Industry ETF proxy unavailable'}
          </div>
        )}
        {factor && (
          <div
            className="industry-factor-summary"
            title={factor.impact}
            aria-label={`${factor.label}: ${factor.value}; ${factor.change}. ${factor.impact}`}
          >
            <span>{factor.label}</span>
            <strong>{factor.value}</strong>
            <small>{factor.change}</small>
          </div>
        )}
      </div>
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
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(
    () => Object.fromEntries(GROUP_ORDER.map((group) => [group, true]))
  )
  const [searchTerm, setSearchTerm] = useState('')
  const [sectorFilter, setSectorFilter] = useState('all')
  const [outlookFilter, setOutlookFilter] = useState('all')
  const [sortOrder, setSortOrder] = useState('name-asc')
  const [industriesLoading, setIndustriesLoading] = useState(false)
  const [evaluating, setEvaluating] = useState(false)
  const [streamProgress, setStreamProgress] = useState({ current: 0, total: 0 })
  const [error, setError] = useState('')
  const [results, setResults] = useState<IndustryResult[]>([])
  const evaluationRunId = useRef(0)
  const cancelEvaluation = useRef<(() => void) | null>(null)

  useEffect(() => () => {
    evaluationRunId.current += 1
    cancelEvaluation.current?.()
  }, [])

  // Load industries from backend
  useEffect(() => {
    const loadIndustries = async () => {
      try {
        setIndustriesLoading(true)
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
        setIndustriesLoading(false)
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
    cancelEvaluation.current?.()
    cancelEvaluation.current = null
    const runId = ++evaluationRunId.current
    try {
      setSelectedIndustry(industryName)
      setEvaluating(true)
      setStreamProgress({ current: 0, total: industries.find((industry) => industry.name === industryName)?.count ?? 0 })
      setError('')
      setResults([])

      const cancel = await api.evaluateIndustryStream(
        industryName,
        (result) => {
          if (runId !== evaluationRunId.current) return
          setResults((previous) => [...previous, result])
        },
        (current, total) => {
          if (runId === evaluationRunId.current) setStreamProgress({ current, total })
        },
        (allResults, failedSymbols, failedDetails) => {
          if (runId !== evaluationRunId.current) return
          cancelEvaluation.current = null
          setResults(allResults)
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
          setEvaluating(false)
        },
        (error) => {
          if (runId !== evaluationRunId.current) return
          cancelEvaluation.current = null
          setError(error || 'Failed to evaluate industry')
          setEvaluating(false)
        }
      )
      if (runId === evaluationRunId.current) cancelEvaluation.current = cancel
      else cancel?.()
    } catch (err) {
      if (runId === evaluationRunId.current) {
        setError(err instanceof Error ? err.message : 'Failed to evaluate industry')
        setEvaluating(false)
      }
    }
  }

  const selectedIndustryCount = industries.find((industry) => industry.name === selectedIndustry)?.count ?? streamProgress.total
  const sortedResults = [...results].sort((a, b) => (
    b.piotroskiScore - a.piotroskiScore || b.valueScore - a.valueScore
  ))
  const average = (values: (number | null | undefined)[]) => {
    const available = values.filter((value): value is number => (
      typeof value === 'number' && Number.isFinite(value)
    ))
    return available.length
      ? available.reduce((sum, value) => sum + value, 0) / available.length
      : null
  }
  const averageMarketCap = average(results.map((stock) => stock.market_cap))
  const averagePiotroski = average(results.map((stock) => stock.piotroskiScore))
  const averageValue = average(results.map((stock) => stock.valueScore))
  const compactCurrency = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 1
  })

  return (
    <div className="industry-browser">
      <h2 className="industry-page-title">Industries</h2>
      {error && <div className="error">{error}</div>}

      <div className="industry-layout">
        <aside className="industry-sidebar card" aria-label="Browse industries">
          <div className="industry-sidebar-heading">
            <IndustryIcon name="industry" />
            <div>
              <h3>Browse Industries</h3>
              <p>Explore industry outlooks and select one to stream its stock analysis.</p>
            </div>
          </div>
          <div className="industry-search">
            <span aria-hidden="true" className="industry-search-icon">⌕</span>
            <input
              type="search"
              placeholder="Search industries..."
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
          </div>
          <p className="industry-market-note">
            <span aria-hidden="true">ⓘ</span>
            ETF proxies approximate industry performance; they are not exact baskets.
          </p>
          {industryProxyError && (
            <p className="industry-proxy-warning" role="status">
              Industry ETF data unavailable: {industryProxyError}. Rate and commodity signals remain available.
            </p>
          )}
          {industriesLoading ? (
            <div className="industry-empty-state">Loading industries…</div>
          ) : filteredIndustries.length === 0 ? (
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
                    <div className="industry-group-actions">
                      <span>{items.length} · {totalStocks.toLocaleString()}</span>
                      <button
                        className="industry-group-collapse-button"
                        type="button"
                        aria-label={`${collapsedGroups[group] ? 'Expand' : 'Collapse'} ${group} industries`}
                        aria-expanded={!collapsedGroups[group]}
                        title={`${collapsedGroups[group] ? 'Expand' : 'Collapse'} ${group} industries`}
                        onClick={() => setCollapsedGroups((current) => ({
                          ...current,
                          [group]: !current[group]
                        }))}
                      >
                        <svg viewBox="0 0 20 20" aria-hidden="true">
                          <path d={collapsedGroups[group] ? 'm5 8 5 5 5-5' : 'm5 12 5-5 5 5'} />
                        </svg>
                      </button>
                    </div>
                  </div>
                  {!collapsedGroups[group] && (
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
                            onClick={() => void evaluateIndustry(industry.name)}
                            type="button"
                            aria-pressed={isSelected}
                          >
                            <div className="industry-card-heading">
                              <IndustryIcon name={industry.name} />
                              <div className="industry-card-name">
                                <h4>{industry.name}</h4>
                                <span>
                                  {industry.count.toLocaleString()} {industry.count === 1 ? 'stock' : 'stocks'}
                                </span>
                              </div>
                              <span
                                className={`industry-outlook-badge outlook-${outlook.kind}`}
                                role="img"
                                aria-label={`Market outlook: ${outlook.label}. ${outlook.reason}`}
                                title={`${outlook.label}: ${outlook.reason}`}
                              >
                                <span aria-hidden="true" className="industry-outlook-icon">
                                  <svg viewBox="0 0 20 20">
                                    {outlook.kind === 'mixed'
                                      ? <path d="M4 10h12" />
                                      : <path d="M4 4 16 16M8 16h8v-8" />}
                                  </svg>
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
                  )}
                </section>
              ))}
            </div>
          )}
        </aside>

        <section className="industry-workspace card" aria-label="Industry stock summary">
          <header className="industry-summary-header">
            <div className="industry-summary-title">
              <span className="market-eyebrow">INDUSTRY SUMMARY</span>
              <h3>{selectedIndustry || 'Select an industry'}</h3>
              <p>
                {selectedIndustry
                  ? `${results.length} of ${selectedIndustryCount.toLocaleString()} ${selectedIndustryCount === 1 ? 'stock' : 'stocks'} loaded`
                  : 'Choose an industry from the browser to view its live analysis.'}
              </p>
            </div>
            <div className="industry-summary-actions">
              {selectedIndustry && (
                <button
                  className="btn btn-secondary"
                  onClick={() => void evaluateIndustry(selectedIndustry)}
                  disabled={evaluating}
                  type="button"
                >
                  {evaluating ? 'Loading…' : 'Refresh'}
                </button>
              )}
              {selectedIndustry && (
                <span
                  className="industry-load-status"
                  role="status"
                  aria-live="polite"
                  aria-label={`Loaded ${results.length} results; ${streamProgress.current} of ${streamProgress.total || selectedIndustryCount} stocks processed`}
                >
                  {evaluating
                    ? `Loaded ${results.length}/${selectedIndustryCount}`
                    : `${results.length} loaded`}
                </span>
              )}
            </div>
          </header>

          {selectedIndustry ? (
            <>
              <div className="industry-kpi-grid">
                <article className="industry-kpi-card">
                  <span>Average Market Cap</span>
                  <strong>{averageMarketCap === null ? '—' : compactCurrency.format(averageMarketCap)}</strong>
                </article>
                <article className="industry-kpi-card">
                  <span>Average F-Score</span>
                  <strong>{averagePiotroski === null ? '—' : `${averagePiotroski.toFixed(1)} / 9`}</strong>
                </article>
                <article className="industry-kpi-card">
                  <span>Average Value Score</span>
                  <strong>{averageValue === null ? '—' : `${averageValue.toFixed(1)} / 100`}</strong>
                </article>
              </div>
              {results.length > 0 ? (
                <div className="industry-table-wrap">
                  <table className="industry-summary-table">
                    <thead>
                      <tr>
                        <th>Company</th>
                        <th>Market Cap</th>
                        <th>Piotroski F-Score</th>
                        <th>Value Score</th>
                        <th>Analyst Rating</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedResults.map((stock) => {
                        const marketCap = typeof stock.market_cap === 'number' && stock.market_cap > 0
                          ? compactCurrency.format(stock.market_cap)
                          : 'Unavailable'
                        const fScoreTone = stock.piotroskiScore >= 6 ? 'good' : stock.piotroskiScore >= 4 ? 'mixed' : 'weak'
                        const valueTone = stock.valueScore >= 70 ? 'good' : stock.valueScore >= 40 ? 'mixed' : 'weak'
                        return (
                          <tr key={stock.symbol}>
                            <td>
                              <div className="industry-company-cell">
                                <strong>{stock.symbol}</strong>
                                <span title={stock.company_name}>{stock.company_name}</span>
                              </div>
                            </td>
                            <td>
                              <span className="industry-market-cap-badge" title={stock.market_cap_category || 'Market cap'}>
                                {marketCap}
                              </span>
                            </td>
                            <td>
                              <div className="industry-score-cell">
                                <strong>{stock.piotroskiScore}<small>/9</small></strong>
                                <span className="industry-score-track" role="progressbar" aria-label={`${stock.symbol} Piotroski F-Score`} aria-valuenow={stock.piotroskiScore} aria-valuemin={0} aria-valuemax={9}>
                                  <span className={`industry-score-fill ${fScoreTone}`} style={{ width: `${Math.max(0, Math.min(100, stock.piotroskiScore / 9 * 100))}%` }} />
                                </span>
                              </div>
                            </td>
                            <td>
                              <span className={`industry-value-badge ${valueTone}`}>{Math.round(stock.valueScore)}</span>
                              {stock.valueWarning && <span className="industry-value-warning" title={stock.valueWarning}>!</span>}
                            </td>
                            <td className="industry-analyst-cell">
                              <AnalystRating recommendation={stock.analyst_recommendation} />
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="industry-summary-empty" role={evaluating ? 'status' : undefined}>
                  {evaluating
                    ? 'Waiting for the first stock result…'
                    : 'No stock results are available. Refresh to try again.'}
                </div>
              )}
            </>
          ) : (
            <div className="industry-summary-empty">
              Industry KPIs and streamed stock results will appear here.
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

export default IndustryBrowser
