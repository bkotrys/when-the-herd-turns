import {Input} from './controls/input.ts'
import {recordVisit} from './analytics.ts'

const opening=document.querySelector<HTMLElement>('#opening')!
const progress=(amount:number)=>opening.style.setProperty('--ready',String(amount))

async function start(){
  const params=new URLSearchParams(location.search)
  if(import.meta.env.DEV && params.has('studio')){
    opening.remove()
    await import('./studio.ts')
    return
  }
  if(import.meta.env.DEV && params.has('study')){
    opening.remove()
    await import('./study.ts')
    return
  }
  const canvas=document.querySelector<HTMLCanvasElement>('#world')!
  const input=new Input(canvas)
  performance.mark('valley.controls')
  if(import.meta.env.PROD)setTimeout(recordVisit,0)
  progress(.08)
  const {Game}=await import('./game.ts')
  progress(.2)
  const game=Game.open(canvas,input)
  await game.start(progress)
  // Controls and the live scene never wait for the art or the transition.
  progress(1)
  if(game.lens.reduced||import.meta.env.DEV&&params.has('fixed')){
    opening.remove()
  }else{
    opening.setAttribute('aria-hidden','true')
    const fade=opening.animate([{opacity:1},{opacity:0}],{duration:230,easing:'ease-out'})
    fade.onfinish=fade.oncancel=()=>opening.remove()
  }
}
start().catch(e=>{
  console.error(e)
  if(!opening.isConnected)document.body.append(opening)
  opening.classList.add('failed')
  opening.querySelector('.arrival-label span')!.textContent=e instanceof Error&&e.name==='GraphicsUnavailable'?
    e.message:'Could not load the valley. Check the game files and WebGL 2 support.'
  const retry=opening.querySelector('button')!
  retry.hidden=false
  retry.onclick=()=>location.reload()
})
