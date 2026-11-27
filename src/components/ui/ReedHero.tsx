import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { colorways, createRenderer, type Colorway, type Settings } from './reed-renderer'
import './reed.css'

const initial: Settings = { pane:44, flutes:34, angle:0, frost:15, theme:'Dusk' }
const controls = [
  { key:'pane', label:'Pane', min:6, max:94, unit:'%' },
  { key:'flutes', label:'Flutes', min:8, max:72, unit:'' },
  { key:'angle', label:'Angle', min:-30, max:30, unit:'°' },
  { key:'frost', label:'Frost', min:0, max:100, unit:'%' },
] as const
const limit = (value:number) => Math.min(94,Math.max(6,value))

export function ReedHero() {
  const [values, setValues] = useState(initial)
  const [active, setActive] = useState(false)
  const settings = useRef({...initial})
  const canvas = useRef<HTMLCanvasElement>(null), dock = useRef<HTMLDivElement>(null)
  const renderer = useRef<ReturnType<typeof createRenderer>>(undefined)
  const gesture = useRef<{id:number;x:number;y:number;offset:number;axis:string} | null>(null)
  function change<K extends keyof Settings>(key:K,value:Settings[K]) {
    settings.current[key]=value
    setValues(current=>({...current,[key]:value}))
    if (key==='pane') renderer.current?.pane(Number(value))
    else renderer.current?.refresh()
  }
  useEffect(()=>{
    const el=canvas.current!
    function init() {
      renderer.current=createRenderer(el,dock.current!,settings.current,pane=>{
        settings.current.pane=pane; setValues(state=>({...state,pane}))
      })
      setActive(Boolean(renderer.current))
    }
    function lost(event:Event) { event.preventDefault(); renderer.current?.dispose(); renderer.current=undefined; setActive(false) }
    init(); el.addEventListener('webglcontextlost',lost); el.addEventListener('webglcontextrestored',init)
    return ()=>{ renderer.current?.dispose(); el.removeEventListener('webglcontextlost',lost); el.removeEventListener('webglcontextrestored',init) }
  },[])
  function start(e:PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button!==0) return
    const box=e.currentTarget.getBoundingClientRect()
    const edge=renderer.current?.position()??settings.current.pane/100
    gesture.current={id:e.pointerId,x:e.clientX,y:e.clientY,offset:(e.clientX-box.left)/box.width-edge,axis:''}
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e:PointerEvent<HTMLDivElement>) {
    const box=e.currentTarget.getBoundingClientRect()
    const px=(e.clientX-box.left)/box.width, py=(e.clientY-box.top)/box.height
    renderer.current?.point(Math.max(0,Math.min(1,px)),Math.max(0,Math.min(1,py)))
    const g=gesture.current
    if (!g || e.pointerId!==g.id) return
    const dx=Math.abs(e.clientX-g.x),dy=Math.abs(e.clientY-g.y)
    if (!g.axis && Math.max(dx,dy)>=3) g.axis=e.pointerType==='touch' && dy>dx ? 'vertical' : 'horizontal'
    if (g.axis==='horizontal') change('pane',Math.round(limit(100*(px-g.offset))))
  }
  const colors=colorways[values.theme]
  const style={'--pane':values.pane+'%','--angle':values.angle+'deg','--pitch':100/values.flutes+'vw','--frost':values.frost*.1+'px',
    '--base':colors[0],'--a':colors[1],'--b':colors[2],'--c':colors[3],'--ink-color':colors[5]} as CSSProperties
  return <section className="reed-hero" style={style} aria-label="Reed Glassworks interactive hero">
    <h1 className="sr-only">What can I join this week?</h1>
    <div className="reed-surface" onPointerDown={start} onPointerMove={move} onPointerUp={()=>gesture.current=null} onPointerCancel={()=>gesture.current=null} onLostPointerCapture={()=>gesture.current=null}>
      {!active && <div className="reed-fallback" aria-hidden="true"><strong>What can <span>I join</span><br/>this week?</strong></div>}
      <canvas ref={canvas} aria-hidden="true" style={{opacity:active?1:0}} />
    </div>
    <div className="reed-top"><span>Reed Glassworks</span><span>Drag the pane.</span></div>
    <div className="reed-dock" ref={dock}>
      <div className="reed-controls">{controls.map(({key,label,min,max,unit})=><label key={key}>
        <span>{label}<output>{values[key]}{unit}</output></span>
        <input aria-label={label} aria-valuetext={values[key]+unit} type="range" min={min} max={max} value={values[key]} onChange={e=>change(key,Number(e.target.value))}/>
      </label>)}</div>
      <fieldset><legend className="sr-only">Colorway</legend>{(Object.keys(colorways) as Colorway[]).map(name=>
        <label key={name} title={name} style={{'--swatch':'linear-gradient(140deg,'+colorways[name][1]+','+colorways[name][3]+')'} as CSSProperties}>
          <input type="radio" name="reed-colorway" aria-label={name} checked={values.theme===name} onChange={()=>change('theme',name)}/><span aria-hidden="true"/>
        </label>)}<span className="reed-color-name" aria-hidden="true">{values.theme}</span></fieldset>
    </div>
    <a className="reed-jump" href="#opportunities">Explore opportunities <span aria-hidden="true">↓</span></a>
  </section>
}
