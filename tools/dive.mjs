import {desktop,step,beginCapture} from './browser.mjs'

const label=process.argv[2]||'bill'
const live=process.argv.includes('--live')
const key=process.argv.includes('--eye')
const delay=Number(process.env.WAIT??15)
const down=Number(process.env.DESCENT??61)
const width=Number(process.env.WIDTH)||1440,height=Math.round(width*9/16)
await desktop(async ({page,shot})=>{
  const k=page.keyboard
  await page.evaluate(()=>{
    const g=window.game
    const render=g.render.bind(g)
    window.journal=[]
    const consume=g.world.consume.bind(g.world)
    g.world.consume=()=>{
      const list=consume()
      for(const e of list)if(e.source===7)window.journal.push([g.world.ticks,e.type,e.x.toFixed(2),e.y.toFixed(2),e.z.toFixed(2)])
      return list
    }
    g.render=dt=>{
      render(dt)
      const w=g.world,a=w.animals[7]
      if(a.action==='fish'&&a.hit&&a.catchAge<.034){
        const bill=g.rigs[7].bill.getWorldPosition(g.lens.camera.position.clone())
        window.journal.push([w.ticks,'bill',bill.distanceTo(a.goal).toFixed(3)])
      }
    }
  })
  await k.press('Shift')
  const finish=live?await beginCapture(page,label+(key?'-bill':'-dive')):null
  const tick=()=>page.evaluate(()=>window.game.world.ticks)
  async function until(f,name){
    if(live)await page.waitForFunction(t=>window.game.world.ticks>=t,f)
    else await step(page,Math.max(0,f-await tick()))
    if(!name)return
    if(!live)await shot([label,key?'bill':'dive',name].join('-'))
  }
  await until(delay)
  await k.press('5')
  if(key)await k.press('v')
  await k.down('c')
  const t=await tick()
  const b=t+down
  await until(b,'circle')
  await k.up('c')
  await k.press('b')
  await until(b+21,'low')
  await until(b+40,'contact')
  await until(b+58,'rise')
  await until(b+84,'carry')
  await until(b+116,'swallow')
  await until(b+158,'valley')
  await k.down('d')
  await until(b+196,'bank')
  await k.up('d')
  await until(b+235,'exit')
  if(finish)await finish()
  console.log('selected at',t,await page.evaluate(()=>{
    const a=window.game.world.animals[7]
    return [window.journal,[a.hunger.toFixed(2),a.thirst.toFixed(2),a.air]]
  }))
},{live,width,height})
