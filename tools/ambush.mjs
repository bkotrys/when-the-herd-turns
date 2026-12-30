import {desktop,step,beginCapture} from './browser.mjs'

const label=process.argv[2]||'feral'
const live=process.argv.includes('--live')
const eye=process.argv.includes('--eye')
const rush=process.argv.includes('--rush')
const fixed=process.argv.includes('--close')
const name=label+'-'+(rush?'rush':eye?'gaze':fixed?'feet':'pounce')
const width=Number(process.env.WIDTH)||1440,height=Math.round(width*9/16)
await desktop(async ({page,shot})=>{
  const k=page.keyboard
  await k.press('Shift')
  const finish=live?await beginCapture(page,name):null
  await k.press('3')
  if(eye)await k.press('v')
  const start=await page.evaluate(()=>window.game.world.ticks)
  async function visit(t,label){
    if(live)await page.waitForFunction(t=>window.game.world.ticks>=t,start+t)
    else await step(page,Math.max(1,start+t-await page.evaluate(()=>window.game.world.ticks)))
    if(!label)return
    const status=await page.evaluate(fixed=>{
      const g=window.game,a=g.world.playerAnimal,m=g.world.burrows.animals[0],r=g.rigs[a.id]
      if(fixed){
        const c=g.lens.camera
        c.position.set(-4.29,1.51,17.92)
        c.lookAt(-4.116,1.288,16.75)
        c.fov=49
        c.updateProjectionMatrix()
        c.updateMatrixWorld(true)
        g.terrain.update(g.world,c)
        g.compose()
      }
      const p=r.bones.get('Jaw_End').getWorldPosition(g.lens.camera.position.clone())
      const g0=a.goal
      return [g.world.ticks,a.action,a.hunger.toFixed(2),a.hit,m.lost.toFixed(2),m.burrow.toFixed(1),m.meal?.amount??'-',
        a.progress.toFixed(2),m.x.toFixed(2),m.z.toFixed(2),
        g0?Math.hypot(p.x-g0.x,p.y-g0.y,p.z-g0.z).toFixed(2):'-']
    },fixed)
    console.log(label,...status)
    if(!live)await shot(name+'-'+label)
  }
  await visit(61,'enter')
  await k.down('f')
  await visit(112,'listen')
  await visit(153,'lock')
  await k.up('f')
  if(rush){
    await k.down('w')
    await k.down('Shift')
  }else await k.press('b')
  await visit(171,'plant')
  await visit(187,'leap')
  await visit(196,'splay')
  await visit(202,'touch')
  await visit(212,'rear')
  await visit(223,'settle')
  if(rush){
    await k.up('w')
    await k.up('Shift')
  }
  await k.down('e')
  await visit(267,'open')
  await visit(283,'reach')
  await visit(299,'eat')
  await k.up('e')
  await visit(331,'raise')
  await visit(368,'look')
  if(finish)await finish()
},{width,height,live})
