import { describe, expect, it } from 'vitest'
import {
  calendarEntries, defaults, filterCatalog, formatDeadline, formatTimestamp, getOrganizers, getStatus, isInProgress, localDay,
  opportunities, organizers, weekDays, type Opportunity,
} from './catalog'

const thursday = new Date('2026-11-26T19:00:00+05:30')
const fixture: Opportunity = {
  id: 'test-workshop', title: 'Test workshop', description: 'Test fixture', organizerIds: ['acm'],
  category: 'Tech & Gaming', type: 'Workshop', date: '2026-11-27', registration: 'open',
  signupUrl: 'https://example.com/register', deadline: '2026-11-27T15:00:00+05:30',
}

describe('campus discovery', () => {
  it('finds Workshop 4 by title and organizer', () => {
    const byTitle = filterCatalog(opportunities, { ...defaults, query: ' AI Buildathon  ' }, thursday)
    const workshop = byTitle.find(event => event.id === 'ai-buildathon-workshop-4')
    expect(workshop?.signupUrl).toBe('https://luma.com/f2b696om')
    expect(filterCatalog(opportunities, { ...defaults, query: 'OpenAI Student Collective' }, thursday)).toContain(workshop)
  })

  it('lists a co-hosted screening once in the archive and associates it with both hosts', () => {
    const archive = filterCatalog(opportunities, { ...defaults, period: 'archive', query: 'mean girls' }, thursday)
    expect(archive.map(event => event.id)).toEqual(['mean-girls-pink-screening'])
    expect(getOrganizers(archive[0]).map(group => group.id)).toEqual(['sunset-cinema', 'panache'])
    expect(filterCatalog(opportunities, defaults, thursday)).not.toContain(archive[0])
  })

  it('combines category, type and known or unknown eligibility', () => {
    const filters = { ...defaults, category: 'Tech & Gaming', type: 'Workshop', eligibility: 'Unknown' }
    expect(filterCatalog(opportunities, filters, thursday)).toHaveLength(2)
    expect(filterCatalog(opportunities, { ...filters, eligibility: 'Freshers' }, thursday)).toHaveLength(0)
    expect(filterCatalog(opportunities, { ...filters, type: 'Recruitment' }, thursday)).toHaveLength(0)
  })

  it('keeps past festival editions and demo records out of Open to Join', () => {
    const oldFestivalIds = ['bluemoon-8', 'uphoria-2024']
    const catalog = [...opportunities, { ...fixture, demo: true }]
    const feed = filterCatalog(catalog, { ...defaults, period: 'upcoming' }, thursday)
    expect(feed.map(item => item.id)).toEqual(['ai-buildathon-workshop-3', 'ai-buildathon-workshop-4'])
    const archive = filterCatalog(catalog, { ...defaults, period: 'archive', type: 'Festival' }, thursday)
    expect(archive.map(item => item.id)).toEqual(oldFestivalIds.reverse())
  })

  it('shows uncertain signup only outside the confirmed feed', () => {
    const pending = { ...fixture, registration: undefined }
    expect(getStatus(pending, thursday)).toBe('check')
    expect(filterCatalog([pending], defaults, thursday)).toHaveLength(0)
    expect(filterCatalog([pending], { ...defaults, period: 'upcoming', openOnly: false }, thursday)).toEqual([pending])
    expect(getStatus({ ...pending, signupUrl: undefined }, thursday)).toBe('unannounced')
  })

  it('changes registration at the exact deadline and lets cancellation take priority', () => {
    const before = new Date('2026-11-27T14:59:59.999+05:30')
    const cutoff = new Date('2026-11-27T15:00:00+05:30')
    expect(getStatus(fixture, before)).toBe('open')
    expect(getStatus(fixture, cutoff)).toBe('closed')
    expect(filterCatalog([fixture], defaults, cutoff)).toEqual([])
    expect(getStatus({ ...fixture, cancelled: true }, cutoff)).toBe('cancelled')
    expect(getStatus({ ...fixture, registration: 'walk-in', signupUrl: undefined, deadline: undefined }, before)).toBe('walk-in')
  })

  it('keeps a dated event in the archive once its end time has passed', () => {
    const event = { ...fixture, endsAt: '2026-11-27T17:00:00+05:30' }
    const end = new Date(event.endsAt)
    expect(getStatus(event, end)).toBe('past')
    expect(filterCatalog([event], { ...defaults, period: 'archive' }, end)).toEqual([event])
  })

  it('uses deadline day for recruitments and keeps calendar entry types distinct', () => {
    const later = { ...fixture, id: 'later', type: 'Recruitment' as const, deadline: '2026-11-30T12:00:00+05:30' }
    const recruitment = { ...fixture, type: 'Recruitment' as const, id: 'recruitment' }
    expect(filterCatalog([later, recruitment], defaults, thursday)).toEqual([recruitment])
    expect(calendarEntries([fixture, recruitment]).map(entry => entry.kind)).toEqual(['Event date', 'Signup deadline', 'Application deadline'])
    expect(getStatus(recruitment, new Date(recruitment.deadline!))).toBe('closed')
  })

  it('shows a date-only application deadline without inventing an hour', () => {
    const recruitment: Opportunity = { ...fixture, type: 'Recruitment', deadline: '2026-11-27' }
    expect(formatDeadline(recruitment.deadline!)).toBe('Fri, 27 Nov 2026')
    expect(calendarEntries([recruitment])[0].day).toBe('2026-11-27')
    expect(getStatus(recruitment, new Date('2026-11-27T23:59:59+05:30'))).toBe('open')
    expect(getStatus(recruitment, new Date('2026-11-28T00:00:00+05:30'))).toBe('closed')
  })

  it('marks an event happening now only within its announced hours', () => {
    const start = '2026-11-27T18:30:00+05:30'
    const end = '2026-11-27T21:30:00+05:30'
    const event = { ...fixture, startsAt: start, endsAt: end }
    expect(isInProgress(event, new Date(Date.parse(start) - 1))).toBe(false)
    expect(isInProgress(event, new Date(start))).toBe(true)
    expect(isInProgress(event, new Date(end))).toBe(false)
    expect(isInProgress({ ...event, cancelled: true }, new Date(start))).toBe(false)
  })

  it('uses the current day and Monday-start week in Kolkata', () => {
    const midnightIndia = new Date('2026-11-29T18:30:00Z')
    expect(localDay(midnightIndia)).toBe('2026-11-30')
    expect(weekDays(midnightIndia)[0]).toBe('2026-11-30')
    expect(formatTimestamp('2026-11-29T18:30:00Z')).toContain('30 Nov 2026')
  })

  it('uses unique IDs and valid organizer references', () => {
    expect(new Set(opportunities.map(event => event.id)).size).toBe(opportunities.length)
    expect(new Set(organizers.map(group => group.id)).size).toBe(organizers.length)
    for (const event of opportunities) expect(getOrganizers(event)).toHaveLength(new Set(event.organizerIds).size)
  })
})

