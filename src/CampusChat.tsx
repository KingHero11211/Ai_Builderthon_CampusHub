import { useEffect, useRef, useState } from 'react'
import { ArrowUp, MessageCircle, X } from 'lucide-react'
import './campus-chat.css'

type ChatReply = { answer: string; links: { label: string; href: string }[] }
type Turn = { question: string; reply?: ChatReply; error?: string }
const prompts = ['What events can I join this week?', 'How do I find clubs?', 'How does student login work?']

export function CampusChat() {
  const dialog = useRef<HTMLDialogElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const inFlight = useRef<AbortController | null>(null)
  const [question, setQuestion] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const pane = scroll.current
    if (pane) pane.scrollTop = pane.scrollHeight
  }, [turns, busy])

  useEffect(() => () => inFlight.current?.abort(), [])

  async function ask(value: string) {
    const text = value.trim()
    if (!text || inFlight.current) return
    const controller = new AbortController()
    inFlight.current = controller
    setBusy(true)
    setQuestion('')
    setTurns(history => [...history, { question:text }])
    let result: Omit<Turn,'question'>
    try {
      const response = await fetch('/api/chat', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({question:text}), signal:controller.signal,
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Campus chat is temporarily unavailable.')
      result = { reply:data }
    } catch (err) {
      if (controller.signal.aborted) return
      result = { error:err instanceof Error && err.name === 'Error' ? err.message : 'Could not reach Campus Hub. Try again.' }
    } finally {
      inFlight.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
    setTurns(history => [...history.slice(0,-1), { question:text, ...result }])
  }

  return <>
    <button ref={launcher} type="button" className="campus-chat-trigger" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <MessageCircle size={19} aria-hidden="true" /> Ask Campus Hub
    </button>
    <dialog ref={dialog} className="campus-chat-dialog" aria-labelledby="campus-chat-title" data-lenis-prevent onClose={() => launcher.current?.focus()}>
      <div className="campus-chat-panel">
        <header>
          <div><h2 id="campus-chat-title">Ask Campus Hub</h2><p>Events, clubs and student FAQs</p></div>
          <button type="button" className="campus-chat-icon" autoFocus aria-label="Close chat" onClick={() => dialog.current?.close()}>
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className="campus-chat-log" ref={scroll} role="log" aria-label="Campus chat messages">
          {!turns.length && <div className="campus-chat-prompts">
            {prompts.map(prompt => <button key={prompt} type="button" onClick={() => void ask(prompt)}>{prompt}</button>)}
          </div>}
          {turns.map(({question:text,reply,error},index) => <div className="campus-chat-turn" key={index}>
            <p className="campus-chat-question">{text}</p>
            {reply && <div className="campus-chat-answer">
              <p>{reply.answer}</p>
              {reply.links.length>0 && <ul>{reply.links.map(link => <li key={link.href}><a href={link.href}>{link.label} →</a></li>)}</ul>}
            </div>}
            {error && <p className="campus-chat-answer">{error} <a href="/#opportunities">Browse events</a></p>}
          </div>)}
          {busy && <p role="status" className="campus-chat-answer">Checking Campus Hub…</p>}
        </div>
        <form onSubmit={event=>{event.preventDefault();void ask(question)}}>
          <input aria-label="Your question" value={question} onChange={event=>setQuestion(event.target.value)}
            placeholder="Ask about a Bennett event or club" required maxLength={350} />
          <button type="submit" className="campus-chat-icon" aria-label="Send question" disabled={busy || !question.trim()}>
            <ArrowUp size={20} aria-hidden="true"/>
          </button>
        </form>
      </div>
    </dialog>
  </>
}
