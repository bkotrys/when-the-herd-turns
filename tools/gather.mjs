import {desktop,step,beginCapture} from './browser.mjs'

const label=process.argv[2]||'gather'
const live=process.argv.includes('--live')
const listen=process.argv.includes('--listen')
const eye=process.argv.includes('--eye')
const walk=process.argv.includes('--walk')
const silent=process.argv.includes('--silent')
const short=process.argv.includes('--short')
const name=label+'-'+(silent?'silent':short?'reply':eye?'above':walk?'follow':'crest')
const width=Number(process.env.WIDTH)||1440,height=Math.round(width*9/16)
await desktop(async ({page,shot})=>{
  const k=page.keyboard
  await k.press('Shift')
  const finish=live?await beginCapture(page,name):null
  await k.press('7')
  if(eye)await k.press('v')
  async function visit(t,label){
    if(live)await page.waitForFunction(t=>window.game.world.ticks>=t,t)
    else await step(page,Math.max(1,t-await page.evaluate(()=>window.game.world.ticks)))
    if(!label)return
    const status=await page.evaluate(()=>{
      const g=window.game,a=g.world.playerAnimal
      const group=g.world.animals.filter(b=>b.kind==='para'&&b!==a)
      return [g.world.ticks,a.kind,a.action,a.hunger.toFixed(2),a.vitality.toFixed(2),
        group.map(b=>Math.round(Math.hypot(a.x-b.x,a.z-b.z))+b.action.charAt(0)).join(' ')]
    })
    console.log(label,...status)
    if(!live)await shot(name+'-'+label)
  }
  await visit(70,'open')
  if(!silent)await k.press(short?'r':'b')
  await visit(133,'announce')
  await visit(204,'trumpet')
  if(listen)await k.down('f')
  await visit(293,'reply')
  await visit(359,'answer')
  await visit(429,'echo')
  if(listen)await k.up('f')
  await visit(538,'wade')
  await visit(677,'lead')
  await visit(745,'approach')
  await visit(886,'close')
  if(walk)await k.down('w')
  await visit(995,'gather')
  if(walk){
    await visit(1175,'cross')
    await visit(1470,'bar')
    await k.up('w')
  }
  await k.press('o')
  await k.press('v')
  await page.mouse.move(width*.88,257)
  await page.mouse.down({button:'right'})
  await page.mouse.move(width*.49,343,{steps:11})
  await page.mouse.up({button:'right'})
  await page.mouse.wheel(0,426)
  await visit(walk?1590:1123,'view')
  if(finish)await finish()
},{width,height,live})
