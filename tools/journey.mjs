import {desktop,beginCapture} from './browser.mjs'

const label=process.argv[2]||'trip'
const region=process.argv[3]||'gorge'
const width=Number(process.env.WIDTH)||1440,height=Math.round(width*9/16)
const film=process.argv.includes('--film')
const courses={
  gorge:[
    [[-21,35,18],1.61,true], [[-137,38,47],3.54,true], [[-170,29,33],2.08,true],
    [[-211,14,9],1.67,true], [[-211,14,9],1.31,false], [[-203,5,13],1.47,true,false],
    [[-209,18,8],2.36,false], [[-221,33,8],1.68,true], [[-171,7,24],2.91,false]
  ],
  lagoon:[
    [[24,35,39],1.42,true], [[83,36,37],2.03,true], [[124,19,57],1.79,true],
    [[162,17,29],1.91,true], [[187,10,-10],1.41,true], [[202,2,-2],1.31,true,false],
    [[215,1,7],2.61,false], [[248,8,-19],2.77,true,false], [[258,33,-66],1.9,true], [[183,15,12],2.51,false]
  ]
}
await desktop(async ({page,shot})=>{
  const k=page.keyboard,m=page.mouse
  await k.press('KeyO')
  await page.waitForFunction(()=>window.game.lens.spectator&&window.game.lens.transition===0)
  const finish=film?await beginCapture(page,label+'-'+region):null
  await page.evaluate(()=>{
    let g=window.game
    window.framesLog=[]
    const render=g.render.bind(g)
    let p=performance.now()
    g.render=dt=>{
      render(dt)
      const now=performance.now()
      const a=g.lens.camera.position
      window.framesLog.push([now-p,g.world.time,a.x,a.y,a.z])
      p=now
    }
  })
  let i=0
  for(const [target,seconds,moving,fast=true] of courses[region]){
    const [dx,dy,p,t]=await page.evaluate(([x,y,z])=>{
      const g=window.game,v=g.lens.free
      const yaw=Math.atan2(x-v.x,z-v.z)
      const pitch=Math.atan2(y-v.y,Math.hypot(x-v.x,z-v.z))
      const q=g.lens.freeYaw-yaw
      return [Math.atan2(Math.sin(q),Math.cos(q))/.0027,(g.lens.freePitch-pitch)/.0027,v.toArray(),g.world.time]
    },target)
    console.log(++i,t.toFixed(2),p.map(v=>v.toFixed(2)).join(' '))
    const x=width/2-dx/2,y=height/2-dy/2
    await m.move(x,y)
    await m.down({button:'right'})
    await m.move(x+dx,y+dy,{steps:Math.ceil(.031*Math.hypot(dx,dy)+5)})
    await m.up({button:'right'})
    if(moving&&fast)await k.down('Shift')
    if(moving)await k.down('w')
    const time=await page.evaluate(()=>window.game.world.time)
    await page.waitForFunction(t=>window.game.world.time>=t,time+seconds)
    if(moving)await k.up('w')
    if(moving&&fast)await k.up('Shift')
    if(!film)await shot(label+'-'+region+'-'+i)
  }
  if(finish)await finish()
  console.log(await page.evaluate(()=>window.framesLog.sort((a,b)=>b[0]-a[0]).slice(0,6).map(row=>row.map(v=>+v.toFixed(2)))))
},{width,height,live:true})
