import {desktop} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

// Wall-clock input seconds. New browser, real WASD, no screenshots,
// recording, diagnostics query or altered game clock during the route.
const route=[
  [.94,'+w'],[.94,'+Shift'],[2.39,'-w'],[2.39,'-Shift'],[2.39,'+q'],[2.49,'-q'],
  [2.83,'+b'],[3.46,'-b'],[5.72,'5'],[7,'+Space'],[8.75,'-Space'],[9.9,'+a'],
  [11.4,'-a'],[11.53,'+w'],[14.18,'-w'],[14.47,'+c'],[15.74,'-c'],
  [16.4,'4'],[17.45,'+e'],[19.3,'-e'],[19.67,'v'],[21.56,'+w'],[22.85,'+d'],
  [24.9,'-d'],[25.25,'v'],[27.26,'-w'],[27.61,'3'],[28.84,'+f'],[30.11,'-f'],
  [30.11,'b'],[31.43,'+d'],[31.45,'+w'],[32.04,'-d'],[32.1,'+Shift'],[34.66,'-Shift'],
  [34.8,'v'],[37,'-w'],[38,'v'],[38.5,'1'],[40,'o'],[40.61,'+w'],[41.16,'+Space'],
  [42.39,'-Space'],[43.2,'+Shift'],[46.72,'+Space'],[47.93,'-w'],[48.11,'+d'],
  [49.24,'-Space'],[50.07,'-d'],[50.31,'+s'],[53.8,'-s'],[54.22,'-Shift'],
  [54.5,'o'],[56.18,'2'],[57.31,'r'],[58.5,'1']
]
const label=process.argv[2]||'route'
const duration=Number(process.env.SECONDS_TO_TEST)||60
await desktop(async ({page})=>{
  await page.waitForFunction(()=>performance.getEntriesByName('valley.live').length>0)
  // Keep the ordinary benchmark independent of the sampling profiler.
  const cdp=process.argv.includes('--profile')?await page.context().newCDPSession(page):null
  let origin
  if(cdp){
    await cdp.send('Performance.enable')
    await cdp.send('Profiler.enable')
    await cdp.send('Profiler.setSamplingInterval',{interval:1500})
    await cdp.send('Profiler.start')
    const times=await cdp.send('Performance.getMetrics')
    origin=times.metrics.find(m=>m.name==='NavigationStart').value*1e6
  }
  await page.keyboard.press('Shift')
  const header=await page.evaluate(()=>{
    const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl2')
    const debug=gl.getExtension('WEBGL_debug_renderer_info')
    const timeline={t:0,log:[],size:[],long:[],start:0,last:0,done:false,width:0,height:0}
    if(PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')){
      new PerformanceObserver(entries=>{
        for(const entry of entries.getEntries()){
          timeline.long.push({
            t:+((entry.startTime-timeline.start)*.001).toFixed(3),
            ms:Math.round(entry.duration),js:entry.scripts.map(s=>[s.invoker,Math.round(s.duration),Math.round(s.forcedStyleAndLayoutDuration)])
          })
        }
      }).observe({type:'long-animation-frame'})
    }
    window.route=timeline
    const poll=()=>{
      const now=performance.now(),p=timeline
      if(!p.start)p.last=p.start=now
      p.t=(now-p.start)*.001
      if(now>p.last)p.log.push([p.t,now-p.last])
      p.last=now
      // Report the dimensions the scene is shaded at. The final display
      // transform keeps the canvas itself at presentation resolution.
      const scale=Number(canvas.dataset.renderScale)||1
      const w=Math.floor(canvas.width*scale),h=Math.floor(canvas.height*scale)
      if(p.width!==w||p.height!==h){
        p.width=w;p.height=h
        p.size.push([p.t,p.width,p.height])
      }
      if(!p.done)requestAnimationFrame(poll)
    }
    requestAnimationFrame(poll)
    return {
      renderer:debug&&gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
      agent:navigator.userAgent.split('Chrome/').at(-1).split(' ')[0],
      marks:Object.fromEntries(performance.getEntriesByType('mark').filter(m=>m.name.startsWith('valley.')).map(m=>[m.name.slice(7),Math.round(m.startTime)])),
      testGlobals:Boolean(window.game||window.valleySnapshot)
    }
  })
  console.log(header)
  assert.ok(!header.testGlobals)
  const wait=t=>page.waitForFunction(v=>window.route.t>=v,t,{timeout:(duration+5)*1000})
  for(const [t,key] of route){
    if(t>duration)break
    await wait(t)
    if(key[0]==='+')await page.keyboard.down(key.slice(1))
    else if(key[0]==='-')await page.keyboard.up(key.slice(1))
    else await page.keyboard.press(key)
  }
  await wait(duration)
  const {log,size,t,long,start}=await page.evaluate(()=>{window.route.done=true;return window.route})
  if(cdp){
    const {profile}=await cdp.send('Profiler.stop')
    const offset=(profile.startTime-origin)*.001-start
    await writeFile('.cache/review/'+label+'.cpuprofile',JSON.stringify(profile))
    const frames=profile.nodes.map(n=>[n.id,n.callFrame])
    const index=new Map(frames)
    let ms=offset
    const samples=profile.samples.map((id,i)=>[ms+=profile.timeDeltas[i]*.001,index.get(id)])
    for(const [at,len] of log.filter(row=>row[1]>40).slice(0,8)){
      const end=at*1000
      const counts=new Map()
      for(const [when,fn] of samples)if(when>=end-len&&when<=end){
        const key=(fn.functionName||'anon')+' '+fn.url.split('/').at(-1)+':'+fn.lineNumber+':'+fn.columnNumber
        counts.set(key,(counts.get(key)||0)+1)
      }
      console.log(at.toFixed(3),len.toFixed(2),[...counts].sort((a,b)=>b[1]-a[1]).slice(0,5))
    }
  }
  if(long.length)console.log('long frames',JSON.stringify(long.slice(0,8)))
  await writeFile('.cache/review/'+label+'-route.json',JSON.stringify({header,size,log,long}))
  const intervals=log.map(p=>p[1]).sort((a,b)=>a-b)
  const n=intervals.length
  const get=q=>intervals[Math.floor(q*n)]
  const fix=v=>+v.toFixed(2)
  console.log({
    resolution:size,total:fix(t),frames:n,average:fix(n/t),medianFps:fix(1000/get(.5)),
    medianMs:fix(get(.5)),p95:fix(get(.95)),p99:fix(get(.99)),max:fix(intervals.at(-1)),
    over33:intervals.filter(m=>m>33.5).length,over50:intervals.filter(m=>m>50).length,
    worst:log.sort((a,b)=>b[1]-a[1]).slice(0,6).map(row=>row.map(fix))
  })
},{release:true,port:Number(process.env.PORT)||4192,width:1920,height:1080})
