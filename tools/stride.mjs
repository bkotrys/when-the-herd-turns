import {desktop,beginCapture} from './browser.mjs'

const label=process.argv[2]||'stance'
const key=process.argv[3]||'1'

await desktop(async ({page})=>{
  const k=page.keyboard,m=page.mouse
  await k.press('p')
  if(key!=='1')await k.press(key)
  await m.move(245,285)
  await m.down({button:'right'})
  await m.move(792,224,{steps:10})
  for(let i=0;i<5;i++)await m.wheel(0,104)
  const wait=async n=>page.waitForFunction(t=>window.game.world.ticks>=t,
    await page.evaluate(()=>window.game.world.ticks)+n)
  await wait(60)
  const finish=await beginCapture(page,label+'-'+key)
  await page.evaluate(()=>{
    const g=window.game
    const render=g.render.bind(g)
    const trace={maxReset:0,turnReset:0,steps:0,motion:0,turn:0,frames:0,minHeight:10,maxHeight:-10}
    window.strideTrace=trace
    g.render=dt=>{
      render(dt)
      const rig=g.rigs[g.world.player],a=rig.animal
      trace.frames++
      trace.maxHeight=Math.max(trace.maxHeight,a.y)
      trace.minHeight=Math.min(trace.minHeight,a.y)
      if(Math.abs(a.yawRate)>.25)trace.turn++
      else if(a.motion>.2)trace.motion++
      for(const leg of rig.feet.legs) {
        const v=leg.foot.getWorldPosition(leg.anchor.clone())
        if(leg.weight>.995&&leg.last){
          const key=Math.abs(a.yawRate)>.25?'turnReset':'maxReset'
          trace[key]=Math.max(trace[key],Math.hypot(v.x-leg.last.x,v.z-leg.last.z))
        }
        leg.last=leg.weight>.995?v:null
      }
    }
  })
  await k.down('w')
  await wait(176)
  await k.up('w')
  await wait(48)
  await k.down('s')
  await wait(77)
  await k.up('s')
  await k.down('a')
  await wait(71)
  await k.up('a')
  await k.down('w')
  await k.down('Shift')
  await wait(159)
  await k.up('w')
  await k.up('Shift')
  await wait(76)
  await m.up({button:'right'})
  await finish()
  console.log(await page.evaluate(()=>window.strideTrace))
},{live:true})
