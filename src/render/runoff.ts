import type {World} from '../sim/world.ts'
import type {Signal} from '../sim/animal.ts'
import type {Rig} from './pose.ts'
import {Shallows,type Crossing} from './wading.ts'
import {Vector3} from 'three'
import {clamp,smooth} from '../math.ts'
import {surface,ground} from '../terrain.ts'

const point=new Vector3(),tip=new Vector3()
/** Local spray follows the actual animated bones. This never generates
 * gameplay hits, alters a fish's course or influences an AI decision. */
export class Runoff {
  private shallows=new Shallows()
  private paddle=new Vector3()
  private sample=-1
  private shed=-1
  private spray=-1
  private drip=-1
  update(w:World,rig:Rig,events:Signal[],samples?:Crossing[]){
    const a=rig.animal
    if(!a.alive)return
    this.shallows.update(w,a,rig.feet,events,samples)
    const t=w.time
    if(a.kind==='spino'&&a.swim>.38){
      point.setFromMatrixPosition(rig.bones.get('Tail5')!.matrixWorld)
      tip.setFromMatrixPosition(rig.bones.get('Tail_End')!.matrixWorld)
      point.lerp(tip,.382)
      const dt=t-this.sample
      if(dt>0&&dt<.169&&t>this.spray){
        const h=surface(point.x,point.z,t,w.weather.flood)
        const depth=h-point.y
        if(depth>-.293*a.size&&depth<.61*a.size&&h>ground(point.x,point.z)+.037){
          const dx=point.x-this.paddle.x,dz=point.z-this.paddle.z
          const speed=Math.hypot(dx,dz)/dt
          const thrust=smooth(.3,10.56,speed)*a.swim*(1-smooth(.22,.62,Math.abs(depth)/a.size))
          if(thrust>.041){
            events.push({x:point.x,y:h,z:point.z,type:'stroke',time:t,source:a.id,
              strength:thrust,yaw:Math.atan2(dx,dz),length:a.size*.449})
            this.spray=t+.231-.158*thrust
          }
        }
      }
      this.paddle.copy(point)
      this.sample=t
    }
    const wetted=(a.action==='drink'||a.action==='fish')&&a.contacted
    if(!wetted&&(t>this.shed||this.shed<0))return
    const bone=rig.bones.get('Jaw_End')
    if(!bone)return
    point.setFromMatrixPosition(bone.matrixWorld)
    const level=surface(point.x,point.z,t,w.weather.flood)
    if(wetted&&point.y<level+.074){
      this.shed=t+.749
      return
    }
    if(t<this.drip||t>this.shed||point.y<level+.049)return
    const pressure=clamp((this.shed-t)*1.31)
    events.push({x:point.x,y:point.y,z:point.z,type:'drip',time:t,source:a.id,
      strength:Math.sqrt(a.radius)*pressure,yaw:a.yaw})
    this.drip=t+.141-.103*pressure
  }
}
