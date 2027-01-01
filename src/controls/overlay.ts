import { shoalBelow } from '../sim/shore.ts'
import { guidance } from './hints.ts'
import { QuickStrip } from './quick-strip.ts'
import type { World } from '../sim/world.ts'
import type { Animal } from '../sim/animal.ts'

function panel(name:string){
  const element=document.createElement('div')
  element.className=name
  element.hidden=true
  document.body.appendChild(element)
  return element
}
function row(name:string,keys:string) {
  return `<div class="binding"><span>${name}</span><kbd>${keys}</kbd></div>`
}
const actions={
  rex:'Bite · hold to grip',trike:'Gore · hold to charge',
  raptor:'Pounce',brachio:'Tail swing',ptera:'Catch fish',
  anky:'Brace · release to strike',para:'Rally herd',stego:'Tail strike',spino:'Hunt',
}

export class Overlay {
  guide=panel('guide')
  strip=new QuickStrip()
  highlight=panel('highlight')
  pause=panel('pause')
  transient=panel('notice')
  noticeLeft=0
  nextStatus=0
  private lastPage=''
  constructor(){
    this.guide.id='guide'
    this.guide.setAttribute('role','region')
    this.guide.setAttribute('aria-label','Controls')
    this.pause.innerHTML='<span>Paused</span> <small>Esc · Resume &nbsp; &nbsp; H · Controls</small>'
    this.transient.setAttribute('role','status')
  }
  show(text:string,time=1.6){
    this.transient.textContent=text
    this.noticeLeft=time
    this.transient.hidden=false
  }
  update(w:World,paused:boolean,help:boolean,preview:boolean,aim:Animal|undefined,at:{x:number,y:number},dt:number,follow:boolean){
    const hidePause=!paused||help
    const hideTarget=!preview||paused||help
    if(this.pause.hidden!==hidePause)this.pause.hidden=hidePause
    if(this.guide.hidden===help)this.guide.hidden=!help
    if(this.highlight.hidden!==hideTarget)this.highlight.hidden=hideTarget
    if(preview){
      const label=aim?aim.species.name+(aim.calf?' · calf':''):'Aim at an animal'
      if(this.highlight.textContent!==label)this.highlight.textContent=label
      this.highlight.classList.toggle('picked',!!aim)
      if(aim){
        this.highlight.style.setProperty('--across',50*at.x+'vw')
        this.highlight.style.setProperty('--above',-50*at.y+'vh')
      }
    }
    this.noticeLeft-=dt
    const hideNotice=this.noticeLeft<=0||help||preview||paused
    if(this.transient.hidden!==hideNotice)this.transient.hidden=hideNotice
    this.nextStatus-=dt
    if(!help){this.nextStatus=0;return}
    if(this.nextStatus>0)return
    this.nextStatus=.15
    const a=w.playerAnimal
    const nest=w.broods.eggInReach(w,a)
    const scent=a.reading
    const find=scent?w.animals[scent.source]:undefined
    const trace=scent&&find?(scent.stain?' · Blood trail · ':' · Track · ')+find.species.name+(find.calf?' (calf)':''):''
    const vitals=[['Health',a.vitality],['Stamina',a.stamina],['Food',1-a.hunger],['Water',1-a.thirst]] as const
    const page=`
      <small><span>${paused?'Paused · ':''}${w.survival?'Survival':'Exploration'}${w.peaceful?' · Peaceful':''}${trace}</span><kbd>H</kbd></small>
      <h1>${w.observer?'Wildlife camera':a.species.name}</h1>
      <p class="advice">${guidance(w,follow)}</p>
      <div class="stats">${vitals.map(([k,v])=>`<div>${k}<i style="--v:${Math.round(100*v)}%"></i></div>`).join('')}</div>
      <div class="bindings"><div>
      ${row('Move · look','W A S D · Mouse')}
      ${row(w.observer?'Faster · slower':'Sprint · stalk','Shift · X')}
      ${row('Free look · zoom','RMB · Scroll')}
      ${w.observer||a.kind==='ptera'?row('Climb · descend','Space · C'):''}
      ${w.observer?'':(w.peaceful&&a.kind!=='para'?'':row(a.kind==='spino'?(shoalBelow(w,a)?'Catch fish':'Claw strike'):actions[a.kind],'LMB / B'))+row(nest?'Tend nest · call':'Eat or drink · call','E · R')+row(a.kind==='anky'||a.kind==='stego'?'Look behind':'Focus senses','F')}
      </div><div>
      ${row('Aim and release to switch','Q')}
      ${row('Choose species · cycle','1 – 9')}
      <p>1 T. rex · 2 Triceratops · 3 Velociraptor<br>4 Brachiosaurus · 5 Pteranodon · 6 Ankylosaurus<br>7 Parasaurolophus · 8 Stegosaurus · 9 Spinosaurus</p>
      ${row(w.observer?'Follow · take control':'View · observe','V · O')}
      ${row('Survival · peaceful','M · P')}
      ${row('Sound · pause','K · Esc')}
      ${row(this.strip.enabled?'Hide controls':'Show controls','I')}
      </div></div>
    `
    if(this.lastPage!==page){
      this.lastPage=page
      this.guide.innerHTML=page
    }
  }
}
