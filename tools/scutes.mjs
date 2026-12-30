import {desktop,step,beginCapture} from './browser.mjs'

const label=process.argv[2]||'shield'
const live=process.argv.includes('--live')
const stego=process.argv.includes('--spikes')
const feed=process.argv.includes('--graze')
const eye=process.argv.includes('--eye')
const name=label+'-'+(stego?'plates':'club')+(feed?'-graze':'')+(eye?'-pov':'')
const width=Number(process.env.WIDTH)||1440,height=Math.round(width*9/16)
await desktop(async ({page,shot})=>{
  const k=page.keyboard
  await k.press('Shift')
  const finish=live?await beginCapture(page,name):null
  await k.press(stego?'8':'6')
  if(feed)await k.press('p')
  if(eye)await k.press('v')
  async function visit(t,label){
    if(live)await page.waitForFunction(t=>window.game.world.ticks>=t,t)
    else await step(page,Math.max(1,t-await page.evaluate(()=>window.game.world.ticks)))
    if(!label)return
    const status=await page.evaluate(()=>{
      const g=window.game,a=g.world.playerAnimal,r=g.rigs[a.id]
      const b=g.world.animals[a.id+2]
      const p=r.bones.get('Jaw_End').getWorldPosition(g.lens.camera.position.clone())
      const g0=a.goal
      return [g.world.ticks,a.kind,a.action,a.hunger.toFixed(2),a.vitality.toFixed(2),b.vitality.toFixed(2),
        a.progress.toFixed(2),Math.hypot(a.x-b.x,a.z-b.z).toFixed(2),g.lens.watchRear.toFixed(2),
        g0?Math.hypot(p.x-g0.x,p.y-g0.y,p.z-g0.z).toFixed(2):'-']
    })
    console.log(label,...status)
    if(!live)await shot(name+'-'+label)
  }
  await visit(64,'enter')
  if(feed){
    await k.down('e')
    await visit(116,'lower')
    await visit(149,'eat')
    await visit(177,'raise')
    await k.up('e')
    await visit(265,'look')
  }else{
    const t=stego?419:321
    await visit(93)
    await k.down('f')
    await visit(147,'watch')
    if(!stego)await k.down('b')
    await visit(t-102,'wait')
    await visit(t-43,'loom')
    await visit(t,'lunge')
    if(stego)await k.press('b')
    else await k.up('b')
    await visit(t+23,'draw')
    await visit(t+34,'first')
    await visit(t+39,'strike')
    await visit(t+46,'snap')
    await visit(t+71,'reverse')
    await visit(t+85,'brace')
    await visit(t+140,'retreat')
    await k.up('f')
    await visit(t+209,'recover')
  }
  if(finish)await finish()
},{width,height,live})
