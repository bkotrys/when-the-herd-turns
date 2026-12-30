import {desktop} from './browser.mjs'

const label=process.argv[2]||'log'
await desktop(async ({page,shot})=>{
  for(const [i,x,z,yaw,pan] of [
    [0,108.707,29.647,2.13,-.175],
    [1,107.792,31.522,2.13,0],
    [2,107.959,31.343,1.58,.175],
    [3,108.12,30.01,-1.47,0],
    [4,108.26,29.98,-1.47,.36],
    [5,108.707,29.647,-1.47,-1.62]
  ]){
    const values=await page.evaluate(async({x,z,yaw,pan})=>{
      const {ground}=await import('/src/terrain.ts')
      const g=window.game
      const w=g.world
      w.possess(36)
      const a=w.playerAnimal,c=g.lens.camera
      Object.assign(a,{x,z,yaw,y:ground(x,z)})
      g.lens.subject=-1
      g.frame(0)
      g.lens.yaw=pan
      for(let j=0;j<24;j++)g.lens.update(w,g.rigs[a.id],1/60)
      g.frame(0)
      const h=g.rigs[a.id].eye(c.position.clone()).project(c)
      const centre=c.position.clone().set(a.x,a.y+a.species.chest*a.size,a.z).project(c)
      return [a.y,g.lens.lastShoulder,c.position.y,h.x,h.y,centre.x,centre.y].map(t=>t.toFixed(2))
    },{x,z,yaw,pan})
    console.log(i,values.join(' '))
    await shot(label+'-clear-'+i)
  }
},{width:1366,height:768})
