import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { createCipheriv,createDecipheriv,randomBytes } from 'node:crypto'
import { digest, excerpt, extract, Problem, queue, relevant, validate } from './events.mjs'

const graph = 'https://graph.microsoft.com/v1.0'
export const scope = 'https://graph.microsoft.com/Mail.Read offline_access'
export function service(env) {
  const file = env.SYNC_DB || resolve('.campus-sync/campus.sqlite')
  if (file !== ':memory:') mkdirSync(dirname(file),{recursive:true,mode:0o700})
  const db = new DatabaseSync(file)
  db.exec("PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS mailbox(id INTEGER PRIMARY KEY CHECK(id=1), token TEXT, cursor TEXT, days INTEGER, synced TEXT, issue TEXT); CREATE TABLE IF NOT EXISTS seen(id TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,identity TEXT UNIQUE,status TEXT,data TEXT);")
  const row = () => db.prepare('SELECT * FROM mailbox WHERE id=1').get()
  const senders = (env.SYNC_SENDERS || '').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean)
  const secret = Buffer.from(env.SYNC_TOKEN_KEY || '', 'base64')
  const tenantOK = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(env.ENTRA_TENANT_ID || '')
  const ready = Boolean(tenantOK && env.ENTRA_CLIENT_ID && env.ENTRA_CLIENT_SECRET && secret.length===32 && env.AI_API_KEY && senders.length && ['groq','gemini'].includes(env.AI_PROVIDER || 'groq'))
  const authority = 'https://login.microsoftonline.com/'+env.ENTRA_TENANT_ID+'/oauth2/v2.0/'
  let running=false
  let access, expires=0
  function seal(text) {
    const iv = randomBytes(12), cipher=createCipheriv('aes-256-gcm',secret,iv)
    const encrypted=Buffer.concat([cipher.update(text,'utf8'),cipher.final()])
    return [iv,cipher.getAuthTag(),encrypted].map(x=>x.toString('base64')).join('.')
  }
  function unseal(value) {
    const [iv,tag,text]=value.split('.').map(x=>Buffer.from(x,'base64'))
    const cipher=createDecipheriv('aes-256-gcm',secret,iv)
    cipher.setAuthTag(tag)
    return Buffer.concat([cipher.update(text),cipher.final()]).toString('utf8')
  }
  async function tokens(params) {
    const res=await fetch(authority+'token',{method:'POST',body:new URLSearchParams({...params,scope,client_id:env.ENTRA_CLIENT_ID,client_secret:env.ENTRA_CLIENT_SECRET}),signal:AbortSignal.timeout(25000)})
    const data=await res.json()
    if (!res.ok || !data.access_token) throw new Problem(data.error==='invalid_grant' ? 'Mailbox authorization expired. Disconnect and reconnect Outlook.' : 'Microsoft denied authorization. Check app registration and university administrator consent.',403)
    if (!data.scope?.split(' ').some(x=>x.toLowerCase().split('/').pop()==='mail.read')) throw new Problem('Read-only mail permission was not granted.',403)
    access=data.access_token
    expires=Date.now()+(Number(data.expires_in)-60)*1000
    return data
  }
  async function get(url) {
    if (!url.startsWith(graph+'/')) throw new Problem('Microsoft returned an unexpected continuation URL.',502)
    if (!access || Date.now()>=expires) {
      const data=await tokens({grant_type:'refresh_token',refresh_token:unseal(row().token)})
      if (data.refresh_token) db.prepare('UPDATE mailbox SET token=?').run(seal(data.refresh_token))
    }
    const res=await fetch(url,{headers:{authorization:'Bearer '+access,Prefer:'outlook.body-content-type="text", IdType="ImmutableId", odata.maxpagesize=25'},redirect:'error',signal:AbortSignal.timeout(30000)})
    if (!res.ok) {
      if(res.status===401) expires=0
      throw new Problem(({401:'Microsoft session expired. Retry sync or reconnect Outlook.',403:'University policy blocked mailbox access. Contact your Microsoft 365 administrator.',410:'The saved Outlook cursor expired. The next sync will rebuild it.',429:'Microsoft throttled this mailbox. Try again later.'})[res.status] || 'Microsoft Graph is temporarily unavailable.',res.status)
    }
    return res.json()
  }
  async function sync() {
    if (running || !row() || !ready) return
    running=true
    try {
      const account=row()
      const since=new Date(Date.now()-account.days*86400000).toISOString()
      const query=new URLSearchParams({'$select':'id,from,subject,receivedDateTime','$filter':'receivedDateTime ge '+since,changeType:'created'})
      let url=account.cursor || graph+'/me/mailFolders/inbox/messages/delta?'+query
      for(let page=0;page<20;page++) {
        const data=await get(url)
        for(const msg of data.value) {
          if (!msg.id || msg['@removed'] || !relevant(msg,senders)) continue
          const id=digest(msg.id)
          if(db.prepare('SELECT id FROM seen WHERE id=?').get(id)) continue
          let body
          try {body=(await get(graph+'/me/messages/'+encodeURIComponent(msg.id)+'?$select=body')).body}
          catch(err) {if(err.status!==404) throw err}
          const input=excerpt(msg.subject,body)
          const drafts=input ? await extract(env,input,msg.receivedDateTime) : []
          db.exec('BEGIN')
          try {
            for(const draft of drafts) {
              let event
              try {event=validate(draft)} catch(err){if(err instanceof Problem) continue; throw err}
              queue(db,event)
            }
            db.prepare('INSERT INTO seen(id) VALUES (?)').run(id)
            db.exec('COMMIT')
          } catch(err){db.exec('ROLLBACK');throw err}
        }
        url=data['@odata.nextLink'] || data['@odata.deltaLink']
        if(typeof url!=='string' || !url.startsWith(graph+'/')) throw new Problem('Invalid Microsoft sync cursor.',502)
        db.prepare('UPDATE mailbox SET cursor=?,issue=NULL').run(url)
        if(!data['@odata.nextLink']) {
          db.prepare('UPDATE mailbox SET synced=?').run(new Date().toISOString())
          break
        }
      }
    } catch(err) {
      if(err.status===410) db.exec('UPDATE mailbox SET cursor=NULL')
      db.prepare('UPDATE mailbox SET issue=?').run(err instanceof Problem ? err.message : 'Sync interrupted. Check service configuration and retry.')
    } finally {running=false}
  }
  return {db,ready,authority,sync,
    status(){const account=row();return {ready,connected:!!account,running,lastSync:account?.synced,issue:account?.issue,days:account?.days || 30}},
    async connect(code,verifier,redirect,days){
      if(row() || running) throw new Problem('A mailbox is already connected or connecting.',409)
      running=true
      try {
        const data=await tokens({grant_type:'authorization_code',code,code_verifier:verifier,redirect_uri:redirect})
        if(!data.refresh_token) throw new Problem('Offline mailbox permission is required.')
        db.prepare('INSERT INTO mailbox(id,token,days) VALUES (1,?,?)').run(seal(data.refresh_token),days)
      } finally {running=false}
      void sync()
    },
    disconnect(){
      if(running) throw new Problem('Synchronization is in progress. Wait for it to finish.',409)
      db.exec('BEGIN; DELETE FROM mailbox; DELETE FROM seen; COMMIT;')
      access=undefined;expires=0
    },
    list(status){return db.prepare('SELECT id,data FROM events WHERE status=? ORDER BY rowid DESC').all(status).map(r=>({...JSON.parse(r.data),id:r.id}))},
    review(id,decision,event){
      if(decision==='approve') {
        const data=validate(event)
        const identity=eventKey(data)
        if (seedKeys.has(identity)) throw new Problem('This event already exists in the campus catalog.',409)
        let result
        try {result=db.prepare("UPDATE events SET data=?,identity=?,status='approved' WHERE id=? AND status='pending'").run(JSON.stringify(data),identity,id)} catch {throw new Problem('Another listing matches this title and date.',409)}
        if(result.changes) return
      } else if(decision==='reject' && db.prepare("UPDATE events SET status='rejected' WHERE id=? AND status='pending'").run(id).changes) return
      throw new Problem('This draft is no longer pending.',409)
    }
  }
}
import {eventKey,seedKeys} from './events.mjs'
