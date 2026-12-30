import {desktop,beginCapture} from './browser.mjs'

const label=process.argv[2]||'cover'
const video=process.argv.includes('--film')
const width=Number(process.env.WIDTH)||1920
const route=process.argv[3]&&!process.argv[3].startsWith('-')?process.argv[3]:'woods'
const routes={
  woods:[
    [0,'Digit3'],[1.2,'+KeyW'],[1.6,'+KeyD'],[2.48,'-KeyD'],[2.75,'+ShiftLeft'],[5.5,'-ShiftLeft'],[5.66,'KeyV'],
    [7.6,'-KeyW'],[7.93,'KeyV'],[8.51,'Digit5'],[9.76,'+Space'],[10.3,'+KeyA'],
    [11.54,'-KeyA'],[12.71,'-Space'],[13.39,'+KeyW'],[14.3,'+KeyD'],[16.2,'-KeyD'],[18,'-KeyW'],
  ],
  crossing:[
    [0,'Digit2'],[.47,'+KeyW'],[.91,'+KeyA'],[1.56,'-KeyA'],[3.51,'+ShiftLeft'],[5.82,'-ShiftLeft'],
    [6.95,'-KeyW'],[7.3,'KeyV'],[8.77,'KeyV'],[9.12,'Digit5'],[10.5,'+Space'],[12.71,'-Space'],
    [15.16,'Digit4'],[16.61,'+KeyW'],[19.8,'-KeyW']
  ],
  explorer:[
    [0,'KeyO'],[.49,'+KeyW'],[1.82,'+Space'],[2.89,'-Space'],[3.1,'+ShiftLeft'],[6.28,'+Space'],
    [7.2,'-KeyW'],[7.52,'+KeyD'],[8.91,'-Space'],[10.35,'-KeyD'],[10.53,'+KeyS'],
    [14.08,'-KeyS'],[14.33,'-ShiftLeft'],[14.5,'KeyO'],[17.11,'end']
  ]
}
routes.vault=[...routes.woods.slice(0,5),[4.64,'KeyB'],...routes.woods.slice(5)]
await desktop(async ({page})=>{
  const k=page.keyboard
  await k.press('Shift')
  const finish=video?await beginCapture(page,label+'-'+route):null
  await page.evaluate(()=>{
    const g=window.game
    window.probe={frames:[],cpu:[],sample:[],trace:[],start:g.world.time,last:0}
    const render=g.render.bind(g)
    g.render=(dt)=>{
      const p=window.probe
      const start=performance.now()
      const a=g.world.playerAnimal
      const sec=g.world.time-p.start
      render(dt)
      const t=performance.now()
      if(p.last&&sec>.26){
        p.frames.push(t-p.last)
        p.cpu.push(t-start)
        p.trace.push([+sec.toFixed(3),+(t-p.last).toFixed(2),+(t-start).toFixed(2),a.id])
      }
      if(sec>=p.sample.length){
        const info=g.renderer.info
        p.sample.push([+sec.toFixed(1),a.id,Math.round(a.x),Math.round(a.z),a.action,
          Math.round(info.render.triangles/100000)/10,info.render.calls,Math.round(performance.memory.usedJSHeapSize/1048576)])
      }
      p.last=t
    }
  })
  for(const [time,cmd] of routes[route]){
    if(time)await page.waitForFunction(t=>window.game.world.time-window.probe.start>=t,time,{timeout:20000})
    const keys={ShiftLeft:'Shift',Space:'Space'}
    const key=cmd.replace(/^[+-]/,'')
    if(cmd==='end')break
    if(cmd[0]==='+')await k.down(keys[key]??key)
    else if(cmd[0]==='-')await k.up(keys[key]??key)
    else await k.press(key)
  }
  if(finish)await finish()
  console.log(await page.evaluate(()=>{
    const p=window.probe
    const calc=list=>{
      list.sort((a,b)=>a-b)
      return [.5,.95,.99,.99999].map(c=>+list[Math.floor(list.length*c)].toFixed(2))
    }
    const avg=1000*p.frames.length/p.frames.reduce((a,b)=>a+b,0)
    return {start:window.game.firstDraw,meanFps:+avg.toFixed(1),times:calc(p.frames),cpu:calc(p.cpu),worst:p.trace.sort((a,b)=>b[1]-a[1]).slice(0,4),
      samples:p.sample.map(t=>t.join(' '))}
  }))
},{live:true,width,height:Math.round(width*9/16)})
