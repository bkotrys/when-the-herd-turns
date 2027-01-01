import { neutral, type Control } from '../sim/animal.ts'
import { clamp } from '../math.ts'

export interface Handlers {
  key:(code:string)=>void
  look:(dx:number,dy:number)=>void
  zoom:(amount:number)=>void
  select:()=>void
  guide:(toggle:boolean)=>boolean
  wake:()=>void
  pause:()=>boolean
  isPaused:()=>boolean
  resume:()=>void
}
const keys = new Set([
  'KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown',
  'KeyX','KeyE','KeyR','KeyF','KeyQ','KeyV','KeyO','KeyM','KeyP','KeyH','KeyK','KeyI',
  'Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','ShiftLeft','ShiftRight','Space','KeyC',
  'Escape','KeyB'
])

function bindingCode(code:string){
  return code.startsWith('Numpad')&&/^Numpad[1-9]$/.test(code)?'Digit'+code.slice(-1):code
}

export class Input {
  held=new Set<string>()
  pending=new Set<string>()
  control:Control=neutral()
  pointerX=0
  pointerY=0
  drag=false
  orbit=false
  locked=false
  lockFailed=false
  private sawClick=false
  private holdSince=-1
  primary=false
  pointerMoved=false
  pausedByTab=false
  suspended=false
  private readingGuide=false
  private suppressEscUntil=-1
  private helpSince=0

  // Attach before the renderer module arrives. Retain the current keys
  // and a small set of gestures until the camera and audio graph exist.
  private initial:{keys:string[];x:number;y:number;zoom:number;wake:boolean}={
    keys:[],x:0,y:0,zoom:0,wake:false
  }
  private handlers:Handlers={
    key:code=>{
      if(!code.startsWith('Digit')&&!['KeyP','KeyM','KeyV','KeyO','KeyK','KeyI'].includes(code))return
      if(this.initial.keys.length<64)this.initial.keys.push(code)
    },
    look:(dx,dy)=>{this.initial.x+=dx;this.initial.y+=dy},
    zoom:delta=>{this.initial.zoom+=delta},
    wake:()=>{this.initial.wake=true},
    // No target or previous frame is available during the module import.
    select:()=>{},guide:()=>false,pause:()=>false,resume:()=>{},isPaused:()=>false
  }
  connect(handlers:Handlers){
    Object.assign(this.handlers,handlers)
    const b=this.initial
    if(b.wake)handlers.wake()
    for(const code of b.keys)handlers.key(code)
    if(b.x||b.y)handlers.look(b.x,b.y)
    if(b.zoom)handlers.zoom(b.zoom)
    b.keys.length=0
  }
  constructor(canvas:HTMLCanvasElement){
    const game=this.handlers
    const acquire=()=>{
      if(!canvas.requestPointerLock||this.lockFailed)return
      try {
        const request=canvas.requestPointerLock()
        if(request)request.catch(()=>{this.lockFailed=true})
      }catch{this.lockFailed=true}
    }
    window.addEventListener('keydown',e=>{
      const code=bindingCode(e.code)
      if(!keys.has(code)||e.ctrlKey||e.altKey||e.metaKey)return
      if(code==='Space'&&e.target instanceof HTMLButtonElement)return
      e.preventDefault()
      if(this.suspended)return
      if(e.repeat||this.held.has(code))return
      game.wake()
      if(code==='Escape'){
        if(performance.now()<this.suppressEscUntil)return
        if(game.guide(false))return
        if(game.isPaused())game.resume()
        else {
          game.pause()
          if(this.locked)document.exitPointerLock()
        }
        return
      }
      if(game.isPaused()&&code!=='KeyH'&&code!=='KeyI')game.resume()
      if(code==='KeyH')this.helpSince=performance.now()
      this.held.add(code)
      if(code==='KeyR'||code==='KeyE'||code==='KeyB')this.pending.add(code)
      game.key(code)
    })
    window.addEventListener('keyup',e=>{
      const code=bindingCode(e.code)
      const was=this.held.delete(code)
      if(!was)return
      // Short taps latch the guide. A held key is a temporary peek,
      // even with the simulation paused or the mouse captured.
      if(code==='KeyH'){
        const pin=performance.now()-this.helpSince<270
        const open=game.guide(pin)
        // Release the cursor for the interactive guide. A held H remains
        // a glance through the current camera, including in pointer lock.
        if(pin&&!open&&this.locked){
          this.readingGuide=true
          document.exitPointerLock()
        }
      }
      if(game.isPaused())return
      if(code==='KeyQ')game.select()
      if(code==='KeyB')this.pending.add('release')
    })
    canvas.addEventListener('pointerdown',e=>{
      if(this.suspended)return
      if(e.button!==0&&e.button!==2)return
      game.wake()
      if(game.guide(false))return
      const wasPaused=game.isPaused()
      if(wasPaused)game.resume()
      this.pointerX=e.clientX
      this.pointerY=e.clientY
      this.pointerMoved=false
      if(e.button===2)this.orbit=true
      const first=e.button===0&&!this.sawClick
      if(e.button===0)this.sawClick=true
      if(this.locked&&!wasPaused&&e.button===0){
        this.primary=true
        this.pending.add('primary')
      }else if(!this.locked){
        this.drag=true
        if(e.button===0&&typeof canvas.requestPointerLock==='function'&&!this.lockFailed)acquire()
        else {
          canvas.setPointerCapture?.(e.pointerId)
          // Without pointer lock, reserve the first click for focus. Distinguish
          // a look-drag from a tap or an intentional hold for a horn charge.
          this.holdSince=e.button===0&&!first&&!wasPaused?performance.now():-1
        }
      }
    })
    document.addEventListener('pointerup',e=>{
      if(e.button===2)this.orbit=false
      if(e.button===0&&this.primary)this.pending.add('release')
      if(e.button===0&&this.drag&&!this.pointerMoved&&!this.primary&&this.holdSince>=0){
        this.pending.add('primary')
        this.pending.add('release')
      }
      if(e.button===0)this.primary=false
      this.drag=false
      this.holdSince=-1
    })
    canvas.addEventListener('contextmenu',e=>e.preventDefault())
    document.addEventListener('pointerlockchange',()=>{
      const was=this.locked
      this.locked=document.pointerLockElement===canvas
      if(was&&!this.locked){
        if(this.readingGuide){
          this.readingGuide=false
          if(this.primary)this.pending.add('release')
          this.primary=this.drag=this.orbit=false
          this.holdSince=-1
          return
        }
        this.suppressEscUntil=performance.now()+165
        this.clear()
        if(!game.isPaused())game.pause()
      }
    })
    document.addEventListener('pointerlockerror',()=>{this.lockFailed=true})
    document.addEventListener('mousemove',e=>{
      if(game.isPaused())return
      if(this.locked)game.look(clamp(e.movementX,-230,230),clamp(e.movementY,-230,230))
      else if(this.drag){
        const dx=e.clientX-this.pointerX,dy=e.clientY-this.pointerY
        if(Math.abs(dx)+Math.abs(dy)>1)this.pointerMoved=true
        this.pointerX=e.clientX
        this.pointerY=e.clientY
        game.look(dx,dy)
      }
    })
    canvas.addEventListener('wheel',e=>{
      e.preventDefault()
      if(!game.isPaused())game.zoom(clamp(e.deltaY*(e.deltaMode===1?10:1),-110,110))
    },{passive:false})
    canvas.addEventListener('pointercancel',()=>this.clear())
    window.addEventListener('blur',()=>this.clear())
    document.addEventListener('visibilitychange',()=>{
      this.clear()
      if(this.suspended)return
      if(document.hidden)this.pausedByTab=game.pause()
      else if(this.pausedByTab){game.resume();this.pausedByTab=false}
    })
  }
  clear(){
    this.handlers.guide(false)
    this.primary=this.drag=this.orbit=false
    this.holdSince=-1
    this.initial.keys.length=0
    this.initial.x=this.initial.y=this.initial.zoom=0
    this.initial.wake=false
    this.held.clear()
    this.pending.clear()
    this.control=neutral()
  }
  sample() {
    if(this.drag&&!this.pointerMoved&&!this.primary&&this.holdSince>=0&&performance.now()-this.holdSince>=148){
      this.primary=true
      this.pending.add('primary')
    }
    const k=this.held
    const c=this.control
    c.thrust=Number(k.has('KeyW')||k.has('ArrowUp'))-Number(k.has('KeyS')||k.has('ArrowDown'))
    c.steer=Number(k.has('KeyA')||k.has('ArrowLeft'))-Number(k.has('KeyD')||k.has('ArrowRight'))
    c.climb=Number(k.has('Space'))-Number(k.has('KeyC'))
    c.run=k.has('ShiftLeft')||k.has('ShiftRight')
    c.creep=k.has('KeyX')
    c.focus=k.has('KeyF')
    c.primary=this.primary||k.has('KeyB')
    c.orbit=this.orbit
    c.pressed=this.pending.has('primary')||this.pending.has('KeyB')
    c.release=this.pending.has('release')
    c.use=k.has('KeyE')||this.pending.has('KeyE')
    c.call=this.pending.has('KeyR')
    c.azimuth=undefined
    this.pending.clear()
    return c
  }
}
