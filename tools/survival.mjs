import {desktop,beginCapture,step} from './browser.mjs'

const label=process.argv[2]||'vigil'
const live=process.argv.includes('--live')
const calm=process.argv.includes('--peace')
const eye=process.argv.includes('--eye')
const straight=process.argv.includes('--straight')
const name=label+(calm?'-peace':eye?'-eyes':'-loss')
const width=Number(process.env.WIDTH)||1440,height=Math.round(width*9/16)
await desktop(async ({page,shot})=>{
  const k=page.keyboard,m=page.mouse
  await page.evaluate(()=>{
    const g=window.game
    window.life=[]
    const run=g.render.bind(g)
    g.render=(dt)=>{
      run(dt)
      const w=g.world,a=w.playerAnimal,c=g.lens.camera
      const v=c.position
      window.life.push([w.ticks,a.id,w.observer,g.lens.follow,a.alive,w.animals[2].alive,...v.toArray(),...c.quaternion.toArray()])
    }
  })
  const now=()=>page.evaluate(()=>window.game.world.ticks)
  await k.press('m')
  const finish=live?await beginCapture(page,name):null
  if(eye&&!straight)await k.press('v')
  await m.move(320,320)
  await m.down({button:'right'})
  await m.move(366,320,{steps:2})
  await m.up({button:'right'})
  if(eye&&straight)await k.press('v')
  if(!live)await step(page,1)
  await k.down('w')
  await k.down('Shift')
  const start=await now()
  const visit=async(t,l)=>{
    if(live)await page.waitForFunction(t=>window.game.world.ticks>=t,start+t)
    else await step(page,Math.max(1,start+t-await now()))
    if(!l)return
    const res=await page.evaluate(()=>{
      const g=window.game,w=g.world,a=w.playerAnimal
      return [w.ticks,a.id,a.action,a.alive?'alive':'fallen',w.observer?'observe':'direct',g.lens.follow?'follow':'',w.peaceful?'calm':'',w.animals[2].vitality.toFixed(2)]
    })
    console.log(l,...res)
    if(!live)await shot(name+'-'+l)
  }
  await visit(162,'rush')
  await k.up('Shift')
  await k.press('b')
  await visit(183,'bite')
  await k.up('w')
  await k.press('2')
  if(calm)await k.press('p')
  await visit(194,'turn')
  await visit(205,'catch')
  await visit(221,'handoff')
  await visit(252,'down')
  await visit(301,'still')
  await visit(322,'last')
  await visit(329,'shift')
  await visit(337,'arc')
  await visit(352,'cross')
  await visit(384,'wait')
  if(!calm)await k.press('o')
  await visit(439,'return')
  await k.down('s')
  await visit(484,'back')
  await k.up('s')
  await k.down('h')
  await visit(529,'help')
  await k.up('h')
  if(finish)await finish()
  console.log(await page.evaluate(()=>{
    const s=window.life,changes=[]
    let max=0,frame=0,twist=0,when=0
    for(let i=1;i<s.length;i++){
      const p=s[i-1],r=s[i]
      if(p[1]!==r[1]||p[2]!==r[2]||r[4]!==p[4])changes.push(r.slice(0,6))
      const q=2*Math.acos(Math.min(1,Math.abs(p[9]*r[9]+p[10]*r[10]+p[11]*r[11]+p[12]*r[12])))
      const d=Math.hypot(p[6]-r[6],p[7]-r[7],p[8]-r[8])
      if(d>max){frame=r[0];max=d}
      if(q>twist){when=r[0];twist=q}
    }
    return {changes,max,frame,twist,when}
  }))
},{width,height,live})
