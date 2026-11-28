import {useCallback,useEffect,useState} from 'react'
import {CalendarCheck, ClipboardPaste, Inbox} from 'lucide-react'
import {categories,organizers,types,type Opportunity} from './catalog'

type ReviewDraft = Opportunity & { reviewExcerpt?: string }

interface State {admin:boolean; importReady?:boolean; outlookAvailable?:boolean; setupIssue?:string; loginConfigured?:boolean; ready?:boolean; connected?:boolean; running?:boolean; days?:number; lastSync?:string; issue?:string; pending?:ReviewDraft[]}
async function request(action:string,body?:object) {
  const response=await fetch('/api/sync/'+action,body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {cache:'no-store'})
  if (!response.headers.get('content-type')?.includes('application/json')) throw Error('Campus Sync needs the Campus Hub server. Start it with npm start after building the app.')
  const data=await response.json()
  if(!response.ok) throw Error(data.error || 'The request failed.')
  return data
}
function Draft({event,review,busy}:{event:ReviewDraft;review:(decision:string,event:Opportunity)=>void;busy:boolean}) {
  const { reviewExcerpt, ...fields } = event
  const [draft,setDraft]=useState(fields)
  const set=(name:string,value:unknown)=>setDraft(d=>({...d,[name]:value}))
  return <details className="sync-draft"><summary>{event.title} <small>{event.date || event.deadline}</small></summary>
    <div className="sync-draft-review">
    {reviewExcerpt && <aside className="sync-source-preview" aria-label="Pasted announcement">
      <h3>Pasted announcement</h3>
      <p>{reviewExcerpt}</p>
    </aside>}
    <form onSubmit={e=>{e.preventDefault();review('approve',draft)}}>
      <label>Event title<input required maxLength={180} value={draft.title} onChange={e=>set('title',e.target.value)}/></label>
      <label>Description<textarea required maxLength={1600} value={draft.description} onChange={e=>set('description',e.target.value)}/></label>
      <div className="sync-grid">{(['category','type'] as const).map(field=><label key={field}>{field==='category'?'Category':'Event type'}<select value={draft[field]} onChange={e=>set(field,e.target.value)}>{(field==='category'?categories:types).map(v=><option key={v}>{v}</option>)}</select></label>)}
      {(['date','endDate','deadline','venue','eligibility','signupUrl','sourceUrl'] as const).map((field,i)=><label key={field}>{['Event date','End date','Registration deadline','Venue','Eligibility','Registration link','Public announcement link'][i]}<input type={i<3?'date':i>4?'url':'text'} value={draft[field] || ''} onChange={e=>set(field,e.target.value)}/></label>)}
      <label>Organizers<select multiple value={draft.organizerIds} onChange={e=>set('organizerIds',Array.from(e.target.selectedOptions,o=>o.value))}>{organizers.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label></div>
      {draft.signupUrl && <label>Registration status<select value={draft.registration || 'check'} onChange={e=>set('registration',e.target.value)}><option value="check">Unverified</option><option value="open">Confirmed open</option></select></label>}
      <div className="sync-actions"><button disabled={busy} className="button primary">Approve and publish</button><button type="button" disabled={busy} className="button" onClick={()=>review('reject',draft)}>Reject draft</button></div>
    </form></div></details>
}
export function CampusSync() {
  const [state,setState]=useState<State>(),[key,setKey]=useState(''),[days,setDays]=useState(30),[busy,setBusy]=useState(false)
  const [announcement,setAnnouncement]=useState('')
  const [publishedId,setPublishedId]=useState('')
  const [notice,setNotice]=useState(()=>new URLSearchParams(location.search).get('notice') || '')
  const load=useCallback(async()=>{setState(await request('status'))},[])
  useEffect(()=>{load().catch(e=>setNotice(e.message));if(location.search)history.replaceState(null,'',location.pathname)},[load])
  useEffect(()=>{if(!state?.admin)return
    const timer=setInterval(()=>{load().catch(e=>setNotice(e.message))},state.running?2000:15000)
    return ()=>clearInterval(timer)
  },[load,state?.admin,state?.running])
  async function act(action:string,body:object={},message='') {
    setBusy(true);setNotice('');setPublishedId('')
    try {const result=await request(action,body)
      if(result.url){location.assign(result.url);return}
      setKey('')
      if(action==='import' && result.count > 0) setAnnouncement('')
      await load();setNotice(result.message || message)
      if (result.eventId) setPublishedId(result.eventId)
    } catch(e){setNotice((e as Error).message);await load().catch(()=>{})}
    finally{setBusy(false)}
  }
  return <section className="sync-page"><header className="page-heading"><h1>Campus Sync</h1><p>Review university announcements and publish events to Campus Hub.</p></header>
    {notice && <p role="status" className="sync-notice">{notice}{publishedId && <> <a className="detail-link" href={"/events/"+encodeURIComponent(publishedId)+"/"}>View public listing</a></>}</p>}
    {!state ? <p>{notice ? <button className="button" onClick={()=>load().then(()=>setNotice('')).catch(e=>setNotice(e.message))}>Retry connection</button> : 'Loading mailbox status.'}</p> :
      !state.admin ? <section className="sync-panel"><h2>Administrator sign-in</h2>{state.loginConfigured ? <form onSubmit={e=>{e.preventDefault();void act('login',{key})}}><label>Campus Hub admin access key<input required type="password" autoComplete="current-password" value={key} onChange={e=>setKey(e.target.value)}/></label><button className="button primary" disabled={busy}>Sign in</button></form> : <p>Set the server's SYNC_ADMIN_KEY to enable administrator sign-in.</p>}</section> :
      <><section className="sync-panel"><div className="sync-heading"><h2><ClipboardPaste/> Paste an announcement</h2><button className="text-button" onClick={()=>act('logout')} disabled={busy}>Sign out</button></div>
        {state.importReady ? <form onSubmit={e=>{e.preventDefault();void act('import',{announcement})}}>
          <p>Use public event details including the full date and registration link, when available.</p>
          <label>Announcement text<textarea required maxLength={6000} value={announcement} onChange={e=>setAnnouncement(e.target.value)}/></label>
          <button className="button primary" disabled={busy||!announcement.trim()}>{busy ? 'Working.' : 'Extract event drafts'}</button>
        </form> : <p>Add your Gemini API key to the server environment to enable extraction.</p>}
      </section>{state.outlookAvailable && <section className="sync-panel"><h2><Inbox/> University Outlook</h2>
        <p>{state.connected ? 'University mailbox connected' : 'No mailbox connected'}{state.running ? ' � Synchronizing.' : ''}</p>
        {state.lastSync && <p>Last completed sync � {new Date(state.lastSync).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p>}
        {state.issue && <p role="alert">{state.issue}</p>}
        {!state.ready && <p>Complete the Entra, encryption, trusted sender and AI settings in the server environment.</p>}
        {state.connected ? <div className="sync-actions"><button className="button primary" disabled={!state.ready||state.running||busy} onClick={()=>act('run',{},'Synchronization requested.')}>Sync now</button><button className="button" disabled={state.running||busy} onClick={()=>act('disconnect',{},'Mailbox disconnected.')}>Disconnect Outlook</button></div> :
        <form onSubmit={e=>{e.preventDefault();void act('connect',{days})}}><label>Initial import window in days<input type="number" required min={1} max={365} value={days||''} onChange={e=>setDays(Number(e.target.value))}/></label><p>Matching announcements from approved senders are filtered and sent to the configured AI provider for extraction.</p><button className="button primary" disabled={busy||!state.ready}>Connect University Outlook</button></form>}
      </section>}<section className="sync-panel"><h2><CalendarCheck/> Review queue</h2>
        {state.pending?.length ? state.pending.map(event=><Draft key={event.id} event={event} busy={busy} review={(decision,draft)=>act('review',{decision,id:event.id,event:draft},decision==='approve'?'Event published to Campus Hub.':'Draft rejected.')}/>) : <p>No announcements are waiting for review.</p>}
      </section></>}
  </section>
}
