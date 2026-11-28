import { test } from 'node:test'
import assert from 'node:assert/strict'
import { answerCampusQuestion, createChatLimit } from './chat.mjs'

test('chat tries Gemini then Groq and returns only public catalog links',async t=>{
 const urls=[]
 t.mock.method(globalThis,'fetch',async (url,options)=>{
   urls.push(new URL(url).hostname)
   const body=JSON.parse(options.body)
   const context=JSON.parse(body.contents?.[0].parts[0].text || body.messages[1].content)
   const event=context.records.find(item=>item.id==='sync-public')
   assert.equal(event.title,'Published workshop')
   assert.equal(event.reviewExcerpt,undefined)
   assert.equal(context.dateInKolkata,'2026-11-28')
   if(urls.length===1) return new Response(null,{status:503})
   return Response.json({choices:[{message:{content:JSON.stringify({answer:'A published workshop is listed.',sourceIds:['sync-public','made-up','sync-public']})}}]})
 })
 const result=await answerCampusQuestion(
   {GEMINI_API_KEY:'test',GROQ_API_KEY:'test'},'Find the published workshop?',
   [{id:'sync-public',title:'Published workshop',date:'2026-12-01',reviewExcerpt:'private draft material'}],
   new Date('2026-11-27T20:00:00Z'),
 )
 assert.deepEqual(urls,['generativelanguage.googleapis.com','api.groq.com'])
 assert.deepEqual(result.links,[{label:'Published workshop',href:'/events/sync-public/'}])
})
test('chat rejects oversized input and limits repeated calls',async ()=>{
 await assert.rejects(answerCampusQuestion({},'a'.repeat(351),[]),{status:400})
 const limit=createChatLimit()
 for(let i=0;i<8;i++)limit('test',0)
 assert.throws(()=>limit('test',0),{status:429})
 assert.doesNotThrow(()=>limit('test',60000))
})
