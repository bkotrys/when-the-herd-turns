import { FieldGuide } from './field-guide.ts'
import { Roster } from './roster.ts'
import { Vitals } from './vitals.ts'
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

export class Overlay {
  guide=panel('guide')
  strip=new QuickStrip()
  private vitals=new Vitals()
  highlight=panel('highlight')
  pause=panel('pause')
  transient=panel('notice')
  noticeLeft=0
  private field:FieldGuide
  private roster:Roster
  constructor(key:(code:string)=>void){
    this.roster=new Roster(key)
    this.field=new FieldGuide(this.guide,key,()=>this.strip.guide(false))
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
    const visible=this.strip.enabled&&!help&&!paused
    this.vitals.update(w.playerAnimal,visible&&!w.observer)
    this.roster.update(w,visible,follow)
    this.field.update(w,this.strip.enabled,help,paused,follow,dt)
  }
}
