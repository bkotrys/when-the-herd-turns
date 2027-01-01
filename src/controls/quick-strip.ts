import type {World} from '../sim/world.ts'
import {readStrike} from '../sim/bite.ts'
import {guardPower} from '../sim/actions.ts'
import {challenger} from '../sim/rescue.ts'
import type {Input} from './input.ts'
import {quickControls,type Binding} from './hints.ts'

const pref='herd.controls'
const keyboard:Record<string,string[]>={
  W:['KeyW','ArrowUp'],A:['KeyA','ArrowLeft'],S:['KeyS','ArrowDown'],D:['KeyD','ArrowRight'],
  Space:['Space'],Shift:['ShiftLeft','ShiftRight']
}

function binding([code,label]:Binding){
  let keys=''
  if(code==='Mouse')keys='<span class="look-icon" aria-label="Mouse"></span>'
  else for(const key of code==='WASD'||code==='AD'||code==='FW'?[...code]:[code]){
    keys+='<kbd data-key="'+key+'">'+key+'</kbd>'
  }
  return '<span class="quick-key" data-bind="'+code+'">'+keys+'<span>'+label+'</span></span>'
}

export class QuickStrip {
  root=document.createElement('div')
  private keys=document.createElement('div')
  private button=document.createElement('button')
  private caps:HTMLElement[]=[]
  private prior=''
  private state=''
  private next=0
  private closing=0
  private pinned=false
  enabled=true
  constructor(){
    try{this.enabled=localStorage.getItem(pref)!=='off'}catch{/* storage can be disabled */}
    this.root.className='shortcuts'
    this.root.hidden=true
    this.root.setAttribute('role','group')
    this.root.setAttribute('aria-label','Controls')
    this.keys.className='quick-keys'
    this.button.type='button'
    this.button.setAttribute('aria-controls','guide')
    this.button.setAttribute('aria-keyshortcuts','H')
    this.button.title='Click or press H for controls. Hold H for a quick look.'
    this.button.onclick=()=>{
      this.guide(true)
      this.button.blur()
    }
    this.root.append(this.keys,this.button)
    document.body.append(this.root)
  }
  guide(toggle:boolean){
    const previous=this.pinned
    this.pinned=toggle&&!this.pinned
    return previous
  }
  toggle(){
    this.enabled=!this.enabled
    this.pinned=false
    try{localStorage.setItem(pref,this.enabled?'on':'off')}catch{/* session only */}
  }
  update(w:World,input:Input,follow:boolean,paused:boolean,aiming:boolean,selected:boolean){
    const held=input.held
    if(aiming||input.drag)this.pinned=false
    const help=held.has('KeyH')||this.pinned
    const hide=paused||!this.enabled||help&&!this.pinned
    if(this.root.hidden!==hide)this.root.hidden=hide
    if(hide)return help
    const expanded=String(this.pinned)
    if(this.button.getAttribute('aria-expanded')!==expanded){
      this.button.setAttribute('aria-expanded',expanded)
      this.button.innerHTML='<kbd>H</kbd>'+(this.pinned?'Close':'Help')
      this.keys.classList.toggle('concealed',this.pinned)
    }
    if(this.pinned)return true

    const a=w.playerAnimal
    const charging=a.heldGuard&&a.action==='brace'&&!w.observer&&!w.peaceful&&!aiming
    const warning=challenger(w,a)?.rescue?.committedAt
    const state=[a.id,a.action,charging,!!a.grip,a.queued,a.hit,!!a.recovery,warning,w.peaceful,w.observer,follow,aiming,selected].join('/')
    if(this.state!==state||w.time>=this.next){
      this.next=w.time+(a.kind==='rex'&&a.speed>2?.032:.12)
      this.state=state
      const strike=readStrike(w,a)
      const hints:Binding[]=aiming?[['Q',selected?'Release to switch':'Aim at an animal']]:quickControls(w,follow,strike?.cue??null)
      const opportunity=a.kind==='rex'&&(a.canAct||a.recovery>0)&&hints.some(([code,label])=>
        code==='B'&&(label==='Hold to grip'||label==='Bite now'||label==='Bite again'))
      this.keys.classList.toggle('strike-ready',opportunity)
      this.closing=opportunity?1:strike?.cue==='approach'&&a.canAct&&a.stamina>=.045?
        Math.max(0,1-strike.until/.56):0
      const content=hints.map(binding).join('')
      if(this.prior!==content){
        this.prior=content
        this.keys.innerHTML=content
        this.caps=Array.from(this.keys.querySelectorAll('kbd'))
      }
    }
    const progress=a.grip?1-a.grip.time/a.grip.limit:a.recovery?1-a.cooldown/a.recovery:this.closing
    if(a.eating&&!aiming&&!w.observer)this.keys.style.setProperty('--serving',a.progress.toFixed(3))
    else if(this.keys.style.length)this.keys.style.removeProperty('--serving')
    if(charging)this.keys.style.setProperty('--charge',guardPower(a).toFixed(3))
    else if(this.keys.style.length)this.keys.style.removeProperty('--charge')
    if(a.grip?.turn&&!aiming&&!w.observer)this.keys.style.setProperty('--twist',a.grip.torque.toFixed(3))
    else if(this.keys.style.length)this.keys.style.removeProperty('--twist')
    if(progress>0&&!aiming&&!w.observer&&!w.peaceful)this.keys.style.setProperty('--readiness',progress.toFixed(3))
    else if(this.keys.style.length)this.keys.style.removeProperty('--readiness')
    for(const key of this.caps){
      const code=key.dataset.key!
      const pressed=keyboard[code]?.some(k=>held.has(k))??(held.has('Key'+code)||code==='B'&&input.primary)
      key.classList.toggle('pressed',pressed)
    }
    return help
  }
}
