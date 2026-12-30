import { shoalBelow } from '../sim/shore.ts'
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
  rex:'Ugryzienie',trike:'Uderzenie · przytrzymaj, by szarżować',
  raptor:'Skok na ofiarę',brachio:'Zamach ogonem',ptera:'Łowienie ryb',
  anky:'Pancerz · zwolnij, by uderzyć',para:'Zwołaj stado',stego:'Cios kolcami',spino:'Polowanie',
}

export class Overlay {
  guide=panel('guide')
  highlight=panel('highlight')
  pause=panel('pause')
  transient=panel('notice')
  noticeLeft=0
  nextStatus=0
  constructor(){
    this.pause.innerHTML='<span>Pauza</span> <small>Wznów grę klawiszem Esc</small>'
    this.transient.setAttribute('role','status')
  }
  show(text:string,time=1.6){
    this.transient.textContent=text
    this.noticeLeft=time
    this.transient.hidden=false
  }
  update(w:World,paused:boolean,help:boolean,preview:boolean,aim:Animal|undefined,at:{x:number,y:number},dt:number){
    this.pause.hidden=!paused
    this.guide.hidden=!help||paused
    this.highlight.hidden=!preview||paused
    if(preview){
      const label=aim?aim.species.name+(aim.calf?' · młode':''):'Spójrz na zwierzę'
      if(this.highlight.textContent!==label)this.highlight.textContent=label
      this.highlight.classList.toggle('picked',!!aim)
      if(aim){
        this.highlight.style.setProperty('--across',50*at.x+'vw')
        this.highlight.style.setProperty('--above',-50*at.y+'vh')
      }
    }
    this.noticeLeft-=dt
    this.transient.hidden=this.noticeLeft<=0||help||preview||paused
    this.nextStatus-=dt
    if(!help){this.nextStatus=0;return}
    if(this.nextStatus>0)return
    this.nextStatus=.15
    const a=w.playerAnimal
    const nest=w.broods.list.find(n=>n.kind===a.kind&&n.chick<0&&Math.hypot(n.x-a.x,n.z-a.z)<a.species.feedReach*a.size+2)
    const scent=a.reading
    const find=scent?w.animals[scent.source]:undefined
    const trace=scent&&find?' · Ślad · '+find.species.name+(find.calf?' (młode)':''):''
    const vitals=[['Zdrowie',a.vitality],['Siła',a.stamina],['Sytość',1-a.hunger],['Nawodnienie',1-a.thirst]] as const
    this.guide.innerHTML=`
      <small>${w.survival?'Przetrwanie':'Eksploracja'}${w.peaceful?' · Spokój':''}${trace}</small>
      <h1>${w.observer?'Obserwacja':a.species.name}</h1>
      <div class="stats">${vitals.map(([k,v])=>`<div>${k}<i style="--v:${Math.round(100*v)}%"></i></div>`).join('')}</div>
      <div class="bindings"><div>
      ${row('Ruch · rozglądanie','W A S D · mysz')}
      ${row(w.observer?'Szybciej · wolniej':'Szybciej · cicho','Shift · X')}
      ${row('Swobodne spojrzenie · zoom','PPM · kółko')}
      ${w.observer||a.kind==='ptera'?row('W górę · w dół','Spacja · C'):''}
      ${w.observer?'':row(a.kind==='spino'?(shoalBelow(w,a)?'Chwyć rybę':'Cios pazurami'):actions[a.kind],'LPM / B')+row(nest?'Doglądaj gniazda · zawołaj':'Jedz lub pij · zawołaj','E · R')+row(a.kind==='anky'||a.kind==='stego'?'Obserwuj za ogonem':'Wyostrz zmysły','F')}
      </div><div>
      ${row('Wyceluj i puść, by przejąć','Q')}
      ${row('Gatunki · kolejny osobnik','1 – 9')}
      <p>1 Tyranozaur · 2 Triceratops · 3 Welociraptor<br>4 Brachiozaur · 5 Pteranodon · 6 Ankylozaur<br>7 Parazaurolof · 8 Stegozaur · 9 Spinozaur</p>
      ${row(w.observer?'Śledź · wróć do zwierzęcia':'Perspektywa · obserwacja','V · O')}
      ${row('Przetrwanie · spokój','M · P')}
      ${row('Dźwięk · pauza','K · Esc')}
      </div></div>
    `
  }
}
