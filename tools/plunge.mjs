import {desktop,step,beginCapture} from './browser.mjs'

const label=process.argv[2]||'shoal'
const live=process.argv.includes('--live')
const eye=process.argv.includes('--eye')
const rush=process.argv.includes('--rush')
const swim=process.argv.includes('--swim')
const lagoon=process.argv.includes('--lagoon')
const name=label+'-'+(rush?'rush':eye?(lagoon?'deep':'gaze'):lagoon?'lagoon':swim?'swim':'catch')
const width=Number(process.env.WIDTH)||1440,height=Math.round(width*9/16)
await desktop(async ({page,shot})=>{
  const k=page.keyboard
  await k.press('Shift')
  const finish=live?await beginCapture(page,name):null
  await k.press('9')
  if(lagoon)await k.press('9')
  if(eye)await k.press('v')
  if(rush){
    await k.down('w')
    await k.down('Shift')
  }
  const start=await page.evaluate(()=>window.game.world.ticks)
  async function visit(t){
    if(live)await page.waitForFunction(t=>window.game.world.ticks>=t,start+t)
    else await step(page,Math.max(1,start+t-await page.evaluate(()=>window.game.world.ticks)))
    const status=await page.evaluate(()=>{
      const g=window.game,a=g.world.playerAnimal,r=g.rigs[a.id]
      const p=r.bill.getWorldPosition(g.lens.camera.position.clone())
      const g0=a.goal
      const x=p.clone().project(g.lens.camera)
      return [g.world.ticks,a.id,a.action,a.hunger,a.catchId,a.swim,a.y,a.progress,p.y,x.x,x.y,
        g0?Math.hypot(p.x-g0.x,p.y-g0.y,p.z-g0.z):'-'].map(v=>typeof v==='number'&&!Number.isInteger(v)?+v.toFixed(2):v)
    })
    console.log(t,...status)
    if(!live)await shot(name+'-'+t)
  }
  await visit(54)
  if(!rush)await k.down('f')
  if(lagoon)await visit(122)
  else await visit(79)
  if(rush){
    await k.up('w')
    await k.up('Shift')
  }
  await k.press('b')
  const d=lagoon?43:0
  for(const t of [102,121,135,143,153,169,188])await visit(t+d)
  await k.up('f')
  for(const t of [204,219,233,252,268,280])await visit(t+d)
  if(swim){
    await k.down('w')
    await k.down('Shift')
    for(const t of [324,402,474,546,618,690])await visit(t+d)
    await k.up('Shift')
    await k.up('w')
    await visit(754+d)
  }
  if(finish)await finish()
},{width,height,live})
