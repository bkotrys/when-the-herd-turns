import {desktop,beginCapture} from './browser.mjs'

// A real uninterrupted wildlife watch. Time and weather advance on the normal
// game loop. Collect diagnostics only and record a passage of the front.
const label=process.argv[2]||'rain'
const duration=Number(process.argv[3])||177
const width=Number(process.env.WIDTH)||1440,height=Math.round(width*9/16)
await desktop(async ({page,shot})=>{
  const k=page.keyboard
  await k.press('Shift')
  const to=seconds=>page.waitForFunction(t=>window.game.world.time>=t,seconds,{timeout:55000})
  const sample=async()=>{
    console.log(await page.evaluate(()=>{
      const g=window.game,w=g.world,s=w.weather
      const names=['rex','trike','raptor','brachio','ptera','anky','para','stego','spino']
      const line=a=>[a.id,a.behavior,Math.round(a.x),Math.round(a.z),a.action,Math.round(a.vitality*100),+a.stuck.toFixed(1)].join(' ')
      return {
        time:+w.time.toFixed(2),weather:[s.storm,s.rain,s.flood,s.wet].map(v=>+v.toFixed(2)),
        alive:names.map(kind=>w.animals.filter(a=>a.alive&&a.kind===kind).length),
        near:w.animals.filter(a=>a.id<8).map(line),stuck:w.animals.filter(a=>a.stuck>2.12).map(line),
        tracks:w.tracks.length,observation:w.observer,thunder:w.storms,
        memory:[Math.round(performance.memory.usedJSHeapSize/1048576),g.renderer.info.memory]
      }
    }))
  }
  let finish
  for(const t of [0,5,12,22,44,60,78,95,114,119.7,125,133,145,152,163,171,180,210,239,265,299,320]){
    if(t>duration)break
    await to(t)
    await sample()
    if(t>0&&(!finish||t>151))await shot(label+'-watch-'+Math.floor(t))
    if(t===119.7&&process.argv.includes('--film'))finish=await beginCapture(page,label+'-front')
    if(t===152&&finish){await finish();finish=null}
  }
  if(finish)await finish()
  await to(duration)
  await sample()
},{live:true,width,height})
