import {Vector3} from 'three'
import {make,probes} from './gait.mjs'
import {species} from '../src/sim/species.ts'
import {World,step} from '../src/sim/world.ts'
import {finishMotion} from '../src/sim/motion.ts'
import {ground} from '../src/terrain.ts'
import {damp,angle,distance,approach} from '../src/math.ts'
import assert from 'node:assert/strict'

// Fixed contact plane. Feed the distance and rotation achieved by a turn
// into the usual gait, IK and skinning path. Sample a pad vertex, not the
// animation target. The ford test covers the actual sloping riverbank.
export async function turns(kind,wide=false){
  const rig=await make(kind),a=rig.animal
  const pads=probes(rig),w=new World(),ankle=new Vector3()
  const floor=ground(0,-63)
  rig.feet.elevation=()=>floor
  const stats={kind,trials:0,loaded:0,driftPct:0,air:0,steps:0,printErrorMm:0}
  const run=(mode,reverse=0)=>{
    stats.trials++
    const walking=mode==='corner'||mode==='switch'||mode==='forward'
    const end=walking?750:reverse?reverse+94:305
    a.z=a.prevZ=-63
    a.x=a.prevX=a.yaw=a.yawRate=a.speed=a.motion=a.walk=a.stride=a.bodyLead=a.travel=a.gait=0
    a.air=false
    a.pivot=undefined
    a.lastPlants.fill(-1)
    rig.feet.reset()
    for(const s of pads)s.prev=null
    const turn=a.species.turn*(mode==='slow'?.329:1)
    for(let i=0;i<end;i++){
      const cycle=i%118
      const side=Math.floor(i/118)%2===0?1:-1
      const yaw=walking?
        (mode==='corner'?side:mode==='switch'?side*(cycle<53?1:-1):cycle<46?side:0):
        reverse&&i>reverse?-1:1
      const moving=walking&&cycle>=44&&cycle<90
      a.yawRate=damp(a.yawRate,yaw*turn,Math.max(4,a.species.turn*4.8),step)
      a.yaw=angle(a.yaw+a.yawRate*step)
      a.speed=approach(a.speed,moving?a.species.walk:0,step*a.species.acceleration*(moving?1:1.67))
      a.prevX=a.x;a.prevZ=a.z
      a.x+=Math.sin(a.yaw)*a.speed*step
      a.z+=Math.cos(a.yaw)*a.speed*step
      a.y=ground(a.x,a.z)
      a.elapsed+=step
      w.time+=step
      finishMotion(w,a,step)
      a.y=floor
      rig.update(w.time,true,1)
      const events=w.consume()
      if(i<53)continue
      let down=false
      for(const [j,s] of pads.entries()){
        const l=s.leg,p=s.point()
        if(p.y-floor<.042*l.extent)down=true
        if(l.weight>.995){
          s.prev??=p.clone()
          stats.loaded++
          stats.driftPct=Math.max(stats.driftPct,100*distance(s.prev,p)/l.extent)
        }else s.prev=null
        const event=events.find(e=>e.type==='step'&&e.foot===j)
        if(event&&a.pivot){
          ankle.setFromMatrixPosition(l.foot.matrixWorld)
          stats.steps++
          stats.printErrorMm=Math.max(stats.printErrorMm,1000*distance(ankle,event))
        }
      }
      if(!down)stats.air++
    }
  }
  run('slow')
  run('pivot')
  if(wide)for(let change=102;change<=158;change+=2)run('reverse',change)
  else run('reverse',131)
  run('corner')
  run('switch')
  run('forward')
  return stats
}

if(process.argv[1]?.endsWith('/pivots.mjs')){
  for(const kind of species){
    const s=await turns(kind,process.argv.includes('--sweep'))
    console.log(JSON.stringify(s))
    assert.ok(s.loaded>0&&s.steps>0&&s.driftPct<5&&s.air===0&&s.printErrorMm<5,JSON.stringify(s))
  }
}
