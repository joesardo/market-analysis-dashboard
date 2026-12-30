import { RatePoint } from './api'

export function formatInstrumentValue(item: RatePoint | null | undefined) {
  if (item?.value === null || item?.value === undefined) return 'N/A'
  if (item.symbol === '^IRX' || item.symbol === '^TNX') return `${item.value.toFixed(2)}%`
  if (item.symbol === '^VIX') return item.value.toFixed(2)
  if (item.symbol === '^GSPC' || item.symbol === '^DJI' || item.symbol === '^IXIC') {
    return item.value.toLocaleString('en-US', { maximumFractionDigits: 2 })
  }
  return `$${item.value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`
}
