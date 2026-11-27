/// <reference types="vite/client" />
import fragment from './reed.frag?raw'

export const colorways = {
  Dusk: ['#1a0f33','#ff5a36','#ff2e7e','#6a3df0','#ffc247','#fff7ea'],
  Pool: ['#04283a','#19d3c5','#2f6bff','#c8ff5a','#0a8f6f','#f4fffb'],
  Paper: ['#efe9df','#ff7a59','#ffd166','#7fb7ff','#f3a6c8','#17130f'],
}
export type Colorway = keyof typeof colorways
export type Settings = { pane: number; flutes: number; angle: number; frost: number; theme: Colorway }
const rgb = (theme: Colorway) => colorways[theme].flatMap(hex =>
  [1,3,5].map(start => parseInt(hex.slice(start,start+2),16)/255))
const vertex = 'attribute vec2 position; void main(){gl_Position=vec4(position,0.,1.);}'

export function createRenderer(canvas: HTMLCanvasElement, dock: HTMLElement, settings: Settings, syncPane: (value: number) => void) {
  const gl = canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false})
  if (!gl) return
  const program = gl.createProgram()!
  function attach(type:number, source:string) {
    const shader = gl!.createShader(type)!
    gl!.shaderSource(shader,source)
    gl!.compileShader(shader)
    gl!.attachShader(program,shader)
    gl!.deleteShader(shader)
  }
  attach(gl.VERTEX_SHADER, vertex)
  attach(gl.FRAGMENT_SHADER, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return }
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW)
  const pos = gl.getAttribLocation(program,'position')
  gl.enableVertexAttribArray(pos)
  gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0)
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D,texture)
  for (const mode of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,mode,gl.LINEAR)
  for (const mode of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,mode,gl.CLAMP_TO_EDGE)
  const uniform = Object.fromEntries(['size','pointer','pane','flutes','angle','frost','scalePx','centers[0]','palette[0]'].map(k=>[k,gl.getUniformLocation(program,k)]))
  const mask = document.createElement('canvas')
  const ctx = mask.getContext('2d')!
  let layoutKey = ''
  const mq = matchMedia('(prefers-reduced-motion: reduce)')
  let x = mq.matches ? .44 : 1.04, velocity = 0, arriving = !mq.matches
  let frame = 0, last = 0, elapsed = 0, quality = 1, slow = 0, fast = 0
  let visible = true, disposed = false
  let pointer = [.5,.5], theme = settings.theme
  let colors = rgb(theme), origin = colors, destination = colors, colorTime = 0
  let lastDisplayed = 44
  function resize() {
    const width = canvas.clientWidth, height = canvas.clientHeight
    const resolution = Math.min(devicePixelRatio,1.75)*quality
    const w = Math.max(1,Math.round(width*resolution)), h = Math.max(1,Math.round(height*resolution))
    const bottom = dock.offsetTop
    const key = [w,h,bottom].join('/')
    if (key === layoutKey) return
    layoutKey = key
    canvas.width = mask.width = w
    canvas.height = mask.height = h
    gl!.viewport(0,0,w,h)
    ctx.fillStyle = '#000'
    ctx.fillRect(0,0,w,h)
    const lines = width >= height ? ['What can I join', 'this week?'] : ['What can', 'I join', 'this week?']
    ctx.font = '800 100px system-ui, sans-serif'
    ctx.letterSpacing = '-4.5px'
    const widest = Math.max(...lines.map(line=>ctx.measureText(line).width))
    const top = Math.min(70,height*.13)*resolution
    const space = Math.max(1,bottom*resolution-top-12*resolution)
    const font = Math.min(w*.94*100/widest, space/(.94*lines.length))
    ctx.font = '800 '+font+'px system-ui, sans-serif'
    ctx.letterSpacing = (-.045*font)+'px'
    ctx.fillStyle = 'white'
    const step = .90*font
    const y = top + (space-step*lines.length)*.5 + font*.78
    lines.forEach((line,i)=>ctx.fillText(line,.03*w,y+i*step))
    gl!.texImage2D(gl!.TEXTURE_2D,0,gl!.RGBA,gl!.RGBA,gl!.UNSIGNED_BYTE,mask)
  }
  function paint(stamp:number) {
    frame = 0
    if (disposed || document.hidden || !visible) return
    const interval = last ? stamp-last : 0
    last = stamp
    const dt = Math.min(interval/1000,.05)
    if (!mq.matches) {
      elapsed += dt
      slow = interval > 23 ? slow+1 : 0
      fast = interval > 0 && interval < 18 ? fast+1 : 0
      if (slow >= 16) { quality = Math.max(.5,quality-.1); slow=0 }
      if (fast >= 240) { quality = Math.min(1,quality+.1); fast=0 }
    }
    resize()
    if (arriving) {
      velocity += (60*(.44-x)-11*velocity)*dt
      x += velocity*dt
      if (Math.abs(x-.44)<.001 && Math.abs(velocity)<.005) { x=.44; arriving=false }
      const shown=Math.round(Math.min(94,Math.max(6,x*100)))
      if (shown!==lastDisplayed) { lastDisplayed=shown; syncPane(shown) }
    }
    if (theme!==settings.theme) {
      theme=settings.theme; origin=colors.slice(); destination=rgb(theme); colorTime=stamp
    }
    const blend = mq.matches ? 1 : Math.min(1,(stamp-colorTime)/500)
    const ease = blend*blend*(3-2*blend)
    colors=destination.map((c,i)=>origin[i]+(c-origin[i])*ease)
    const t = mq.matches ? 0 : elapsed*2*Math.PI
    const cx=.72+.17*Math.sin(t/49), cy=.75+.14*Math.cos(t/43)
    gl!.uniform2fv(uniform['centers[0]'],[
      .16+.14*Math.sin(t/38),.25+.17*Math.cos(t/57),
      .66+.18*Math.cos(t/45),.21+.15*Math.sin(t/29),
      .25+.18*Math.cos(t/53),.82+.12*Math.sin(t/33),
      .65*cx+.35*pointer[0],.65*cy+.35*pointer[1]])
    gl!.uniform3fv(uniform['palette[0]'],colors)
    gl!.uniform2f(uniform.size,canvas.width,canvas.height)
    gl!.uniform2f(uniform.pointer,pointer[0],pointer[1])
    gl!.uniform1f(uniform.scalePx,canvas.width/Math.max(1,canvas.clientWidth))
    gl!.uniform1f(uniform.pane,x)
    gl!.uniform1f(uniform.flutes,settings.flutes)
    gl!.uniform1f(uniform.angle,settings.angle*Math.PI/180)
    gl!.uniform1f(uniform.frost,settings.frost/100)
    gl!.drawArrays(gl!.TRIANGLES,0,3)
    if (!mq.matches) schedule()
    else last=0
  }
  function schedule() {
    if (!disposed && !frame && visible && !document.hidden) frame=requestAnimationFrame(paint)
  }
  function visibility() {
    cancelAnimationFrame(frame); frame=0; last=0
    schedule()
  }
  function motion() {
    if (mq.matches && arriving) { arriving=false; x=.44; syncPane(44) }
    visibility()
  }
  const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting; visibility()})
  observer.observe(canvas)
  const resizeObserver=new ResizeObserver(schedule)
  resizeObserver.observe(canvas); resizeObserver.observe(dock)
  document.addEventListener('visibilitychange',visibility)
  mq.addEventListener('change',motion)
  schedule()
  return {
    refresh:schedule,
    pane(value:number) { arriving=false; x=value/100; lastDisplayed=Math.round(value); schedule() },
    position:()=>x,
    point(px:number,py:number) { pointer=[px,py]; schedule() },
    dispose() {
      disposed=true; cancelAnimationFrame(frame); observer.disconnect(); resizeObserver.disconnect()
      document.removeEventListener('visibilitychange',visibility); mq.removeEventListener('change',motion)
      gl.deleteTexture(texture); gl.deleteBuffer(buffer); gl.deleteProgram(program)
    }
  }
}
