import { excerpt, extract, Problem, validate } from './events.mjs'

const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

function circularDate(text) {
  const match = text.split(/\r?\n/).slice(0, 15).join('\n')
    .match(/^\s*Date:\s*(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)\s+(\d{4})\s*$/im)
  if (!match) return
  const [, day, month, year] = match
  const index = months.indexOf(month.toLowerCase())
  if (index < 0) return
  const iso = `${year}-${String(index + 1).padStart(2, '0')}-${day.padStart(2, '0')}`
  if (Number.isFinite(Date.parse(iso)) && new Date(iso).toISOString().slice(0, 10) === iso) return iso
}

export async function announcementDrafts(env, announcement) {
  if (typeof announcement !== 'string' || !announcement.trim() || announcement.length > 6000) {
    throw new Problem('Paste a public announcement of up to 6,000 characters.')
  }
  const text = reviewExcerpt(announcement)
  if (!text) throw new Problem('Paste the public event details without private information or email headers.')
  const results = await extract(env, text, new Date().toISOString(), circularDate(text))
  const drafts = []
  let validationError
  for (const result of results.slice(0, 20)) {
    try { drafts.push(validate(result)) }
    catch (err) {
      if (!(err instanceof Problem)) throw err
      validationError ??= err.message
    }
  }
  if (!drafts.length) {
    throw new Problem(validationError || 'No dated event was found. Add the event date or recruitment deadline to the announcement and try again.', 422)
  }
  return drafts
}

export function reviewExcerpt(announcement) {
  const plainText = announcement.replace(/&(?:nbsp|#x0*a0|#0*160);|\u00a0/gi, ' ')
    .replace(/^\s*\*{1,3}(.*?)\*{1,3}[\t ]*$/gm, '$1').trim()
  return excerpt('', { contentType: 'text', content: plainText }).trim()
}

export function importMessage(count) {
  return count ? `${count} ${count === 1 ? 'draft added' : 'drafts added'} to the review queue.` :
    'These events already exist in the campus catalog or have been submitted for review.'
}
