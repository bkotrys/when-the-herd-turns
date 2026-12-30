import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

export const dir=path.resolve('.cache/review')
export async function desktop(run,options={}){
  const chrome=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true})
  const width=options.width||1280
  const height=options.height||720
  try {
    await mkdir(dir,{recursive:true})
    const context=await chrome.newContext({viewport:{width,height},deviceScaleFactor:1})
    const page=await context.newPage()
    const errors=[]
    page.on('console',m=>{
      if(m.type()==='error')errors.push(m.text())
      if(['error','warning'].includes(m.type()))console.log(m.text().slice(-1100))
    })
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message,e.stack?.slice(0,800))})
    page.on('response',response=>{if(response.status()>=400)errors.push([response.status(),response.url()])})
    const local=options.port||5182
    const path='/'+(options.query??(options.release?'':options.live?'?inspect':'?fixed'))
    if(options.before)await options.before(page)
    await page.goto('http://127.0.0.1:'+local+path)
    if(!options.release)await page.waitForFunction(()=>window.ready,null,{timeout:25000})
    const shot=async(name)=>page.screenshot({path:dir+'/'+name+'.jpg',quality:94})
    await run({page,shot,errors})
    if(errors.length)throw Error('Browser errors: '+errors.join('; ').slice(-700))
  }finally{await chrome.close()}
}

export async function step(page,frames) {
  return page.evaluate(count=>{
    const g=window.game
    for(let i=0;i<count;i++)g.frame(1/60)
    if(!count)g.frame(0)
    const w=g.world
    const a=w.playerAnimal
    return [w.time.toFixed(2),a.kind,a.id,a.action,a.x.toFixed(1),a.z.toFixed(1),
      w.observer?'observe':'play',g.lens.target(w)?.id,w.tracks.length]
  },frames)
}

export async function beginCapture(page,filename='run') {
  await mkdir('captures',{recursive:true})
  await page.evaluate(()=>{
    const canvas=document.querySelector('canvas')
    const stream=canvas.captureStream(30)
    const audio=window.game?.sound?.output?.stream.getAudioTracks()
    if(audio?.length)stream.addTrack(audio[0])
    const mimeType=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(s=>MediaRecorder.isTypeSupported(s))
    const rec=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:5600000})
    const chunks=[]
    rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
    rec.start(500)
    window.finishMovie=()=>new Promise(resolve=>{
      rec.onstop=async()=>{
        const reader=new FileReader()
        reader.onload=()=>resolve(reader.result.split(',')[1])
        reader.readAsDataURL(new Blob(chunks))
      }
      rec.stop()
    })
  })
  return async()=>{
    const media=await page.evaluate(()=>window.finishMovie())
    await writeFile('captures/'+filename+'.webm',Buffer.from(media,'base64'))
  }
}
