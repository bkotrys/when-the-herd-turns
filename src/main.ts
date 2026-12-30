import './style.css'
import {Input} from './controls/input.ts'

async function start(){
  if(import.meta.env.DEV && new URLSearchParams(location.search).has('studio')){
    await import('./studio.ts')
    return
  }
  if(import.meta.env.DEV && new URLSearchParams(location.search).has('study')){
    await import('./study.ts')
    return
  }
  const canvas=document.querySelector<HTMLCanvasElement>('#world')!
  const input=new Input(canvas)
  performance.mark('valley.controls')
  const {Game}=await import('./game.ts')
  const game=new Game(canvas,input)
  await game.start()
}
start().catch(e=>{
  console.error(e)
  const warning=document.createElement('p')
  warning.textContent='Nie udało się otworzyć doliny. Sprawdź WebGL 2 i przygotowanie plików gry, a następnie odśwież stronę.'
  warning.style.cssText='position:fixed;top:45%;width:100%;text-align:center'
  document.body.append(warning)
})
