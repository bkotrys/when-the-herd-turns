import {species,traits} from '../sim/species.ts'
import type {World} from '../sim/world.ts'
import './roster.css'

/** One shared choice per species, including the flyer. The active ring
 * always follows possession, even after Q, a death or a guide selection. */
export class Roster {
  private root=document.createElement('div')
  private caption=document.createElement('span')
  private buttons:HTMLButtonElement[]
  private active=-2
  private checkAt=0
  private current=''
  constructor(key:(code:string)=>void){
    const row=this.root
    row.className='roster'
    row.setAttribute('role','group')
    row.setAttribute('aria-label','Switch animal')
    row.hidden=true
    this.buttons=species.map((kind,i)=>{
      const button=document.createElement('button')
      const name=traits[kind].name
      button.type='button'
      button.dataset.kind=kind
      button.setAttribute('aria-label',name)
      button.setAttribute('aria-keyshortcuts',String(i+1))
      button.setAttribute('aria-pressed','false')
      button.title=name+' ('+(i+1)+')'
      button.style.setProperty('--face',i%3*50+'% '+Math.floor(i/3)*50+'%')
      button.innerHTML='<span class="likeness"></span><kbd>'+(i+1)+'</kbd>'
      button.onclick=e=>{
        if(e.detail)button.blur()
        key('Digit'+(i+1))
      }
      row.append(button)
      return button
    })
    this.caption.className='active-animal'
    this.caption.setAttribute('role','status')
    row.append(this.caption)
    document.body.append(row)
  }
  update(w:World,visible:boolean,follow:boolean){
    if(this.root.hidden===visible)this.root.hidden=!visible
    if(!visible){this.checkAt=0;return}
    const a=w.playerAnimal
    const active=w.observer||!a.alive?-1:species.indexOf(a.kind)
    if(active!==this.active){
      if(this.active>=0)this.buttons[this.active].setAttribute('aria-pressed','false')
      if(active>=0)this.buttons[active].setAttribute('aria-pressed','true')
      this.active=active
      this.checkAt=0
    }
    const label=active<0?w.observer&&follow?'Following '+a.species.name:'Observer':
      a.species.name+(a.calf?' · calf':'')
    if(label!==this.current){
      this.current=label
      this.caption.textContent=label
    }
    if(w.time<this.checkAt)return
    this.checkAt=w.time+.31
    for(let i=0;i<species.length;i++){
      const button=this.buttons[i]
      const live=w.animals.some(v=>v.kind===species[i]&&v.alive)
      if(button.disabled===live){
        button.disabled=!live
        button.title=traits[species[i]].name+(live?' ('+(i+1)+')':' · no survivors')
      }
    }
  }
}
