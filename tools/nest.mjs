import {desktop,step,beginCapture} from './browser.mjs'

const label=process.argv[2]||'down'
const live=process.argv.includes('--live')
const eye=process.argv.includes('--eye')
const close=process.argv.includes('--close')
const name=label+'-'+(close?'close':eye?'egg':'clutch')
const width=Number(process.env.WIDTH)||1440,height=Math.round(width*9/16)
await desktop(async ({page,shot})=>{
  const k=page.keyboard
  await k.press('Shift')
  const finish=live?await beginCapture(page,name):null
  const get=()=>page.evaluate(()=>window.game.world.ticks)
  async function visit(t,label){
    if(live)await page.waitForFunction(t=>window.game.world.ticks>=t,t)
    else {
      const n=t-await get()
      if(n>70){
        await page.evaluate(n=>{
          const g=window.game
          for(let i=0;i<n;i++)g.world.tick(g.input.sample())
        },n-52)
      }
      await step(page,Math.max(1,t-await get()))
    }
    if(!label)return
    const status=await page.evaluate(close=>{
      const g=window.game,w=g.world,n=w.broods.list[0],a=w.playerAnimal,c=g.lens.camera
      if(close){
        c.position.set(-10.23,2.184,24.38)
        c.lookAt(-10.28,1.861,23)
        c.fov=49
        c.updateProjectionMatrix()
        c.updateMatrixWorld(true)
        g.terrain.update(w,c)
        g.compose()
      }
      const p=g.rigs[a.id].bones.get('Jaw_End').getWorldPosition(c.position.clone())
      const d=a.goal?p.distanceTo(a.goal).toFixed(3):'-'
      const calf=w.animals[n.chick]
      let offset
      if(calf){
        const q=calf.at(calf.species.skull*.24,calf.species.chest)
        const v=p.set(q.x,q.y,q.z).project(c)
        offset=[v.x.toFixed(2),v.y.toFixed(2)]
      }
      return [w.ticks,a.id,a.action,a.progress.toFixed(2),d,n.warmth.toFixed(2),n.eggs,n.chick,
        g.lens.target(w)?.id,offset]
    },close)
    console.log(label,...status)
    if(!live)await shot(name+'-'+label)
  }
  await visit(79)
  await k.press('3')
  await k.press('3')
  if(eye)await k.press('v')
  await k.down('e')
  await visit(159,'rest')
  await visit(239,'turn')
  await visit(265,'ease')
  await visit(623,'nudge')
  await visit(893,'crack')
  await visit(925,'lift')
  await visit(944,'first')
  await visit(992,'rise')
  await k.up('e')
  await visit(1021,'still')
  if(!close){
    await k.down('q')
    await visit(1048,'target')
    await k.up('q')
    await visit(1113,'chick')
    await k.down('w')
    await visit(1193,'venture')
    await k.up('w')
    await k.press('v')
    await visit(1248,'eye')
  }
  if(finish)await finish()
},{width,height,live})
