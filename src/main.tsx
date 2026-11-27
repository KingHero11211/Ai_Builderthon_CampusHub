import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Archive, CalendarDays, CalendarRange, ChevronDown, ChevronLeft, Clapperboard, Clock3, Compass,
  ExternalLink, GraduationCap, Link2, MapPin, Search, Ticket, UsersRound,
} from 'lucide-react'
import {
  byDate, calendarEntries, categories, defaults, eventDay, filterCatalog, formatDay, formatDeadline, formatTime,
  formatTimestamp, getOrganizer, getOrganizers, getStatus, isInProgress, isPast, listingDay, localDay, nextRefresh,
  opportunities, organizers, series, statusLabels, types, weekDays, type Filters, type Opportunity,
  type Organizer,
} from './catalog'
import { ReedHero } from './components/ui/ReedHero'
import demoData from './data/demo-opportunities.json'
import { ClubMarquee } from '@/components/ui/hero-3'
import { getClubImage } from './data/club-images'
import {CampusSync} from './CampusSync'
import './styles.css'

const CatalogContext = createContext(opportunities)

const demoClock = new Date('2026-11-27T18:45:00+05:30')
const demos = demoData as Opportunity[]
const discoverUpcoming = '/?period=upcoming'
const archivePath = '/archive/'
const eventPath = (event: Opportunity) => (event.demo ? '/demo/' : '/events/') + event.id + '/'
const organizerPath = (organizer: Organizer) => '/organizers/' + organizer.id + '/'
const clubImages = organizers.flatMap(({ id, name }) => {
  const src = getClubImage(id)
  return src ? [{ src, label: name }] : []
})
const external = { target: '_blank', rel: 'noopener noreferrer' }
const paths = [
  { href: '/', label: 'Discover', icon: Compass },
  { href: '/calendar/', label: 'Calendar', icon: CalendarDays },
  { href: '/organizers/', label: 'Clubs', icon: UsersRound },
  { href: archivePath, label: 'Archive', icon: Archive },
]
const graphicDate = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'Asia/Kolkata' })
const festivalPhoto = 'https://www.bennett.edu.in/wp-content/uploads/2024/05/Bennett-University-Cultural-Fest-Uphoria-2024-Unfolded-its-vibrant-canvas.jpg'
const vervePhoto = 'https://static.toiimg.com/thumb/imgsize-23456,msid-74415332,width-600,resizemode-4/74415332.jpg'
const eventPhotos: Record<string, string> = {
  'ai-buildathon-workshop-3': 'https://images.lumacdn.com/gallery-images/cz/d1f8ae12-e094-4599-96f1-ba941940b2a1.png',
  'ai-buildathon-workshop-4': 'https://images.lumacdn.com/gallery-images/k4/8619a182-5b6f-4d47-ac2a-e44d7586b3f3.png',
  'uphoria-2024': festivalPhoto,
}

function useScrollReveal(items?: readonly Opportunity[]) {
  const list = useRef<HTMLDivElement>(null)
  const revealed = useRef(new WeakSet<Element>())
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (motion.matches || !window.IntersectionObserver || !list.current) return
    const observer = new IntersectionObserver(entries => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue
        observer.unobserve(target)
        revealed.current.add(target)
        if (motion.matches) continue
        target.animate(
          [{ opacity: 0.45, transform: 'translateY(16px)' }, { opacity: 1, transform: 'translateY(0)' }],
          { duration: 480, easing: 'cubic-bezier(.22,.75,.26,1)' },
        )
      }
    }, { threshold: 0.15 })
    for (const item of list.current.children) {
      if (revealed.current.has(item)) continue
      if (item.getBoundingClientRect().top >= window.innerHeight) observer.observe(item)
      else revealed.current.add(item)
    }
    return () => observer.disconnect()
  }, [items])
  return list
}

function useCampusClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer: number
    function refresh() {
      const time = new Date()
      window.clearTimeout(timer)
      setNow(time)
      timer = window.setTimeout(refresh, nextRefresh(time))
    }
    timer = window.setTimeout(refresh, nextRefresh(new Date()))
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return now
}

function Brand() {
  return <a className="brand" href="/">
    <span className="brand-mark"><GraduationCap aria-hidden="true" /></span>
    <span>Bennett <strong>Campus Hub</strong></span>
  </a>
}

function Shell({ section, children }: { section: string; children: ReactNode }) {
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <header className="site-header">
      <div className="wrap header-inner">
        <Brand />
        <nav aria-label="Main navigation">{paths.map(({ href, label, icon: Icon }) =>
          <a key={href} href={href} aria-current={section === label ? 'page' : undefined}>
            <Icon size={17} aria-hidden="true" />{label}
          </a>)}</nav>
        <span className="campus-location"><MapPin size={15} aria-hidden="true" /> Greater Noida</span>
      </div>
    </header>
    <main id="main" className="wrap">{children}</main>
    <footer className="site-footer">
      <div className="wrap footer-inner">
        <a href="/campus-sync/">Campus Sync</a>
        <span className="footer-name">Bennett Campus Hub</span>
        <span>Campus opportunities in India Standard Time</span>
        <a href="https://www.bennett.edu.in/" {...external}>Bennett University <ExternalLink size={14} aria-hidden="true" /></a>
      </div>
    </footer>
  </>
}

function CampusWeek({ now }: { now: Date }) {
  const days = weekDays(now)
  const today = localDay(now)
  return <a className="week-strip" href="/calendar/" aria-label="Open the campus calendar">
    <span className="week-strip-title"><CalendarRange size={17} aria-hidden="true" /> Campus calendar <span>{formatDay(days[0])} – {formatDay(days[6])}</span></span>
    <span className="week-days">{days.map(day =>
      <span className={day === today ? 'week-day today' : 'week-day'} key={day} aria-current={day === today ? 'date' : undefined}>
        <span>{graphicDate.format(new Date(day + 'T12:00:00+05:30'))}</span>
        <b>{Number(day.slice(-2))}</b>
      </span>)}</span>
  </a>
}

function CampusFeature({ now }: { now: Date }) {
  const opportunities = useContext(CatalogContext)
  const upcoming = filterCatalog(opportunities, { ...defaults, period: 'upcoming', openOnly: false }, now)
    .filter(event => !event.cancelled && event.type !== 'Recruitment')
  const featured = upcoming.find(event => event.posterUrl) ?? upcoming[0]

  return featured ? <FeaturedEvent event={featured} now={now} /> : null
}

function FeaturedEvent({ event, now }: { event: Opportunity; now: Date }) {
  const date = dateRange(event)
  return <aside className="featured-event" aria-labelledby="featured-event-title">
    <div className="featured-copy">
      <p className="featured-label">Featured event</p>
      <h2 id="featured-event-title"><a href={eventPath(event)}>{event.title}</a></h2>
      <p className="featured-organizer">{getOrganizers(event).map(group => group.name).join(' · ')}</p>
      <ul className="featured-meta">
        {date && <li><CalendarDays size={16} aria-hidden="true" />{date}</li>}
        {event.venue && <li><MapPin size={16} aria-hidden="true" />{event.venue}</li>}
      </ul>
      <Status event={event} now={now} />
      <a className="button secondary" href={eventPath(event)}>View event</a>
    </div>
    {event.posterUrl && <a className="featured-poster" href={eventPath(event)} aria-label={`View ${event.title} event details`}>
      <img src={event.posterUrl} alt="" fetchPriority="high" />
    </a>}
  </aside>
}

function SearchField({ value, onChange, directory = false }: { value: string; onChange: (value: string) => void; directory?: boolean }) {
  return <label className="search">
    <Search size={21} aria-hidden="true" />
    <span className="sr-only">{directory ? 'Search organizers' : 'Search opportunities or organizers'}</span>
    <input type="search" value={value} onChange={event => onChange(event.target.value)}
      placeholder={directory ? 'Search clubs, chapters or initiatives' : 'Search events or organizers'} />
  </label>
}

function SelectFilter({ label, value, options, onChange }: { label: string; value: string; options: readonly string[]; onChange: (value: string) => void }) {
  return <label className="select-filter">
    <span className="sr-only">{label}</span>
    <select value={value} onChange={event => onChange(event.target.value)}>
      <option value="">{label}</option>
      {options.map(option => <option key={option}>{option}</option>)}
    </select>
    <ChevronDown size={16} aria-hidden="true" />
  </label>
}

function initialFilters(archive: boolean): Filters {
  const params = new URLSearchParams(window.location.search)
  const period = archive ? 'archive' : params.get('period') === 'upcoming' ? 'upcoming' : 'week'
  return {
    period, openOnly: period === 'week' ? params.get('open') !== '0' : params.get('open') === '1',
    query: params.get('q') || '', category: params.get('category') || '', type: params.get('type') || '',
    eligibility: params.get('eligibility') || '',
  }
}

function useFilters(archive: boolean) {
  const [filters, setFilters] = useState(() => initialFilters(archive))
  useEffect(() => {
    const params = new URLSearchParams()
    if (filters.query) params.set('q', filters.query)
    if (filters.category) params.set('category', filters.category)
    if (filters.type) params.set('type', filters.type)
    if (filters.eligibility) params.set('eligibility', filters.eligibility)
    if (filters.period === 'upcoming') params.set('period', 'upcoming')
    if (filters.period === 'upcoming' && filters.openOnly) params.set('open', '1')
    if (filters.period === 'week' && !filters.openOnly) params.set('open', '0')
    const query = params.toString()
    window.history.replaceState(null, '', window.location.pathname + (query ? '?' + query : '') + window.location.hash)
  }, [filters])
  return [filters, (patch: Partial<Filters>) => setFilters(current => ({ ...current, ...patch }))] as const
}

function Options({ filters, update, catalog: suppliedCatalog }: { filters: Filters; update: (value: Partial<Filters>) => void; catalog?: Opportunity[] }) {
  const liveCatalog = useContext(CatalogContext)
  const catalog = suppliedCatalog || liveCatalog
  const eligibility = [...new Set(catalog.flatMap(event => event.eligibility ? [event.eligibility] : []))]
  const narrowed = filters.query || filters.category || filters.type || filters.eligibility
  return <div className="filter-panel">
    <SearchField value={filters.query} onChange={query => update({ query })} />
    <div className="filter-line">
      <SelectFilter label="All categories" value={filters.category} options={categories} onChange={category => update({ category })} />
      <SelectFilter label="All types" value={filters.type} options={types} onChange={type => update({ type })} />
      <SelectFilter label="Any eligibility" value={filters.eligibility} options={[...eligibility, 'Unknown']} onChange={value => update({ eligibility: value })} />
      <button className="text-button clear-filter" disabled={!narrowed} onClick={() => update({ query: '', category: '', type: '', eligibility: '' })}>Clear filters</button>
    </div>
  </div>
}

function Status({ event, now, showInProgress = true }: { event: Opportunity; now: Date; showInProgress?: boolean }) {
  const status = getStatus(event, now)
  return <span className="status-group">
    {showInProgress && isInProgress(event, now) && <span className="status status-live"><span className="status-dot" aria-hidden="true" />Happening now</span>}
    <span className={'status status-' + status}><span className="status-dot" aria-hidden="true" />{statusLabels[status]}</span>
  </span>
}

function Action({ event, now }: { event: Opportunity; now: Date }) {
  const status = getStatus(event, now)
  if (event.signupUrl && (status === 'open' || status === 'check')) {
    return <a className={status === 'open' ? 'button primary' : 'button secondary'} href={event.signupUrl} {...(event.demo ? {} : external)}
      onClick={click => {
        // Recheck while handling the click, including when a suspended tab just regained focus.
        if (getStatus(event, event.demo ? demoClock : new Date()) !== status) click.preventDefault()
      }}>
      {status === 'open' ? 'Register' : 'Check registration'} <ExternalLink size={15} aria-hidden="true" />
    </a>
  }
  return status === 'walk-in' ? <span className="walk-in"><Ticket size={16} aria-hidden="true" /> Walk-in</span> : null
}

function DateTile({ day }: { day?: string }) {
  return <div className="date-tile" aria-hidden="true">{day ?
    <><span>{formatDay(day).split(' ').at(-1)}</span><strong>{Number(day.slice(-2))}</strong></> :
    <CalendarDays size={23} />}</div>
}

function dateRange(event: Opportunity) {
  const day = eventDay(event)
  if (!day) return ''
  if (event.startsAt) return formatTimestamp(event.startsAt) + (event.endsAt ? ' – ' + (localDay(Date.parse(event.endsAt)) === day ? formatTime(event.endsAt) : formatTimestamp(event.endsAt)) : '')
  return event.endDate ? formatDay(day) + ' – ' + formatDay(event.endDate, true) : formatDay(day, true)
}

function EventCard({ event, now }: { event: Opportunity; now: Date }) {
  const date = dateRange(event)
  const deadline = event.deadline
  return <article className="event-card">
    <DateTile day={listingDay(event)} />
    <div className="event-content">
      <div className="event-labels"><span className="type-label">{event.type}</span><Status event={event} now={now} /></div>
      <h3><a href={eventPath(event)}>{event.title}</a></h3>
      <p className="event-organizers">{getOrganizers(event).map(group => group.name).join(' · ')}</p>
      <ul className="event-meta">
        {date && event.type !== 'Recruitment' && <li><CalendarDays size={16} aria-hidden="true" /> {date}</li>}
        {event.venue && <li><MapPin size={16} aria-hidden="true" /> {event.venue}</li>}
        {event.eligibility && <li><UsersRound size={16} aria-hidden="true" /> {event.eligibility}</li>}
        {deadline && <li><Clock3 size={16} aria-hidden="true" /> {event.type === 'Recruitment' ? 'Apply by' : 'Sign up by'} {formatDeadline(deadline)}</li>}
      </ul>
    </div>
    <div className="event-actions">
      <Action event={event} now={now} />
      <a className="detail-link" href={eventPath(event)} aria-label={'View details for ' + event.title}>View details</a>
    </div>
  </article>
}

function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty"><CalendarDays size={26} aria-hidden="true" /><div><h3>{title}</h3>{children}</div></div>
}

function EventList({ events, now }: { events: Opportunity[]; now: Date }) {
  return <div className="event-list">{events.map(event => <EventCard key={event.id} event={event} now={now} />)}</div>
}

function CampusImage({ src, alt = '', className }: { src: string; alt?: string; className?: string }) {
  return <img className={className} src={src} alt={alt} loading="lazy" decoding="async"
    onError={event => { event.currentTarget.hidden = true }} />
}

function CampusHighlights() {
  const highlights = useScrollReveal()
  return <section className="campus-highlights" aria-labelledby="campus-highlights-title">
    <h2 id="campus-highlights-title">More from campus</h2>
    <div className="highlight-grid" ref={highlights}>
      <a className="highlight-card highlight-festival" href="/events/uphoria-2024/">
        <CampusImage src={festivalPhoto} />
        <div><span>From the archive</span><h3>Uphoria 2024</h3><p>Revisit Bennett’s cultural festival.</p></div>
      </a>
      <a className="highlight-card highlight-clubs" href="/organizers/verve/">
        <CampusImage src={vervePhoto} />
        <div><span>Club spotlight</span><h3>Verve</h3><p>Meet Bennett’s western dance society.</p></div>
      </a>
    </div>
  </section>
}

function CampusLinks({ now }: { now: Date }) {
  const opportunities = useContext(CatalogContext)
  const sunset = series.find(item => item.id === 'sunset-movie-nights')
  return <aside className="campus-links" aria-labelledby="around-campus">
    <h2 id="around-campus">Around campus</h2>
    {sunset?.unannounced && !opportunities.some(event => event.seriesId === sunset.id && !isPast(event, now) && !event.cancelled) &&
      <a href="/organizers/sunset-cinema/#series" className="campus-link">
        <span className="side-icon cinema"><Clapperboard size={20} aria-hidden="true" /></span>
        <span><strong>{sunset.name}</strong><small>{sunset.unannounced}</small></span>
      </a>}
    <a href="/organizers/" className="campus-link">
      <span className="side-icon"><UsersRound size={20} aria-hidden="true" /></span>
      <span><strong>Explore campus clubs</strong><small>Find clubs and student chapters</small></span>
    </a>
    <CampusWeek now={now} />
  </aside>
}

function Discovery({ now, archive = false }: { now: Date; archive?: boolean }) {
  const opportunities = useContext(CatalogContext)
  const [filters, update] = useFilters(archive)
  const items = filterCatalog(opportunities, filters, now)
  const filtered = Boolean(filters.query || filters.category || filters.type || filters.eligibility)
  const days = weekDays(now)
  return <>
    {archive ? <PageHeading title="Event archive">Explore past events, screenings and festival editions.</PageHeading> : <ReedHero />}
    <div className={archive ? 'archive-layout' : 'discover-layout'}>
      <section className="feed" id={archive ? undefined : 'opportunities'} aria-labelledby="feed-title" tabIndex={archive ? undefined : -1}>
        {!archive && <div className="home-feed-title"><h2 id="feed-title">{filters.period === 'week' ? 'This week on campus' : 'Upcoming opportunities'}</h2>
          <p>{filters.period === 'week' ? formatDay(days[0]) + ' – ' + formatDay(days[6]) + ' · IST' : 'All dates in India Standard Time'}</p>
        </div>}
        {!archive && <a className="demo-invite" href="/demo/">Try the prototype with sample listings <span aria-hidden="true">↗</span></a>}
        <Options filters={filters} update={update} />
        {!archive && <div className="feed-controls">
          <div className="segmented" aria-label="Date range">
            <button type="button" aria-pressed={filters.period === 'week'} onClick={() => update({ period: 'week', openOnly: true })}>This Week</button>
            <button type="button" aria-pressed={filters.period === 'upcoming'} onClick={() => update({ period: 'upcoming', openOnly: false })}>All Upcoming</button>
          </div>
          <label className="open-toggle"><input type="checkbox" checked={filters.openOnly} onChange={event => update({ openOnly: event.target.checked })} /> Open to Join</label>
        </div>}
        <div className="results-heading">
          {archive && <h2 id="feed-title">Past opportunities</h2>}
          <span role="status">{items.length} {items.length === 1 ? 'listing' : 'listings'}</span>
        </div>
        {items.length ? <EventList events={items} now={now} /> : <Empty title={filtered ? 'No matches for these filters' : filters.openOnly ? 'No confirmed open opportunities' : 'No listings in this view'}>
          {filtered ? <button className="text-button" onClick={() => update({ query: '', category: '', type: '', eligibility: '' })}>Clear filters</button> :
            <div className="empty-links">
              {!archive && filters.period === 'week' && <button className="text-button" onClick={() => update({ period: 'upcoming', openOnly: false })}>See all upcoming</button>}
              {!archive && filters.period === 'upcoming' && filters.openOnly && <button className="text-button" onClick={() => update({ openOnly: false })}>Show all registration statuses</button>}
              <a className="detail-link" href="/organizers/">Browse clubs</a>
            </div>}
        </Empty>}
      </section>
      {!archive && <div className="discovery-aside"><CampusFeature now={now} /><CampusLinks now={now} /></div>}
    </div>
    {!archive && <section className="home-club-strip marquee-hero" aria-label="Campus clubs"><ClubMarquee images={clubImages} /></section>}
    {!archive && <CampusHighlights />}
  </>
}

function PageHeading({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="page-heading"><h1>{title}</h1>{children && <p>{children}</p>}</div>
}

function Calendar({ now }: { now: Date }) {
  const opportunities = useContext(CatalogContext)
  const [period, setPeriod] = useState<'upcoming' | 'past'>('upcoming')
  const today = localDay(now)
  const entries = calendarEntries(opportunities).filter(entry => period === 'past' ? entry.day < today : entry.day >= today)
  const grouped = new Map<string, typeof entries>()
  for (const entry of entries) {
    const group = grouped.get(entry.day) || []
    group.push(entry)
    grouped.set(entry.day, group)
  }
  const days = Array.from(grouped)
  if (period === 'past') days.reverse()
  return <>
    <PageHeading title="Campus calendar">Event dates and application deadlines in India Standard Time.</PageHeading>
    <div className="segmented calendar-controls" aria-label="Calendar range">
      <button aria-pressed={period === 'upcoming'} onClick={() => setPeriod('upcoming')}>Upcoming</button>
      <button aria-pressed={period === 'past'} onClick={() => setPeriod('past')}>Past dates</button>
    </div>
    <div className="calendar-list">{days.length ? days.map(([day, group]) => <section className="calendar-day" key={day}>
      <h2><CalendarDays size={19} aria-hidden="true" /> {formatDay(day, true)}{day === today && <span>Today</span>}</h2>
      <div>{group.map(({ event, kind, value }) => <article className="calendar-row" key={event.id + kind}>
        <div className="calendar-row-copy">
          <span className={kind === 'Event date' ? 'calendar-kind' : 'calendar-kind deadline'}>{kind}</span>
          <h3><a href={eventPath(event)}>{event.title}</a></h3>
          <p>{[value.length > 10 ? formatTime(value) : '', ...getOrganizers(event).map(item => item.name)].filter(Boolean).join(' · ')}</p>
        </div>
        <Status event={event} now={now} showInProgress={kind === 'Event date'} />
      </article>)}</div>
    </section>) : <Empty title={period === 'past' ? 'No past dates' : 'No upcoming dates'}>
      <a className="detail-link" href={period === 'past' ? archivePath : '/organizers/'}>{period === 'past' ? 'Open the archive' : 'Browse clubs'}</a>
    </Empty>}</div>
    {period === 'past' && <p className="calendar-note"><a className="detail-link" href={archivePath}>See all past opportunities in the archive</a></p>}
  </>
}

function Organizers() {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const term = query.trim().toLowerCase()
  const matches = organizers.filter(group => (!category || group.category === category) &&
    [group.name, group.kind, group.category, group.description].join(' ').toLowerCase().includes(term))
  return <>
    <PageHeading title="Clubs & organizers">Find the clubs, student chapters and initiatives behind campus events.</PageHeading>
    <div className="filter-panel directory-filters"><SearchField value={query} onChange={setQuery} directory />
      <SelectFilter label="All categories" value={category} options={categories} onChange={setCategory} />
      {(term || category) && <button className="text-button" onClick={() => { setQuery(''); setCategory('') }}>Clear filters</button>}
    </div>
    <p className="directory-count" role="status">{matches.length} {matches.length === 1 ? 'organizer' : 'organizers'}</p>
    {matches.length ? categories.map(category => {
      const group = matches.filter(item => item.category === category)
      return group.length > 0 && <section className="directory-section" key={category}>
        <h2>{category}</h2>
        <div className="directory-grid">{group.map(item => {
          const image = getClubImage(item.id)
          return <a className="directory-card" key={item.id} href={organizerPath(item)}>
            <span className="directory-mark" aria-hidden="true">
              {item.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('')}
              {image && <CampusImage src={image} />}
            </span>
            <div><h3>{item.name}</h3><p>{item.kind}</p></div>
          </a>
        })}</div>
      </section>
    }) : <Empty title="No matching organizers"><p>Try a club name, chapter name or a different category.</p></Empty>}
  </>
}

function Back({ href, children }: { href: string; children: ReactNode }) {
  return <a className="back-link" href={href}><ChevronLeft size={17} aria-hidden="true" />{children}</a>
}

function OrganizerPage({ organizer, now }: { organizer: Organizer; now: Date }) {
  const opportunities = useContext(CatalogContext)
  const clubImage = getClubImage(organizer.id)
  const items = opportunities.filter(event => event.organizerIds.includes(organizer.id))
  const active = items.filter(event => !isPast(event, now)).sort(byDate)
  const past = filterCatalog(items, { ...defaults, period: 'archive' }, now)
  const organizerSeries = series.filter(item => item.organizerId === organizer.id || items.some(event => event.seriesId === item.id))
  return <div className="interior">
    <Back href="/organizers/">All clubs & organizers</Back>
    <PageHeading title={organizer.name}>{organizer.description}</PageHeading>
    {clubImage && <CampusImage src={clubImage} alt={organizer.name + ' club artwork'} className="club-cover" />}
    <div className="organizer-links">{organizer.links.map(link =>
      <a key={link.url} href={link.url} className="button secondary" {...external}>{link.label} <ExternalLink size={15} aria-hidden="true" /></a>)}</div>
    {organizerSeries.length > 0 && <section className="interior-section" id="series">
      <h2>Series</h2>
      {organizerSeries.map(item => <div className="series-note" key={item.id}>
        <h3>{item.name}</h3>
        {item.unannounced && !active.some(event => event.seriesId === item.id && !event.cancelled) && <p>{item.unannounced}</p>}
        {items.filter(event => event.seriesId === item.id).sort(byDate).map(event =>
          <a key={event.id} className="detail-link" href={eventPath(event)}>{event.title}</a>)}
      </div>)}
    </section>}
    {([
      ['Upcoming events', active.filter(event => event.type !== 'Recruitment'), 'No upcoming events listed.'],
      ['Recruitments', active.filter(event => event.type === 'Recruitment'), 'No current recruitments listed.'],
      ['Past opportunities', past, 'No past opportunities listed.'],
    ] as const).map(([title, events, empty]) => <section className="interior-section" key={title}>
      <h2>{title}</h2>{events.length ? <EventList events={events} now={now} /> : <p className="muted">{empty}</p>}
    </section>)}
  </div>
}

function EventPage({ event, now }: { event: Opportunity; now: Date }) {
  const opportunities = useContext(CatalogContext)
  const [share, setShare] = useState('')
  const group = getOrganizers(event)
  const parent = series.find(item => item.id === event.seriesId)
  const other = parent ? opportunities.filter(item => item.id !== event.id && item.seriesId === parent.id).sort(byDate) : []
  const past = isPast(event, now)
  const date = dateRange(event)
  const facts = [
    [event.type === 'Recruitment' ? '' : 'Event date', event.type === 'Recruitment' ? '' : date],
    ['Venue or format', event.venue],
    ['Eligibility', event.eligibility],
    ['Announcement', event.sourceReference],
    [event.type === 'Recruitment' ? 'Application deadline' : 'Signup deadline', event.deadline && formatDeadline(event.deadline)],
    ['Last checked', event.lastChecked && formatDay(event.lastChecked, true)],
  ].filter(([label, value]) => label && value)
  return <div className="interior">
    <Back href={event.demo ? "/demo/" : past ? archivePath : discoverUpcoming}>{event.demo ? "Sample opportunities" : past ? 'Event archive' : 'Discover opportunities'}</Back>
    {event.demo && <p className="demo-note">Prototype demo · Fictional listing</p>}
    <div className="event-detail-heading">
      <div className="event-labels"><span className="type-label">{event.type}</span><Status event={event} now={now} /></div>
      <PageHeading title={event.title}>{group.map((organizer, index) => <span key={organizer.id}>
        {index > 0 && ' · '}<a className="detail-link" href={organizerPath(organizer)}>{organizer.name}</a>
      </span>)}</PageHeading>
    </div>
    <div className="detail-layout">
      <section className="detail-body"><h2>About this opportunity</h2><p>{event.description}</p>
        {eventPhotos[event.id] && <CampusImage src={eventPhotos[event.id]} alt={event.title + ' cover image'} className="event-cover" />}
        {event.posterUrl && <a className="event-poster" href={event.posterUrl} {...external}>
          <CampusImage src={event.posterUrl} alt={event.title + ' event poster (opens full size in a new tab)'} />
        </a>}
        {parent && <div className="series-note detail-series">
          <h3>{parent.name}</h3>
          {parent.unannounced && !opportunities.some(item => item.seriesId === parent.id && !item.cancelled && !isPast(item, now)) && <p>{parent.unannounced}</p>}
          {other.map(item => <a key={item.id} className="detail-link" href={eventPath(item)}>{item.title}</a>)}
        </div>}
      </section>
      <aside className="detail-facts" aria-label="Listing information">
        {facts.length > 0 && <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
        <div className="detail-actions">
          <Action event={event} now={now} />
          {event.sourceUrl && <a href={event.sourceUrl} {...external} className="button secondary">View source <ExternalLink size={15} aria-hidden="true" /></a>}
          <button className="button secondary" onClick={async () => {
            try { await navigator.clipboard.writeText(window.location.href); setShare('Link copied') }
            catch { setShare('Copy the link from your address bar') }
          }}><Link2 size={16} aria-hidden="true" /> Copy link</button>
        </div>
        {share && <p className="share-message" role="status">{share}</p>}
      </aside>
    </div>
  </div>
}

function Demo({ id }: { id?: string }) {
  const [filters, setFilters] = useState<Filters>({ ...defaults, period: 'upcoming', openOnly: false })
  const [submitted, setSubmitted] = useState(false)
  const update = (patch: Partial<Filters>) => setFilters(previous => ({...previous, ...patch}))
  const event = demos.find(item => item.id === id)
  if (id && !event) return <PageHeading title="Sample listing unavailable"><a href="/demo/">Browse demo listings</a></PageHeading>
  if (event) {
    const status = getStatus(event, demoClock)
    if (new URLSearchParams(location.search).has('signup') && (status === 'open' || status === 'check')) {
      return <section className="demo-form"><Back href={eventPath(event)}>Sample event details</Back>
        <p className="demo-note">Prototype demo · Example organizer page</p>
        <PageHeading title={event.title}>{event.eligibility} · {event.venue}</PageHeading>
        {status === 'check' ? <p>Seat availability is awaiting organizer confirmation.</p> : submitted ?
          <p role="status">Demo signup complete. You’ve reached the end of the sample registration.</p> :
          <form onSubmit={e=>{e.preventDefault(); setSubmitted(true)}}>
            <label><input type="checkbox" required /> I meet the listed eligibility.</label>
            <button className="button primary" type="submit">Complete demo signup</button>
          </form>}
        <a className="detail-link" href="/demo/">Back to sample listings</a>
      </section>
    }
    return <EventPage event={event} now={demoClock} />
  }
  const events = filterCatalog(demos, filters, demoClock, 'demo')
  return <section className="demo-board"><Back href="/#opportunities">Live campus opportunities</Back>
    <p className="demo-note">Prototype demo · 27 November 2026, 6:45 PM IST</p>
    <PageHeading title="Sample opportunities">Try finding an audition and following it through to signup. These six fictional listings share a fixed campus week.</PageHeading>
    <Options filters={filters} update={update} catalog={demos} />
    <div className="feed-controls"><div className="segmented" aria-label="Demo date range">
      {(['week','upcoming','archive'] as const).map((period,i)=><button key={period} aria-pressed={filters.period===period}
        onClick={()=>update({period})}>{['This Week','All Upcoming','Past'][i]}</button>)}</div>
      {filters.period!=='archive' && <label className="open-toggle"><input type="checkbox" checked={filters.openOnly} onChange={e=>update({openOnly:e.target.checked})}/>Open to Join</label>}
    </div>
    <p className="demo-count" role="status">{events.length} sample {events.length===1?'listing':'listings'}</p>
    {events.length ? <EventList events={events} now={demoClock}/> : <Empty title="No sample listings match"><button className="text-button" onClick={()=>setFilters({...defaults,period:'upcoming',openOnly:false})}>Reset demo filters</button></Empty>}
  </section>
}

function App() {
  const now = useCampusClock()
  const [section, id] = window.location.pathname.split('/').filter(Boolean)
  const [published,setPublished] = useState<Opportunity[]>([])
  const [feedState,setFeedState] = useState('loading')
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/events', {signal: controller.signal}).then(async res => {
      if (!res.ok) throw Error()
      const rows = await res.json()
      if (!Array.isArray(rows)) throw Error()
      setPublished(rows)
      setFeedState('ready')
    }).catch(() => { if (!controller.signal.aborted) setFeedState('offline') })
    return () => controller.abort()
  }, [])
  const catalog = [...opportunities, ...published]
  const event = section === 'events' ? catalog.find(item => item.id === id) : undefined
  const organizer = section === 'organizers' && id ? getOrganizer(id) : undefined
  const isArchive = section === 'archive' || Boolean(event && isPast(event, now))
  const title = event?.title || organizer?.name || ({ 'campus-sync': 'Campus Sync', demo: 'Prototype demo', calendar: 'Campus calendar', organizers: 'Clubs & organizers', archive: 'Event archive' }[section] ?? '')
  useEffect(() => {
    document.title = title ? title + ' · Bennett Campus Hub' : 'Bennett Campus Hub'
  }, [title])
  return <CatalogContext.Provider value={catalog}><Shell section={section === 'campus-sync' ? 'Campus Sync' : section === 'organizers' ? 'Clubs' : section === 'calendar' ? 'Calendar' : isArchive ? 'Archive' : 'Discover'}>
    {section === undefined ? <Discovery now={now} /> :
      section === 'campus-sync' ? <CampusSync/> :
      section === 'demo' ? <Demo id={id}/> :
      section === 'archive' ? <Discovery archive now={now} /> :
      section === 'calendar' ? <Calendar now={now} /> :
      section === 'organizers' && !id ? <Organizers /> :
      organizer ? <OrganizerPage organizer={organizer} now={now} /> :
      event ? <EventPage event={event} now={now} /> :
      section === 'events' && id?.startsWith('sync-') && feedState !== 'ready' ? <p role="status">{feedState === 'loading' ? 'Loading event…' : 'The event service is unavailable. Please refresh to retry.'}</p> :
      <><PageHeading title="Page not found">Try Discover or search the club directory.</PageHeading>
        <a className="button primary" href="/">Open Discover</a></>}
  </Shell></CatalogContext.Provider>
}

createRoot(document.getElementById('root')!).render(<App />)



