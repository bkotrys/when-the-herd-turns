import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

const label=process.argv[2]||'cold'
const move=process.argv.includes('--move')
const before=p=>p.addInitScript(()=>{
  window.framesLog=[]
  const record=()=>{window.framesLog.push(performance.now());requestAnimationFrame(record)}
  requestAnimationFrame(record)
  window.blocks=[]
  new PerformanceObserver(e=>{
    for(const entry of e.getEntries())window.blocks.push([Math.round(entry.startTime),Math.round(entry.duration)])
  }).observe({type:'longtask'})
})
await desktop(async ({page,shot})=>{
  const mark=n=>page.waitForFunction(name=>performance.getEntriesByName(name).length>0,'valley.'+n)
  if(move){
    await mark('controls')
    await page.keyboard.down('w')
    await page.mouse.move(364,241)
    await page.mouse.down({button:'right'})
    await page.mouse.move(231,281,{steps:2})
    await page.mouse.up({button:'right'})
  }
  await mark('live')
  if(!move)await shot(label+'-initial')
  else await page.waitForTimeout(380)
  if(move)await page.keyboard.up('w')
  await page.waitForTimeout(1690)
  const info=await page.evaluate(()=>{
    const gl=document.querySelector('canvas').getContext('webgl2')
    const debug=gl.getExtension('WEBGL_debug_renderer_info')
    const all=performance.getEntriesByType('resource')
    const pictures=all.filter(r=>r.name.endsWith('glb')||r.name.endsWith('.webp'))
    return {
      renderer:debug&&gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
      res:[gl.drawingBufferWidth,gl.drawingBufferHeight],
      local:all.every(r=>new URL(r.name).origin===location.origin||r.name.startsWith('data:')),
      globals:window.game!==undefined,
      timing:Object.fromEntries(performance.getEntriesByType('mark').filter(m=>m.name.startsWith('valley.')).map(m=>[m.name.slice(7),Math.round(m.startTime)])),
      resources:all.length,mb:(all.reduce((a,r)=>a+r.transferSize,0)/1e6).toFixed(2),
      firstLastAsset:[Math.round(Math.min(...pictures.map(r=>r.startTime))),Math.round(Math.max(...pictures.map(r=>r.responseEnd)))],
      blocks:window.blocks,
      frames:window.framesLog.slice(0,18).map(Math.round),
      exposed:!!document.querySelector('.guide:not([hidden]), .notice:not([hidden])')
    }
  })
  console.log(info)
  assert.ok(info.local&&!info.globals&&!info.exposed)
  await shot(label+'-ready')
},{release:true,port:Number(process.env.PORT)||4192,width:1920,height:1080,before})
