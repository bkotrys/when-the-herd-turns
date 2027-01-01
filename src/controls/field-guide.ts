import type {World} from '../sim/world.ts'
import type {Animal} from '../sim/animal.ts'
import {species,traits,type Kind} from '../sim/species.ts'
import {riverDanger,shoalBelow} from '../sim/shore.ts'
import {guidance,useHint} from './hints.ts'
import {names,percent,emblem} from './vitals.ts'
import './field-guide.css'

const tabs=['Controls','Animals','Survival'] as const
const moves:Record<Kind,string>={
  rex:'Bite · hold to grip',trike:'Brace · release to charge',raptor:'Pounce',brachio:'Swing tail',
  ptera:'Catch fish',anky:'Guard · release to strike',para:'Rally the herd',stego:'Strike with tail',spino:'Claw strike'
}
const diets={meat:'Carnivore',fern:'Herbivore',crown:'Herbivore',fish:'Fish eater'}
const icons=[
  '<path d="M2 5h20v14H2zM5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1M9 15h6"/>',
  '<path d="m3 5 5.8 5L12 2l2.2 8L21 5l-4.9 9.2L15 18l-3 3-3-3-1.1-3.8Z"/>',
  '<path d="M2 12h5l3-9 4.5 18L17 12h5"/>'
]
function icon(i:number){
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[i]}</svg>`
}
function line(label:string,keys:string,extra=''){
  return `<div class="binding"><span>${label}</span><div>${extra}${keys.split(' ').map(k=>'<kbd>'+k.replace('_',' ')+'</kbd>').join('')}</div></div>`
}
function controls(w:World,enabled:boolean,follow:boolean){
  const a=w.playerAnimal,kind=a.kind
  const attacking=!w.peaceful||kind==='para'
  const bite=kind==='spino'?(riverDanger(w,a)?'Hold to counter':shoalBelow(w,a)?'Catch fish':moves[kind]):moves[kind]
  const focus=kind==='anky'||kind==='stego'?'Look behind':kind==='brachio'?'Find leaves':'Focus senses'
  const offer=useHint(w)
  const fly=w.observer||kind==='ptera'
  return `
    <div class="action-keys">
      ${w.observer?'':(attacking?line(bite,'B','<kbd>Left click</kbd> or '):'')+
        line(offer||'Eat, drink or tend nest','E')+line(focus,'F','Hold ')+line(a.calf?'Call parent':'Call','R')}
      ${line('Switch animal','Q','Aim and release ')}
      ${line('Choose species','1–9')}
    </div>
    <div class="general-keys">
      ${line('Move','W A S D')}
      ${line(w.observer?'Faster · slower':'Sprint · stalk','Shift X')}
      ${fly?line(w.observer||a.air?'Climb · descend':'Take off · land','Space C'):''}
      ${line('Look · orbit · zoom','Mouse RMB Wheel')}
      ${line(w.observer?(follow?'Free flight · take control':'Follow · take control'):'Change view · observe','V O')}
      ${line(enabled?'Hide controls':'Show controls','I')}
      ${line('Sound · pause','K Esc')}
    </div>`
}
function care(a:Animal,w:World){
  const need=w.survival&&!w.peaceful
  const meal={
    rex:'Face a fallen animal and press E to feed.',raptor:'Press E near a carcass or a nest with eggs.',
    spino:'Hold F to find fish in the shallows. Press B to catch one.',
    ptera:'Fly low over a shoal and press B to catch a fish.',
    brachio:'Hold F and walk toward a branch. Press E to strip leaves.',
    trike:'',anky:'',para:'',stego:'',
  }[a.kind]||'Face a patch of ferns and press E to graze.'
  return [
    need?'Stay fed and hydrated. Avoid another hit for 12 seconds to start healing.':'Avoid another hit for 12 seconds to start healing.',
    a.kind==='ptera'?'Glide or land to regain stamina.':'Release Shift and slow down to regain stamina.',
    w.peaceful&&a.species.diet==='fish'?'Turn off Peaceful to catch fish.':meal,
    (a.kind==='ptera'?'Land beside the river. ':'')+'Stop at the water’s edge and press E to drink.'
  ]
}
function status(a:Animal,i:number){
  return `<svg aria-hidden="true" viewBox="0 0 24 24"><path fill-rule="evenodd" d="${emblem(a,i)}"/></svg>`
}

export class FieldGuide {
  private root:HTMLElement
  private panel=0
  private buttons:HTMLButtonElement[]=[]
  private bodies:HTMLElement[]=[]
  private ready=false
  private prior=''
  private priorCare=''
  private animal?:Kind
  private refresh=0
  constructor(root:HTMLElement,key:(code:string)=>void,close:()=>void){
    this.root=root
    root.id='guide'
    root.setAttribute('role','region')
    root.setAttribute('aria-label','Field guide')
    root.addEventListener('click',e=>{
      const button=(e.target as Element).closest('button')
      if(!button)return
      if(e.detail)button.blur()
      const {tab,command}=button.dataset
      if(tab!==undefined){this.openTab(+tab);return}
      if(command)key(command)
      if(!command||command.startsWith('Digit'))close()
      this.refresh=0
    })
    window.addEventListener('keydown',e=>{
      if(root.hidden||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return
      const focus=this.buttons.includes(e.target as HTMLButtonElement)
      const dir=e.code==='BracketRight'||(focus&&e.code==='ArrowRight')?1:e.code==='BracketLeft'||(focus&&e.code==='ArrowLeft')?-1:0
      if(!dir)return
      e.preventDefault()
      e.stopPropagation()
      this.openTab((this.panel+dir+tabs.length)%tabs.length)
      if(focus)this.buttons[this.panel].focus()
    },true)
  }
  private init(){
    this.ready=true
    this.root.innerHTML=`
      <header class="specimen">
        <img alt="" class="portrait">
        <button type="button" class="guide-close" aria-label="Close guide" aria-keyshortcuts="H"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 3l10 10M13 3 3 13"/></svg></button>
        <div class="guide-intro">
          <div class="field-name">${icon(1)}<span>Field guide</span></div>
          <h1></h1>
          <div class="identity"></div>
        </div>
      </header>
      <div class="readings">${names.map(name=>`<div data-stat="${name}"><span>${name}</span><b></b></div>`).join('')}</div>
      <div class="sections" role="tablist" aria-label="Guide pages">
        ${tabs.map((name,i)=>`<button role="tab" type="button" id="field-tab-${i}" aria-controls="field-page-${i}" data-tab="${i}">${icon(i)}${name}</button>`).join('')}
      </div>
      <div class="field-pages">
        ${[
          '<p class="advice"></p><div class="bindings"></div>',
          `<p class="choose-animal">Pick an animal or press its number. Choose it again to cycle through the herd.</p>
          <div class="choices">${species.map((kind,i)=>`<button type="button" data-command="Digit${i+1}" aria-keyshortcuts="${i+1}">
            <img alt="" data-kind="${kind}"><kbd>${i+1}</kbd><span>${traits[kind].name}</span>
          </button>`).join('')}</div>`,
          `<div class="modes">
            <button type="button" data-command="KeyM" aria-keyshortcuts="M"><kbd>M</kbd> Survival<i></i></button>
            <button type="button" data-command="KeyP" aria-keyshortcuts="P"><kbd>P</kbd> Peaceful<i></i></button>
          </div><p class="mode-detail"></p>
          <div class="care-notes"></div>`,
        ].map((text,i)=>`<div class="field-page" id="field-page-${i}" role="tabpanel" aria-labelledby="field-tab-${i}">${text}</div>`).join('')}
      </div>`
    this.buttons=[...this.root.querySelectorAll<HTMLButtonElement>('[role=tab]')]
    this.bodies=[...this.root.querySelectorAll<HTMLElement>('[role=tabpanel]')]
    this.openTab(0)
  }
  private openTab(page:number){
    this.panel=page
    for(let i=0;i<tabs.length;i++){
      const on=i===page
      this.buttons[i].setAttribute('aria-selected',String(on))
      this.buttons[i].tabIndex=on?0:-1
      this.bodies[i].hidden=!on
    }
    if(page===1)for(const img of this.bodies[1].querySelectorAll('img')){
      if(!img.hasAttribute('src'))img.src='/field/'+img.dataset.kind+'.webp'
    }
    this.refresh=0
  }
  update(w:World,enabled:boolean,shown:boolean,paused:boolean,follow:boolean,dt:number){
    if(!shown){
      if(!this.root.hidden){
        this.root.hidden=true
        this.openTab(0)
      }
      return
    }
    if(!this.ready)this.init()
    const a=w.playerAnimal
    this.refresh-=dt
    if(this.refresh>0&&this.animal===a.kind&&!this.root.hidden)return
    this.refresh=.113
    this.root.hidden=false
    const get=(sel:string)=>this.root.querySelector<HTMLElement>(sel)!
    const text=(sel:string,s:string)=>{
      const el=get(sel)
      if(el.textContent!==s)el.textContent=s
    }
    if(this.animal!==a.kind){
      this.animal=a.kind
      this.root.querySelector<HTMLImageElement>('.portrait')!.src='/field/'+a.kind+'.webp'
    }
    text('h1',w.observer?'Wildlife camera':a.species.name)
    const trace=a.reading&&w.animals[a.reading.source]
    const mode=w.survival?'Survival':'Exploration'
    const detail=w.observer?(follow?'Following':'Free flight'):trace?(a.reading!.stain?'Blood trail':'Tracks')+' · '+trace.species.name:
      (a.calf?'Calf':diets[a.species.diet])+' · '+(w.peaceful?'Peaceful':mode)
    text('.identity',paused?'Paused · '+mode:detail)
    const stats=get('.readings')
    if(stats.hidden!==w.observer)stats.hidden=w.observer
    if(!w.observer)names.forEach((name,i)=>{
      const b=get('[data-stat="'+name+'"] b')
      const v=percent(a,i)+'%'
      if(b.textContent!==v||b.dataset.kind!==a.kind){
        b.dataset.kind=a.kind
        b.innerHTML=status(a,i)+v
      }
    })
    if(this.panel===0){
      text('.advice',guidance(w,follow))
      const html=controls(w,enabled,follow)
      if(html!==this.prior){
        this.prior=html
        get('.bindings').innerHTML=html
      }
    }else if(this.panel===1){
      this.bodies[1].querySelectorAll('button').forEach((button,i)=>{
        const selected=!w.observer&&species[i]===a.kind
        if(button.getAttribute('aria-pressed')!==String(selected))button.setAttribute('aria-pressed',String(selected))
        const inactive=!w.animals.some(v=>v.alive&&v.kind===species[i])
        if(button.disabled!==inactive)button.disabled=inactive
      })
    }else{
      const info=w.peaceful?'Peaceful turns off attacks, hunger and thirst.':w.survival?
        'Food and water drop over time. An empty reserve costs health.':'In Exploration, your food and water stay steady. Turn on Survival to manage both.'
      text('.mode-detail',info)
      const notes=care(a,w)
      const context=a.kind+':'+w.survival+':'+w.peaceful
      if(context===this.priorCare)return
      this.priorCare=context
      get('.care-notes').innerHTML=names.map((name,i)=>`<div data-stat="${name}">${status(a,i)}<div><b>${name}</b><p>${notes[i]}</p></div></div>`).join('')
      this.bodies[2].querySelectorAll('button').forEach((button,i)=>{
        const on=String(i?w.peaceful:w.survival)
        if(button.getAttribute('aria-pressed')!==on)button.setAttribute('aria-pressed',on)
      })
    }
  }
}
