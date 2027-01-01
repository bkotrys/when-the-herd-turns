import type {World} from '../sim/world.ts'
import type {Animal,Signal} from '../sim/animal.ts'
import type {FootRig} from './stance.ts'
import {Vector3} from 'three'
import {clamp,smooth} from '../math.ts'
import {surface,ground,channelSpeed} from '../terrain.ts'

const ankle=new Vector3(),upper=new Vector3()
const visiblePower=.001

// Sample the posed leg at the free surface. Ground contact and the
// shank entering water can happen several tenths of a second apart.
export function atWater(leg:FootRig['legs'][number],level:number,pad:Vector3){
  upper.setFromMatrixPosition(leg.foot.parent!.matrixWorld)
  if(upper.y-pad.y<leg.extent*.12)upper.setFromMatrixPosition(leg.knee.matrixWorld)
  pad.lerp(upper,clamp((level-pad.y)/Math.max(.01,upper.y-pad.y)))
}

export type Crossing={
  x:number;z:number;time:number;emission:number;vx:number;vz:number
  retained:number;radius:number;speed:number;yaw:number;power:number
}

export class Shallows {
  private cache:Crossing[]=[]
  update(w:World,a:Animal,feet:FootRig,events:Signal[],samples?:Crossing[]){
    if(a.airborne||a.swim>.69||a.falling||a.y-a.waterLine>1.17||a.radius<.122)return
    const t=w.time
    const flood=w.weather.flood
    for(let i=0;i<feet.legs.length;i++){
      const leg=feet.legs[i],extent=leg.extent
      const cur=this.cache[i]??={x:0,z:0,time:-1,emission:-1,vx:0,vz:0,
        retained:0,radius:0,speed:0,yaw:0,power:0}
      const dt=t-cur.time
      if(dt===0){
        if(cur.power>visiblePower)samples?.push(cur)
        continue
      }
      ankle.setFromMatrixPosition(leg.foot.matrixWorld)
      const level=surface(ankle.x,ankle.z,t,flood),sole=ankle.y-leg.sole
      const depth=level-sole
      atWater(leg,level,ankle)
      const {x,z}=ankle
      const column=level-ground(x,z)
      const current=channelSpeed(x,z,flood)
      const reach=extent*(a.kind==='rex'||a.kind==='spino'?.252:.389)
      // No interpolated burst on a newly visible leg, an interrupted
      // frame or a new animal starting where the last one disappeared.
      const linked=dt>0&&dt<.14&&Math.hypot(x-cur.x,z-cur.z)<.2+dt*26
      if(linked){
        const filter=1-Math.exp(-26*dt)
        cur.vx+=filter*((x-cur.x)/dt-cur.vx)
        cur.vz+=filter*((z-cur.z)/dt-cur.vz)
      }else{
        cur.vx=cur.vz=0
        cur.retained=0
        cur.emission=t
      }
      const dx=current-cur.vx,dz=-cur.vz
      const speed=Math.hypot(dx,dz)
      const sweep=Math.hypot(cur.vx,cur.vz)
      const wet=smooth(.008,.225,column)*smooth(.0,.148,depth)
      cur.radius=reach
      cur.speed=Math.min(9,speed)
      cur.yaw=Math.atan2(dx,dz)
      cur.power=wet*smooth(.018,.28,speed)*(.84+.37*cur.speed)
      if(cur.power>visiblePower)samples?.push(cur)
      if(wet>.12)cur.retained=Math.max(cur.retained,wet)
      if(linked&&t>=cur.emission&&cur.retained>.092){
        const breaking=smooth(.72,6.93,sweep)*smooth(.038,.226,reach)
        const power=breaking*wet
        if(power>.075&&speed>1.02){
          const strength=Math.sqrt(power)*(.43+.56*breaking)
          events.push({time:t,type:'stroke',source:a.id,foot:i,x,y:level,z,
            yaw:cur.yaw+Math.PI,length:reach*1.95,strength})
          cur.emission=t+.142-.071*strength
        }else if(depth<-.016){
          const strength=cur.retained*(.255+.54*breaking)
          events.push({time:t,type:'drip',source:a.id,foot:i,x,y:sole,z,
            yaw:a.yaw,length:reach,strength})
          cur.emission=t+.083
        }
      }
      if(depth<0||column<.021)cur.retained*=Math.exp(-dt*7.4)
      cur.time=t
      cur.x=x
      cur.z=z
    }
  }
}
