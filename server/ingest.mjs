import { excerpt, extract, Problem, validate } from './events.mjs'

export async function announcementDrafts(env, announcement) {
  if (typeof announcement !== 'string' || !announcement.trim() || announcement.length > 6000) {
    throw new Problem('Paste a public announcement of up to 6,000 characters.')
  }
  const text = excerpt('', { contentType: 'text', content: announcement.trim() }).trim()
  if (!text) throw new Problem('Paste the public event details without private information or email headers.')
  const results = await extract(env, text, new Date().toISOString())
  const drafts = []
  for (const result of results.slice(0, 20)) {
    try { drafts.push(validate(result)) }
    catch (err) { if (!(err instanceof Problem)) throw err }
  }
  return drafts
}

export function importMessage(count) {
  return count ? `${count} ${count === 1 ? 'draft added' : 'drafts added'} to the review queue.` :
    'No new drafts. Check that the announcement includes a full event date or recruitment deadline and is not already listed.'
}
