import { randomBytes, createHash, timingSafeEqual } from 'node:crypto'
import { service, scope } from './sync.mjs'
import { Problem, providerSettings, queue } from './events.mjs'
import { announcementDrafts, importMessage, reviewExcerpt } from './ingest.mjs'

import { answerCampusQuestion, createChatLimit, validateQuestion } from './chat.mjs'

export function createApi(env=process.env) {
  const origin=new URL(env.SYNC_ORIGIN || 'http://localhost:5173').origin
  const secure=origin.startsWith('https:')
  if(!secure && !['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname)) throw Error('Campus Sync requires HTTPS outside localhost.')
  const redirect=origin+'/api/sync/callback'
  const app=service(env)
  const limitChat = createChatLimit()
  const sessions=new Map(), failures=new Map()
  const nonce=()=>randomBytes(32).toString('base64url')
  const hash=value=>createHash('sha256').update(value).digest()
  const timer=setInterval(()=>{
    for(const [id,s] of sessions) if(s.expires<Date.now()) sessions.delete(id)
    for(const [id,s] of failures) if(s.until<Date.now()) failures.delete(id)
  },60000).unref()
  const poll=setInterval(()=>void app.sync(),Math.max(1,Number(env.SYNC_INTERVAL_MINUTES)||15)*60000).unref()
  const cookie=(id,seconds)=>'campus_admin='+id+'; HttpOnly; SameSite=Lax; Path=/api/sync; Max-Age='+seconds+(secure?'; Secure':'')
  async function middleware(req,res,next) {
    let url
    try { url=new URL(req.url,'http://localhost') }
    catch { res.writeHead(400); res.end(); return }
    const path=url.pathname
    if(!path.startsWith('/api/')) return next()
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    const json=(data,code=200)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(data))}
    const sid=req.headers.cookie?.match(/(?:^|;\s*)campus_admin=([A-Za-z0-9_-]+)/)?.[1]
    const session=sessions.get(sid)
    const admin=session && session.expires>Date.now()
    const bounce=(message='')=>{res.writeHead(303,{Location:'/campus-sync/'+(message?'?notice='+encodeURIComponent(message):'')});res.end()}
    try {
      if(req.method==='GET') {
        if(path==='/api/events') return json(app.list('approved'))
        if(path==='/api/sync/status') return json(admin ? {admin:true,...app.status(),outlookAvailable:true,importReady:providerSettings(env).length>0,pending:app.list('pending')} : {admin:false,loginConfigured:(env.SYNC_ADMIN_KEY||'').length>=32})
        if(path==='/api/sync/callback'){
          if(!admin) return bounce('Your admin session expired. Sign in and reconnect.')
          const flow=session.flow
          delete session.flow
          if(!flow || flow.until<Date.now() || url.searchParams.get('state')!==flow.state) return bounce('Connection request expired. Start a new Outlook connection.')
          if(url.searchParams.has('error')) return bounce('Microsoft did not grant access. Retry consent or ask your university administrator to approve the app.')
          try {await app.connect(url.searchParams.get('code')||'',flow.verifier,redirect,flow.days)}
          catch(err){return bounce(err instanceof Problem ? err.message : 'Microsoft connection failed. Try again.')}
          return bounce('Outlook connected. Initial synchronization started.')
        }
      }
      if(req.method!=='POST' || (path!=='/api/chat' && !path.startsWith('/api/sync/'))) throw new Problem('Unknown request.',404)
      if(req.headers.origin!==origin || req.headers['content-type']?.split(';')[0]!=='application/json') throw new Problem('Invalid request origin or content type.',403)
      let body='',size=0
      for await(const chunk of req){size+=chunk.length;if(size>12000)throw new Problem('Request too large.',413);body+=chunk}
      let input
      try{input=JSON.parse(body)}catch{throw new Problem('Invalid request.')}
      if(!input || typeof input!=='object') throw new Problem('Invalid request.')
      if(path==='/api/chat') {
        const question = validateQuestion(input.question)
        limitChat(req.socket?.remoteAddress)
        return json(await answerCampusQuestion(env,question,app.list('approved')))
      }
      if(path==='/api/sync/login') {
        const ip=req.socket.remoteAddress
        let attempt=failures.get(ip)
        if(!attempt || attempt.until<Date.now()) failures.set(ip,attempt={count:0,until:Date.now()+600000})
        if(attempt.count>=8) throw new Problem('Too many attempts. Retry in ten minutes.',429)
        if((env.SYNC_ADMIN_KEY||'').length<32) throw new Problem('Configure an administrator access key on the server.',503)
        if(typeof input.key!=='string' || !timingSafeEqual(hash(env.SYNC_ADMIN_KEY),hash(input.key))) {attempt.count++;throw new Problem('Invalid administrator access key.',401)}
        failures.delete(ip)
        const id=nonce();sessions.delete(sid);sessions.set(id,{expires:Date.now()+8*3600000})
        res.setHeader('Set-Cookie',cookie(id,8*3600));return json({ok:true})
      }
      if(!admin) throw new Problem('Your admin session expired. Sign in again.',401)
      switch(path){
        case '/api/sync/import': {
          const drafts = await announcementDrafts(env, input.announcement)
          const privateExcerpt = reviewExcerpt(input.announcement)
          const count = drafts.reduce((total, draft) => total + Number(queue(app.db, {...draft, reviewExcerpt:privateExcerpt}) || 0), 0)
          return json({message:importMessage(count), count})
        }
        case '/api/sync/logout': sessions.delete(sid);res.setHeader('Set-Cookie',cookie('',0));break
        case '/api/sync/connect': {
          if(!app.ready) throw new Problem('Complete the server configuration before connecting Outlook.',503)
          if(app.status().connected) throw new Problem('Disconnect the current mailbox first.',409)
          const days=Number(input.days)
          if(!Number.isInteger(days)||days<1||days>365) throw new Problem('Choose between 1 and 365 days.')
          const verifier=nonce(),state=nonce()
          session.flow={verifier,state,days,until:Date.now()+600000}
          const params=new URLSearchParams({response_type:'code',response_mode:'query',client_id:env.ENTRA_CLIENT_ID,redirect_uri:redirect,scope,state,code_challenge:hash(verifier).toString('base64url'),code_challenge_method:'S256',prompt:'select_account'})
          return json({url:app.authority+'authorize?'+params})
        }
        case '/api/sync/run':
          if(!app.status().connected || !app.ready) throw new Problem('Connect and configure Outlook first.',409)
          void app.sync();break
        case '/api/sync/disconnect':app.disconnect();break
        case '/api/sync/review':
          app.review(input.id,input.decision,input.event)
          return json({ok:true, ...(input.decision==='approve' ? {eventId:input.id} : {})})
        default:throw new Problem('Unknown request.',404)
      }
      json({ok:true})
    } catch(err){json({error:err instanceof Problem ? err.message : 'Campus Sync could not complete this request.'},err instanceof Problem ? err.status : 500)}
  }
  return {middleware,close(){clearInterval(timer);clearInterval(poll);if(!app.status().running)app.db.close()}}
}
