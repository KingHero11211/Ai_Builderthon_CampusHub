import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {createApi} from './api.mjs'
import {excerpt,relevant,validate,queue} from './events.mjs'
import {service} from './sync.mjs'
import {announcementDrafts} from './ingest.mjs'

test('a pasted circular anchors today to its issue date', async t => {
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const payload = JSON.parse(options.body)
    const input = JSON.parse(payload.contents[0].parts[0].text)
    assert.equal(input.announcementDate, '2026-11-27')
    assert.match(input.announcement, /Today, it's time to read people/)
    assert.match(payload.systemInstruction.parts[0].text, /header alone/)
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({
      events: [{ ...fixture, title: 'Bluff Capital', date: input.announcementDate, venue: '002 ALH' }],
    }) }] } }] })
  })
  const [draft] = await announcementDrafts({ GEMINI_API_KEY: 'test' },
    "**Circular**\n**Date: 27th\u00a0November 2026**\n\nToday, it's time to read people!\nBluff Capital at 002 ALH, 06:30 PM.")
  assert.equal(draft.date, '2026-11-27')
  assert.equal(draft.venue, '002 ALH')
})

const fixture={title:'Robotics evening',description:'Build a campus robot.',category:'Tech & Gaming',type:'Workshop',date:'2026-12-01',organizerIds:['acm']}
const sender='club@example.edu'
const env={SYNC_DB:':memory:',SYNC_SENDERS:sender,SYNC_ADMIN_KEY:randomBytes(32).toString('hex'),SYNC_TOKEN_KEY:randomBytes(32).toString('base64'),ENTRA_TENANT_ID:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',ENTRA_CLIENT_ID:'test-client',ENTRA_CLIENT_SECRET:'test-secret',AI_API_KEY:'test-key'}
test('pasted announcements use Gemini first and fall back to Groq when needed',async t=>{
  const providers={GEMINI_API_KEY:'test-gemini',GROQ_API_KEY:'test-groq'}
  const calls=[]
  let failGemini=false
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.ok(!options.body.includes('person@example.edu'))
    const gemini=url.includes('generativelanguage.googleapis.com')
    calls.push(gemini?'gemini':'groq')
    const content=JSON.stringify({events:[fixture,{...fixture,date:'bad date'}]})
    if(gemini && failGemini) return Response.json({}, {status:429})
    return Response.json(gemini ? {candidates:[{content:{parts:[{text:content}]}}]} : {choices:[{message:{content}}]})
  })
  const text='Robotics evening, December 1 2026. Contact person@example.edu'
  assert.deepEqual(await announcementDrafts(providers,text),[fixture])
  assert.deepEqual(calls,['gemini'])
  failGemini=true
  assert.deepEqual(await announcementDrafts(providers,text),[fixture])
  assert.deepEqual(calls,['gemini','gemini','groq'])
  await assert.rejects(announcementDrafts(providers,'confidential password'),/private information/)
})
test('privacy filter, calendar and registration URL validation',()=>{
  assert.equal(relevant({subject:'Workshop',from:{emailAddress:{address:'other@example.edu'}}},[sender]),false)
  assert.equal(excerpt('Workshop',{contentType:'text',content:'confidential medical record'}),'')
  assert.equal(excerpt('Workshop',{contentType:'html',content:'<p>hidden</p>'}),'')
  assert.equal(excerpt('Workshop',{contentType:'text',content:'Contact me@example.edu\nFrom: someone else'}),'Workshop\nContact [email]')
  assert.throws(()=>validate({...fixture,date:'2026-02-30'}))
  assert.throws(()=>validate({...fixture,signupUrl:'javascript:void(0)'}))
})
test('catalog and repeated announcements deduplicate before publication',()=>{
  const app=service(env)
  try{
    queue(app.db,fixture);queue(app.db,{...fixture,title:'Robotics EVENING!'})
    queue(app.db,{...fixture,title:'AI Buildathon - Beyond the Baseline, Workshop 4',date:'2026-11-27'})
    assert.equal(app.list('pending').length,1)
    assert.equal(app.list('approved').length,0)
    const id=app.list('pending')[0].id
    app.review(id,'reject')
    queue(app.db,fixture)
    assert.equal(app.list('pending').length,0)
    assert.throws(()=>app.review(id,'approve',fixture))
  }finally{app.db.close()}
})
test('admin OAuth, retry after provider failure, incremental import, moderation and disconnect',async t=>{
  const send=globalThis.fetch
  let extracts=0,deltaReads=0,refreshes=0
  const result=(data,status=200)=>Response.json(data,{status})
  const next='https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages/delta?$deltatoken=test'
  const message={id:'one',subject:'Robotics workshop',from:{emailAddress:{address:sender}},receivedDateTime:'2026-11-28T10:00:00Z'}
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    if(url.includes('/token')){
      if(opts.body.get('grant_type')==='refresh_token')refreshes++
      return result({scope:'Mail.Read',access_token:'access',refresh_token:'refresh',expires_in:refreshes?3600:0})
    }
    if(url===next){deltaReads++;return result({value:[message],'@odata.deltaLink':next})}
    if(url.includes('/delta?'))return result({value:[message],'@odata.deltaLink':next})
    if(url.includes('/messages/one'))return result({body:{contentType:'text',content:'Workshop December 1, 2026. Contact club@example.edu'}})
    if(url.includes('api.groq.com')){
      extracts++
      assert.ok(!opts.body.includes('club@example.edu'))
      return extracts===1 ? result({},429) : result({choices:[{message:{content:JSON.stringify({events:[fixture,fixture]})}}]})
    }
    throw Error('Unexpected provider request')
  })
  let api
  const http=createServer((req,res)=>api.middleware(req,res,()=>res.end()))
  await new Promise(resolve=>http.listen(0,'127.0.0.1',resolve))
  const origin='http://127.0.0.1:'+http.address().port
  api=createApi({...env,SYNC_ORIGIN:origin})
  let cookie=''
  const post=(path,data={},requestOrigin=origin)=>send(origin+'/api/sync/'+path,{method:'POST',headers:{origin:requestOrigin,'Content-Type':'application/json',cookie},body:JSON.stringify(data)})
  const get=async path=>(await send(origin+path,{headers:{cookie}})).json()
  const callback=state=>send(origin+'/api/sync/callback?code=test&state='+state,{headers:{cookie},redirect:'manual'})
  try{
    assert.equal((await post('connect',{days:30})).status,401)
    assert.equal((await post('login',{key:env.SYNC_ADMIN_KEY},'https://elsewhere.example')).status,403)
    const login=await post('login',{key:env.SYNC_ADMIN_KEY})
    assert.equal(login.status,200)
    cookie=login.headers.get('set-cookie').split(';')[0]
    const start=async()=>new URL((await (await post('connect',{days:30})).json()).url)
    await start()
    assert.match((await callback('wrong')).headers.get('location'),/expired/)
    const auth=await start()
    assert.equal(auth.searchParams.get('code_challenge_method'),'S256')
    assert.equal(auth.searchParams.get('scope'),'https://graph.microsoft.com/Mail.Read offline_access')
    await callback(auth.searchParams.get('state'))
    let status=await get('/api/sync/status')
    assert.match(status.issue,/429/)
    await post('run')
    status=await get('/api/sync/status')
    assert.equal(status.pending.length,1)
    assert.equal(status.issue,null)
    assert.deepEqual(await get('/api/events'),[])
    await post('run')
    assert.equal(deltaReads,1);assert.equal(extracts,2);assert.equal(refreshes,1)
    const [draft]=status.pending
    assert.equal((await post('review',{decision:'approve',id:draft.id,event:{...draft,venue:'Hall B'}})).status,200)
    assert.equal((await get('/api/events'))[0].venue,'Hall B')
    await post('disconnect')
    assert.equal((await get('/api/sync/status')).connected,false)
    await post('logout')
    assert.deepEqual(Object.keys(await get('/api/sync/status')).sort(),['admin','loginConfigured'])
  }finally{api.close();await new Promise(resolve=>http.close(resolve))}
})

