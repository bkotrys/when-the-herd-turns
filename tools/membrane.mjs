import {desktop,step} from './browser.mjs'

const label=process.argv[2]||'web'
const directions=['sky','back','under','above']
await desktop(async ({page:p,shot})=>{
  await p.keyboard.press('i')
  await p.keyboard.press('5')
  let previous=0
  for(const tick of [55,91,127]){
    await step(p,tick-previous)
    previous=tick
    await p.evaluate(()=>{
      const g=window.game
      window.study={weather:g.world.weather,time:g.world.time,cam:g.lens.camera.clone()}
    })
    for(const light of [0,319,420])for(const direction of directions){
      await p.evaluate(([time,key])=>{
        const g=window.game,w=g.world,c=g.lens.camera
        const a=w.playerAnimal,rig=g.rigs[a.id]
        const snap=window.study
        w.weather=time?new snap.weather.constructor():snap.weather
        if(time)for(let f=0;f<=Math.floor(time*24);f++)w.weather.update(f/24,1/24)
        w.time=time||snap.time
        g.terrain.sky.update(w,c)
        const sun=g.terrain.sky.params.sunDirection.value,up=c.position.clone().set(0,1,0)
        const side=c.position.clone().crossVectors(sun,up).normalize()
        const joint=bone=>rig.bones.get(bone).getWorldPosition(up.clone())
        const mid=joint('Chest')
        const peak=joint('LeftWingHand').lerp(mid,.22)
        if(key==='sky'){
          c.position.copy(mid).addScaledVector(sun,-6.8).addScaledVector(side,1)
          c.lookAt(mid)
        }else if(key==='back'){
          c.position.copy(peak).addScaledVector(sun,-3.18).addScaledVector(side,-.35)
          c.lookAt(peak)
        }else{
          c.position.copy(peak).addScaledVector(up,key==='under'?-2.79:2.79).addScaledVector(side,.44)
          c.lookAt(peak)
        }
        c.fov=key==='sky'?39:42
        c.updateProjectionMatrix()
        c.updateMatrixWorld(true)
        for(let i=0;i<31;i++)g.terrain.update(w,c)
        g.terrain.frame.temporal.invalidate()
        g.compose()
      },[light,direction])
      await shot([label,direction,tick,light].join('-'))
    }
    await p.evaluate(()=>{
      const g=window.game,s=window.study
      g.lens.camera.copy(s.cam)
      g.world.time=s.time
      g.world.weather=s.weather
    })
  }
},{width:1440,height:810})
