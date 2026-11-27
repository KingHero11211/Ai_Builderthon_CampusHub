import opportunityData from './data/opportunities.json'
import organizerData from './data/organizers.json'
import seriesData from './data/series.json'

import taxonomy from './data/taxonomy.json'
export const { categories, types } = taxonomy
export type Category = typeof categories[number]
export type OpportunityType = typeof types[number]
export type Status = 'open' | 'walk-in' | 'check' | 'unannounced' | 'closed' | 'cancelled' | 'past'
export interface Opportunity {
  id: string
  title: string
  organizerIds: string[]
  category: Category
  type: OpportunityType
  description: string
  date?: string
  endDate?: string
  startsAt?: string
  endsAt?: string
  deadline?: string
  registration?: 'open' | 'walk-in' | 'check' | 'closed'
  signupUrl?: string
  sourceUrl?: string
  sourceReference?: string
  posterUrl?: string
  lastChecked?: string
  venue?: string
  eligibility?: string
  seriesId?: string
  cancelled?: boolean
  historical?: boolean
  demo?: boolean
}
export interface Organizer {
  id: string
  name: string
  category: Category
  kind: string
  description: string
  links: { label: string; url: string }[]
}
interface Series {
  id: string
  name: string
  unannounced?: string
  organizerId?: string
}
export const opportunities = (opportunityData as Opportunity[]).filter(event => !event.demo)
export const organizers = organizerData as Organizer[]
export const series: Series[] = seriesData
export const getOrganizer = (id: string) => organizers.find(organizer => organizer.id === id)
export const getOrganizers = (event: Opportunity) => event.organizerIds
  .map(getOrganizer)
  .filter((organizer): organizer is Organizer => Boolean(organizer))

export const timeZone = 'Asia/Kolkata'
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
const shortDate = new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'short' })
const fullDate = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const time = new Intl.DateTimeFormat('en-IN', { timeZone, hour: 'numeric', minute: '2-digit' })
export const localDay = (instant: Date | number) => dayFormat.format(instant)
const midnight = (day: string) => Date.parse(day + 'T00:00:00+05:30')
const dateValue = (value: string) => value.length === 10 ? midnight(value) : Date.parse(value)
export const offsetDay = (day: string, days: number) => localDay(midnight(day) + days * 86_400_000)
export const formatDay = (value: string, full = false) => (full ? fullDate : shortDate).format(dateValue(value))
export const formatTimestamp = (value: string) => formatDay(value, true) + ', ' + time.format(dateValue(value)) + ' IST'
export const formatDeadline = (value: string) => value.length === 10 ? formatDay(value, true) : formatTimestamp(value)
export const formatTime = (value: string) => time.format(dateValue(value)) + ' IST'
export const weekDays = (now: Date) => {
  const today = localDay(now)
  const weekday = new Date(today + 'T00:00:00Z').getUTCDay()
  const first = offsetDay(today, -((weekday + 6) % 7))
  return Array.from({ length: 7 }, (_, index) => offsetDay(first, index))
}

export const eventDay = (event: Opportunity) => event.startsAt ? localDay(Date.parse(event.startsAt)) : event.date
export const deadlineDay = (event: Opportunity) => event.deadline ? localDay(dateValue(event.deadline)) : undefined
const deadlineCutoff = (value: string) => value.length === 10 ? midnight(offsetDay(value, 1)) : Date.parse(value)
export const listingDay = (event: Opportunity) => event.type === 'Recruitment' ? deadlineDay(event) : eventDay(event)
export const lastEventDay = (event: Opportunity) => event.endsAt ? localDay(Date.parse(event.endsAt)) : event.endDate || eventDay(event)

export function isPast(event: Opportunity, now: Date) {
  if (event.historical) return true
  if (event.type === 'Recruitment') return Boolean(event.deadline && now.getTime() >= deadlineCutoff(event.deadline))
  if (event.endsAt) return now.getTime() >= Date.parse(event.endsAt)
  const lastDay = lastEventDay(event)
  return Boolean(lastDay && lastDay < localDay(now))
}

export function isInProgress(event: Opportunity, now: Date) {
  const current = now.getTime()
  return !event.cancelled && !event.historical && event.type !== 'Recruitment' &&
    Boolean(event.startsAt && event.endsAt && current >= Date.parse(event.startsAt) && current < Date.parse(event.endsAt))
}

export function getStatus(event: Opportunity, now: Date): Status {
  if (event.cancelled) return 'cancelled'
  if (isPast(event, now)) return event.type === 'Recruitment' ? 'closed' : 'past'
  if (event.deadline && now.getTime() >= deadlineCutoff(event.deadline)) return 'closed'
  if (event.registration === 'closed') return 'closed'
  if (event.registration === 'walk-in') return 'walk-in'
  if (event.signupUrl) return event.registration === 'open' ? 'open' : 'check'
  return 'unannounced'
}

export const statusLabels: Record<Status, string> = {
  open: 'Registration open',
  'walk-in': 'Walk-in welcome',
  check: 'Registration unverified',
  unannounced: 'Signup not announced',
  closed: 'Registration closed',
  cancelled: 'Cancelled',
  past: 'Past event',
}

export const isOpen = (event: Opportunity, now: Date) => {
  const status = getStatus(event, now)
  return status === 'open' || status === 'walk-in'
}
export const byDate = (a: Opportunity, b: Opportunity) => (listingDay(a) || '9999').localeCompare(listingDay(b) || '9999') ||
  (a.startsAt || a.deadline || '').localeCompare(b.startsAt || b.deadline || '')

export const interests = [
  { id: 'technology', label: 'Technology & AI', description: 'Coding, hardware, AI', match: /\b(ai|technology|coding|hackathon|buildathon|chatgpt|computer|robot|gdg)/i },
  { id: 'entrepreneurship', label: 'Entrepreneurship', description: 'Startups, finance, pitches', match: /\b(entrepreneur|startup|venture|pitch|finance|capital|incubat)/i },
  { id: 'culture', label: 'Cultural & Arts', description: 'Music, performance, fine arts', match: /\b(cultural|dance|music|theat|art gallery|festival|uphori|bluemo)/i },
  { id: 'sports', label: 'Sports & Fitness', description: 'Teams, tournaments, fitness', match: /\b(sport|fitness|football|cricket|badminton|basketball)/i },
  { id: 'research', label: 'Research & Innovation', description: 'Science, research, labs', match: /\b(research|innovation|lab|cosmology|astronomy|science)/i },
  { id: 'media', label: 'Media & Photography', description: 'Film, design, photography', match: /\b(cinema|movie|film|photograph|screening|journalism)/i },
  { id: 'gaming', label: 'Gaming & Esports', description: 'Arcades, esports, tournaments', match: /\b(gaming|esports|arcade|valorant|gamers)/i },
  { id: 'social', label: 'Social Impact', description: 'Volunteering, community, outreach', match: /\b(volunteer|outreach|social impact|blood drive|community service)/i },
]

export interface Filters {
  interest?: string
  query: string
  category: string
  type: string
  eligibility: string
  period: 'week' | 'upcoming' | 'archive'
  openOnly: boolean
}

export const defaults: Filters = { query: '', category: '', type: '', eligibility: '', period: 'week', openOnly: true }
export function filterCatalog(catalog: Opportunity[], filters: Filters, now: Date, scope: 'live' | 'demo' = 'live') {
  const week = weekDays(now)
  const words = filters.query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const interest = interests.find(item => item.id === filters.interest)
  const result = catalog.filter(event => {
    if (Boolean(event.demo) !== (scope === 'demo')) return false
    const past = isPast(event, now)
    if (past !== (filters.period === 'archive')) return false
    if (filters.period === 'week') {
      const day = listingDay(event)
      const last = event.type === 'Recruitment' ? day : lastEventDay(event)
      if (!day || !last || day > week[6] || last < week[0]) return false
    }
    if (filters.openOnly && filters.period !== 'archive' && !isOpen(event, now)) return false
    if (filters.category && event.category !== filters.category) return false
    if (filters.type && event.type !== filters.type) return false
    if (filters.eligibility && (event.eligibility || 'Unknown') !== filters.eligibility) return false
    const searchable = [event.title, ...getOrganizers(event).map(organizer => organizer.name)].join(' ').toLowerCase()
    return words.every(word => searchable.includes(word))
  })
  return filters.period === 'archive' ? result.sort((a, b) => {
    const aDay = listingDay(a)
    const bDay = listingDay(b)
    if (!aDay || !bDay) return Number(Boolean(bDay)) - Number(Boolean(aDay))
    return byDate(b, a)
  }) : result.sort(byDate)
}

export type CalendarEntry = { day: string; value: string; kind: 'Event date' | 'Application deadline' | 'Signup deadline'; event: Opportunity }
export function calendarEntries(catalog: Opportunity[]) {
  return catalog.flatMap((event): CalendarEntry[] => {
    if (event.demo) return []
    const day = eventDay(event)
    const deadline = deadlineDay(event)
    const entries: CalendarEntry[] = []
    if (day && event.type !== 'Recruitment') entries.push({ day, value: event.startsAt || day, kind: 'Event date', event })
    if (deadline && event.deadline) entries.push({
      day: deadline, value: event.deadline, kind: event.type === 'Recruitment' ? 'Application deadline' : 'Signup deadline', event,
    })
    return entries
  }).sort((a, b) => dateValue(a.value) - dateValue(b.value))
}

export function nextRefresh(now: Date) {
  const current = now.getTime()
  const boundaries = opportunities.flatMap(event => [
    event.deadline ? deadlineCutoff(event.deadline) : NaN,
    event.startsAt ? Date.parse(event.startsAt) : NaN,
    event.endsAt ? Date.parse(event.endsAt) : NaN,
  ]).filter(timestamp => timestamp > current)
  return Math.min(60_000, midnight(offsetDay(localDay(now), 1)) - current, ...boundaries.map(timestamp => timestamp - current))
}

