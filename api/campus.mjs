import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { eventKey, Problem, providerSettings, seedKeys, reviewedEvent } from '../server/events.mjs'
import { announcementDrafts, importMessage, reviewExcerpt } from '../server/ingest.mjs'

import { answerCampusQuestion, createChatLimit, validateQuestion } from '../server/chat.mjs'

const limitChat = createChatLimit()
const ttl = 8 * 60 * 60
const cookieName = '__Host-campus_admin'
const hash = value => createHash('sha256').update(value).digest()
const equal = (a,b) => timingSafeEqual(hash(a),hash(b))
const sign = (data,key) => createHmac('sha256',key).update(data).digest('base64url')

export default async function handler(req,res) {
  const env = process.env
  const key = env.SYNC_ADMIN_KEY || ''
  const databaseReady = Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY)
  const ready = key.length >= 32 && databaseReady
  const {action} = req.query
  res.setHeader('Cache-Control','no-store')
  const json = (status,value) => res.status(status).json(value)
  const cookie = (value,maxAge) => res.setHeader('Set-Cookie',
    `${cookieName}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`)
  const value = req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1)
  const [expiry,nonce,signature] = (value || '').split('.')
  const admin = ready && signature && Number(expiry)>Date.now() && equal(signature,sign(expiry+'.'+nonce,key))

  async function records(query, {method='GET',body,prefer}={}) {
    const apiKey = env.SUPABASE_SERVICE_ROLE_KEY
    const headers = {apikey:apiKey,'content-type':'application/json'}
    if (!apiKey.startsWith('sb_secret_')) headers.authorization = 'Bearer '+apiKey
    if (prefer) headers.prefer = prefer
    const url = new URL('/rest/v1/campus_sync_events',env.SUPABASE_URL)
    if (url.protocol !== 'https:') throw new Problem('The event database requires HTTPS.',503)
    url.search = new URLSearchParams(query)
    const response = await fetch(url,{method,headers,body:JSON.stringify(body),signal:AbortSignal.timeout(10000),redirect:'error'})
    if (response.status===409) throw new Problem('An event with this title and date already exists.',409)
    if (!response.ok) throw new Problem('Event database unavailable. Check the connection and run the Campus Sync SQL migration.',503)
    return response.json()
  }
  const list = async status => (await records({status:'eq.'+status,select:'id,data',order:'created_at.desc'}))
    .map(({id,data:{reviewExcerpt, ...data}})=>({...data,id:'sync-'+id,...(status==='pending' && reviewExcerpt ? {reviewExcerpt} : {})}))

  try {
    if (req.method==='GET' && action==='events') return json(200,databaseReady ? await list('approved') : [])
    if (req.method==='GET' && action==='status') {
      if (!admin) return json(200,{admin:false,loginConfigured:ready,setupIssue:ready ? undefined : 'Connect the event database and set the server admin key to enable sign-in.'})
      return json(200,{admin:true,importReady:providerSettings(env).length>0,pending:await list('pending')})
    }
    const origin = env.SYNC_ORIGIN || ('https://'+env.VERCEL_PROJECT_PRODUCTION_URL)
    if (req.method!=='POST' || req.headers.origin!==origin || req.headers['content-type']?.split(';')[0]!=='application/json') {
      throw new Problem('Invalid request.',403)
    }
    const input = req.body
    if (!input || typeof input!=='object' || Buffer.byteLength(JSON.stringify(input))>24000) throw new Problem('Invalid request body.')
    if (action==='chat') {
      const question = validateQuestion(input.question)
      const address = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress
      limitChat(address)
      return json(200,await answerCampusQuestion(env,question,databaseReady ? await list('approved') : []))
    }
    if (action==='login') {
      if (!ready) throw new Problem('Administrator sign-in is unavailable.',503)
      if (typeof input.key!=='string' || !equal(input.key,key)) throw new Problem('Invalid administrator access key.',401)
      const data = `${Date.now()+ttl*1000}.${randomBytes(24).toString('base64url')}`
      cookie(data+'.'+sign(data,key),ttl)
      return json(200,{ok:true})
    }
    if (!admin) throw new Problem('Sign in as an administrator.',401)
    if (action==='logout') {
      cookie('',0)
      return json(200,{ok:true})
    }
    if (action==='import') {
      const drafts = await announcementDrafts(env,input.announcement)
      const unique = new Map()
      const privateExcerpt = reviewExcerpt(input.announcement)
      for (const data of drafts) {
        const identity = eventKey(data)
        if (!seedKeys.has(identity)) unique.set(identity,{identity,data:{...data,reviewExcerpt:privateExcerpt}})
      }
      const rows = unique.size ? await records({on_conflict:'identity'},{method:'POST',body:[...unique.values()],prefer:'resolution=ignore-duplicates,return=representation'}) : []
      return json(200,{message:importMessage(rows.length), count:rows.length})
    }
    if (action==='review') {
      if (!/^sync-[a-f0-9-]{36}$/i.test(input.id) || !['approve','reject'].includes(input.decision)) throw new Problem('Invalid review request.')
      const approve = input.decision==='approve'
      const data = approve ? reviewedEvent(input.event) : undefined
      const identity = data && eventKey(data)
      if (seedKeys.has(identity)) throw new Problem('This event already exists in the campus catalog.',409)
      const rows = await records({id:'eq.'+input.id.slice(5),status:'eq.pending'},{method:'PATCH',body:{status:approve?'approved':'rejected',data,identity},prefer:'return=representation'})
      if (!rows.length) throw new Problem('This draft is no longer pending.',409)
      return json(200,{ok:true, ...(approve ? {eventId:input.id} : {})})
    }
    throw new Problem('Unknown request.',404)
  } catch (err) {
    return json(err instanceof Problem ? err.status : 500,{error:err instanceof Problem ? err.message : 'Campus Sync could not complete this request.'})
  }
}
