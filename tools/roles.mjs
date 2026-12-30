import { desktop, beginCapture } from './browser.mjs'

const label=process.argv[2]||'wildlife'
const keys=process.argv[3]||'345'

for(const key of keys) await desktop(async({page})=>{
  const k=page.keyboard,m=page.mouse
  const wait=async n=>page.waitForFunction(t=>window.game.world.ticks>=t,await page.evaluate(()=>window.game.world.ticks)+n)
  const hold=async(button,ticks)=>{
    await k.down(button)
    await wait(ticks)
    await k.up(button)
  }
  await k.press(key)
  await wait(57)
  const finish=await beginCapture(page,label+'-'+key)
  await page.evaluate(()=>{
    const g=window.game
    const render=g.render.bind(g)
    const trace={events:[],states:[],frames:0,at:g.world.time}
    window.actionTrace=trace
    let prev=-1
    g.render=dt=>{
      const w=g.world
      const a=w.playerAnimal
      const t=Number((w.time-trace.at).toFixed(2))
      for(const e of w.events)if(e.source===a.id)trace.events.push([t,e.type])
      render(dt)
      trace.frames++
      if(t<prev+.31)return
      prev=t
      const r=g.rigs[w.player]
      const pos=bone=>r.bones.get(bone).getWorldPosition(r.root.position.clone())
      const jaw=pos('Jaw_End')
      trace.states.push([t,a.id,a.action,...[a.x,a.y,a.z,a.speed,a.bank,a.pitch,a.hunger,a.stamina,a.goal?jaw.distanceTo(a.goal):0].map(x=>Number(x.toFixed(2)))])
    }
  })
  if(key==='5'){
    await hold('Space',91)
    await hold('d',104)
    await wait(63)
    await k.press('v')
    await wait(78)
    await k.press('v')
    await hold('c',162)
    await wait(46)
    await hold('Space',167)
    await k.press('b')
    await wait(95)
  }else{
    await m.move(245,285)
    await m.down({button:'right'})
    await m.move(key==='4'?713:727,key==='4'?258:251,{steps:24})
    if(key==='4')for(let i=0;i<3;i++)await m.wheel(0,104)
    await wait(27)
    if(key==='3'){
      await k.down('w')
      await hold('x',65)
      await k.down('Shift')
      await wait(60)
      await k.press('b')
      await wait(59)
      await k.up('w')
      await k.up('Shift')
      await wait(46)
      await k.press('r')
      await wait(72)
    }
    if(key==='4'){
      await hold('e',189)
      await wait(51)
      await k.press('b')
      await wait(159)
    }
    if(key==='1'){
      await k.press('r')
      await wait(193)
      await k.press('b')
      await wait(111)
    }
    if(key==='2'){
      await hold('b',74)
      await wait(150)
      await k.press('r')
      await wait(117)
    }
    await m.up({button:'right'})
    await k.press('v')
    await wait(65)
    await hold('w',82)
  }
  await finish()
  console.log(key,await page.evaluate(()=>JSON.stringify(window.actionTrace)))
},{live:true})
