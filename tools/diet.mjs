// Isolate a playable animal beside the ford. Measure jaw placement under
// ordinary E input and render the same side view at several contact times.
import { desktop } from './browser.mjs'

const label=process.argv[2]||'food'
const ids=process.argv[3]||'12345'
const feed=process.argv.includes('--graze')
const width=Number(process.env.WIDTH)||1088
const times=process.env.MOMENTS?.split(',').map(Number)??[.431]
await desktop(async ({page,shot})=>{
  for(const key of ids){
    const id=[0,1,6,5,7,37,43,38,49][Number(key)-1]
    await page.evaluate(([id,feed])=>{
      const g=window.game,w=g.world,a=w.animals[id]
      for(const b of w.animals){
        if(b.alive)Object.assign(b,{x:b.home.x+99,z:b.home.z-90})
      }
      Object.assign(a,{x:feed?-5.8:0,z:feed?13.04:7.45,y:feed?.8:0,yaw:Math.PI,
        yawRate:0,speed:0,walk:0,vertical:0,pitch:0,bank:0,air:false,flap:0,
        swim:0,cooldown:0,action:'none',thirst:feed?.4:1,hunger:feed?.83:.3})
      w.possess(id)
      for(let f=0;f<33;f++)w.tick()
      g.rigs[id].feet.reset()
      g.render(.1)
    },[id,feed])
    await page.keyboard.down('e')
    for(const moment of times){
      const metrics=await page.evaluate(t=>{
        const g=window.game,c=g.lens.camera,w=g.world,a=w.playerAnimal
        for(let i=0;i<320;i++){
          w.tick(g.input.sample())
          for(const rig of g.rigs)if(rig.animal===a)rig.update(w.time)
          if(a.progress>=t||i>5&&!a.eating)break
        }
        const events=w.consume(),rig=g.rigs[a.id]
        const d=a.species.eye
        const reach=a.species.feedReach
        const cam=c.clone()
        c.position.set(a.x-d*1.286,a.y+d*.291,a.z-reach-.55*d)
        c.lookAt(a.x,a.y+d*.336,a.z-.739*reach)
        c.fov=39
        c.updateProjectionMatrix()
        c.updateMatrixWorld(true)
        g.terrain.update(w,c,events)
        for(let i=0;i<23;i++)g.terrain.update(w,c)
        g.compose()
        c.copy(cam)
        const jaw=rig.bones.get('Jaw_End').getWorldPosition(c.position.clone())
        return [a.kind,a.action,a.progress.toFixed(3),jaw.toArray().map(n=>n.toFixed(2)),
          a.goal&&[a.goal.x,a.goal.y,a.goal.z,jaw.distanceTo(a.goal)].map(n=>n.toFixed(2)),a.hit]
      },moment)
      console.log(metrics)
      await shot([label,key,Math.round(moment*100)].join('-'))
    }
    await page.keyboard.up('e')
  }
},{width,height:Math.round(width*9/16)})
