import {desktop,step,beginCapture} from './browser.mjs'

const label=process.argv[2]||'escort'
const live=process.argv.includes('--live')
const answer=process.argv.includes('--calf')
const call=!process.argv.includes('--silent')
const focus=process.argv.includes('--follow')
const escort=process.argv.includes('--walk')
const name=label+'-'+(answer?'calf':escort?'lead':call?'gather':'silent')
const width=Number(process.env.WIDTH)||1440,height=Math.round(width*9/16)
await desktop(async ({page,shot})=>{
  const k=page.keyboard,m=page.mouse
  await k.press('Shift')
  const finish=live?await beginCapture(page,name):null
  const t0=await page.evaluate(()=>window.game.world.ticks)
  async function at(t,label){
    if(live)await page.waitForFunction(t=>window.game.world.ticks>=t,t+t0)
    else await step(page,Math.max(1,t+t0-await page.evaluate(()=>window.game.world.ticks)))
    if(!label)return
    const state=await page.evaluate(()=>{
      const g=window.game,w=g.world,a=w.playerAnimal,c=g.lens.camera
      const child=w.animals[2],adult=w.animals[4]
      const pos=child.at(0,child.species.chest)
      const p=c.position.clone().set(pos.x,pos.y,pos.z).project(c)
      return [w.time.toFixed(2),a.id,a.action,a.yaw.toFixed(2),child.behavior,child.follow,child.x.toFixed(1),child.z.toFixed(1),adult.x.toFixed(1),adult.z.toFixed(1),
        'apart',Math.hypot(adult.x-child.x,adult.z-child.z).toFixed(1),'screen',p.x.toFixed(2),p.y.toFixed(2),w.animals[3].behavior]
    })
    console.log(label,...state)
    if(!live)await shot(name+'-'+label)
  }
  await at(60)
  await k.down('w')
  await k.down('Shift')
  await at(147,'raise')
  await k.up('w')
  await k.up('Shift')
  await k.down('q')
  await at(153)
  await k.up('q')
  await at(204,'turn')
  const who=answer?2:4
  for(let n=0;n<6;n++){
    if(await page.evaluate(()=>window.game.world.player)===who)break
    await k.press('2')
  }
  await at(216)
  if(call)await k.press('r')
  await at(264,'call')
  async function look(yaw,pitch){
    const ang=await page.evaluate(()=>{const g=window.game
      return [g.lens.yaw+g.world.playerAnimal.yaw,g.lens.pitch]})
    const dx=Math.atan2(Math.sin(ang[0]-yaw),Math.cos(ang[0]-yaw))/.00315
    const dy=(ang[1]-pitch)/.00276
    const x=(width-dx)/2,y=(height-dy)/2
    await m.move(x,y)
    await m.down({button:'right'})
    await m.move(x+dx,y+dy,{steps:live?29:3})
    await m.up({button:'right'})
  }
  if(!answer)await look(.98,-.157)
  await at(320,'listen')
  await at(417,'current')
  if(!answer)await look(.68,-.102)
  if(escort){
    await m.down({button:'right'})
    await k.down('w')
  }
  await at(547,'pass')
  if(!answer&&!escort)await look(1.59,-.28)
  await at(696,'shore')
  if(escort){
    await k.up('w')
    await m.up({button:'right'})
    await look(.42,-.19)
  }
  if(focus){
    await k.press('o')
    await k.press('v')
  }
  await at(817,'rest')
  await at(1026,'safe')
  if(finish)await finish()
},{width,height,live})
