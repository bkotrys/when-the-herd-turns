import type {Animal} from '../sim/animal.ts'
import './vitals.css'

const glyphs={
  heart:'M12 21C9.2 18.5 2 14.1 2 8.2 2 2.8 8.7.7 12 6.1 15.3.7 22 2.8 22 8.2 22 14.1 14.8 18.5 12 21Z',
  bolt:'M13.45 1.65 3.48 13.42 10.64 13 8.31 22.35 20.55 9.41 13.18 9.89 16.77 1.65Z',
  drop:'M12 1C10.7 4.9 4.8 10.1 4.8 15A7.2 7.2 0 1 0 19.2 15C19.2 10.1 13.3 4.9 12 1ZM8.1 14.7Q8.6 18 11.6 19.1C8 20 6.9 16.9 8.1 14.7Z',
  fern:'M2 21C4 18.4 4.3 18.6 5.2 17 1.2 4.5 14.7 7.8 21.3 2 22 14.4 15.7 21.3 7 18.2L17.6 8.2Q8.7 13.4 3.3 22Z',
  meat:'M10 15C7 12 8.2 8.8 10.6 6.2C13.7 2.9 17.9 1.1 20.4 3.85 23.45 7 20.78 12 17.7 14.4Q14.3 17.85 10 15ZM8.1 14.78 5.2 17.66C2.5 16.42.58 20.8 4.18 20.51 4.7 24.44 9.06 22 7 19.6L10 16.54Q8.66 15.89 8.1 14.78Z',
  fish:'M1.1 6.3Q4.6 7.5 6.7 10.25 14.3 2.92 23.4 12 14.2 21.55 6.7 13.69 4.72 16.71 1.1 17.78 3.5 12 1.1 6.3ZM16.88 10.8A1.1 1.1 0 1 0 19.08 10.8 1.1 1.1 0 1 0 16.88 10.8Z',
}
export const names=['Health','Stamina','Food','Water'] as const
export function percent(a:Animal,i:number){
  const n=i===0?a.vitality:i===1?a.stamina:i===2?1-a.hunger:1-a.thirst
  return Math.round(100*Math.min(1,Math.max(0,n)))
}
export function emblem(a:Animal|undefined,i:number){
  const food=a?.species.diet
  return glyphs[i===0?'heart':i===1?'bolt':i===2?food==='crown'||food==='fern'?'fern':food==='fish'?'fish':'meat':'drop']
}
function meter(name:string,i:number){
  const arc='M10 36.08 A18.5 18.5 0 1 1 34 36.08'
  return `<div class="vital" data-stat="${name}" role="meter" aria-valuemin="0" aria-valuemax="100" aria-label="${name}">
    <svg viewBox="0 0 44 44" aria-hidden="true">
      <circle cx="22" cy="22" r="20" />
      <g fill="none" stroke-width="2.8" stroke-linecap="round">
        <path d="${arc}" stroke="#fff4"/>
        <path d="${arc}" pathLength="100" stroke="#fff2d6" class="lag"/>
        <path d="${arc}" pathLength="100" stroke="currentColor" class="fill"/>
      </g>
      <path transform="translate(11 9)" fill-rule="evenodd" class="symbol" d="${emblem(undefined,i)}"/>
    </svg>
    <span aria-hidden="true"></span>
  </div>`
}
export class Vitals {
  private root=document.createElement('div')
  private meters:HTMLElement[]
  private values=[-1,-1,-1,-1]
  private current?:Animal
  constructor(){
    this.root.className='vitals'
    this.root.hidden=true
    this.root.setAttribute('role','group')
    this.root.setAttribute('aria-label','Condition')
    this.root.innerHTML=names.map(meter).join('')
    document.body.append(this.root)
    this.meters=[...this.root.querySelectorAll<HTMLElement>('.vital')]
  }
  update(a:Animal,visible:boolean){
    if(this.root.hidden===visible)this.root.hidden=!visible
    if(!visible){this.current=undefined;return}
    const swap=a!==this.current
    if(swap){
      this.meters[2].querySelector('.symbol')!.setAttribute('d',emblem(a,2))
      this.current=a
    }
    for(let i=0;i<4;i++){
      const n=percent(a,i),last=this.values[i]
      if(!swap&&n===last)continue
      this.values[i]=n
      const m=this.meters[i]
      m.setAttribute('aria-valuenow',String(n))
      m.classList.toggle('empty',n===0)
      m.classList.toggle('low',n<=(i===0?32:20))
      // Trailing arc exposes the size of a hit. Never animate between animals.
      m.classList.toggle('loss',i===0&&!swap&&last>n)
      m.style.setProperty('--level',String(n))
      m.lastElementChild!.textContent=String(n)
    }
  }
}
