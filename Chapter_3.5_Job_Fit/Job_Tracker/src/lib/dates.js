// All dates are handled in local time. Day keys are 'yyyy-mm-dd' strings, which sort correctly as text.
const pad = (n) => String(n).padStart(2, '0')
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayKey = () => toKey(new Date())
export const isKey = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

export const fromKey = (key) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

// Day key of a day key, ISO timestamp or epoch number.
export const keyOf = (value) => {
  if (!value) return ''
  if (isKey(value)) return value
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '' : toKey(d)
}

export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
export const noonOf = (key) => { const d = fromKey(key); d.setHours(12); return d.toISOString() }

// Whole calendar days from one day key to another (Math.round absorbs daylight-saving shifts).
export const daysBetween = (fromK, toK) => Math.round((fromKey(toK) - fromKey(fromK)) / 86400000)

// Weeks start on Monday.
const startOfWeek = (d) => addDays(d, -((d.getDay() + 6) % 7))
const span = (a, b) => ({ from: toKey(a), to: toKey(b) })

export const PRESETS = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'thisWeek', label: 'This Week' },
  { value: 'lastWeek', label: 'Last Week' },
  { value: 'last7', label: 'Last 7 Days' },
  { value: 'thisMonth', label: 'This Month' },
  { value: 'lastMonth', label: 'Last Month' },
  { value: 'last30', label: 'Last 30 Days' },
  { value: 'custom', label: 'Custom Range' },
]
export const presetLabel = (value) => PRESETS.find((p) => p.value === value)?.label ?? value

export function rangeFor(preset, custom = {}) {
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const Y = today.getFullYear()
  const M = today.getMonth()
  switch (preset) {
    case 'today': return span(today, today)
    case 'yesterday': return span(addDays(today, -1), addDays(today, -1))
    case 'thisWeek': { const s = startOfWeek(today); return span(s, addDays(s, 6)) }
    case 'lastWeek': { const s = addDays(startOfWeek(today), -7); return span(s, addDays(s, 6)) }
    case 'last7': return span(addDays(today, -6), today)
    case 'thisMonth': return span(new Date(Y, M, 1), new Date(Y, M + 1, 0))
    case 'lastMonth': return span(new Date(Y, M - 1, 1), new Date(Y, M, 0))
    case 'custom': {
      let from = isKey(custom.from) ? custom.from : ''
      let to = isKey(custom.to) ? custom.to : ''
      from ||= to || toKey(today)
      to ||= from
      return from <= to ? { from, to } : { from: to, to: from }
    }
    default: return span(addDays(today, -29), today) // last30
  }
}

export const inRange = (value, range) => {
  const k = keyOf(value)
  return !!k && k >= range.from && k <= range.to
}

export function fmtDay(key, { weekday = false, year = true } = {}) {
  if (!key) return ''
  const d = fromKey(key)
  return `${weekday ? `${WEEKDAYS[d.getDay()]} ` : ''}${d.getDate()} ${MONTHS[d.getMonth()]}${year ? ` ${d.getFullYear()}` : ''}`
}

// "Mon 30 Nov – Sun 6 Dec 2026", or "28 Dec 2026 – 3 Jan 2027" across years.
export function fmtRange(range, { weekday = false } = {}) {
  if (range.from === range.to) return fmtDay(range.from, { weekday })
  const sameYear = range.from.slice(0, 4) === range.to.slice(0, 4)
  return `${fmtDay(range.from, { weekday, year: !sameYear })} – ${fmtDay(range.to, { weekday })}`
}

export const fmtDateTime = (value) => {
  const d = new Date(value)
  return `${fmtDay(toKey(d))}, ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function agoLabel(key) {
  const n = daysBetween(keyOf(key), todayKey())
  if (n === 0) return 'Today'
  if (n < 0) return `In ${-n} day${n === -1 ? '' : 's'}`
  return `${n} day${n === 1 ? '' : 's'} ago`
}

export function relTime(value) {
  const s = (Date.now() - new Date(value).getTime()) / 1000
  if (s < 45) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)}m ago`
  if (s < 86400) return `${Math.round(s / 3600)}h ago`
  return `${Math.round(s / 86400)}d ago`
}
