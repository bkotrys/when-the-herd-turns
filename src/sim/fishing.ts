import type { World } from './world.ts'
import type { Animal, Aim } from './animal.ts'
import type { Fish } from './shoals.ts'
import { clamp, damp, mix, smooth } from '../math.ts'
import { ground, surface } from '../terrain.ts'
import { strikePoint } from './anatomy.ts'

export const diveDuration=1.69
export const swallowTime=1.98

export function dipWeight(a:Animal){
  if(!a.air||a.action!=='fish')return 0
  return smooth(.024,.298,a.elapsed)*(1-smooth(1.302,1.644,a.elapsed))*
    (a.catchId<0?1:1-smooth(.019,.347,a.catchAge))
}

/** Nearest point along the silver body, excluding the tail fin. */
export function flank(f:Fish,p:Aim){
  const x=Math.sin(f.yaw)*Math.cos(f.pitch),y=Math.sin(f.pitch),z=Math.cos(f.yaw)*Math.cos(f.pitch)
  const reach=clamp(x*(p.x-f.x)+y*(p.y-f.y)+z*(p.z-f.z),-.294*f.length,.358*f.length)
  return {x:f.x+x*reach,y:f.y+y*reach,z:f.z+z*reach}
}

export function fish(w:World,a:Animal,dt:number) {
  if(w.peaceful||a.hit||a.catchId>=0||!a.air||a.elapsed>1.322)return
  const p=a.at(.92,.082)
  const s=Math.sin(a.yaw),c=Math.cos(a.yaw)
  const school=w.shoals
  let score=Infinity,lateral=0,depth=0
  const targets:Fish[]=[]
  // Anticipate for a fraction of a second. Only the neck can correct aim.
  // Excess height or a late banking turn leaves the school untouched.
  if(p.y<a.waterLine+2.6)w.habitat.forage.near(p.x,p.z,4.2,food=>{
    if(food.type!=='fish'||!food.amount)return
    const f=school.byId.get(food.id)
    if(!f)return
    const point=flank(f,p)
    const forward=((point.x-p.x)*s+(point.z-p.z)*c)/a.size
    const offset=((point.x-p.x)*c-(point.z-p.z)*s)/a.size
    if(forward<-.36||forward>3.64||Math.abs(offset)>.69)return
    if(forward<.57)targets.push(f)
    const look=clamp(forward/Math.max(a.speed,4),0,.23)
    const y=point.y+Math.sin(f.pitch)*look
    const side=offset+(f.vx*c-f.vz*s)*look/a.size
    const quality=Math.abs(forward-.28)+2.21*Math.abs(side)+Math.abs(y-p.y-a.vertical*look)
    if(quality<score){
      score=quality
      lateral=clamp(side,-.372,.372)
      depth=smooth(.04,-.23,y-a.waterLine)
    }
  })
  a.scoop=damp(a.scoop,lateral,18,dt)
  a.dip=damp(a.dip,depth,16,dt)
  if(dipWeight(a)<.94)return
  const bill=strikePoint(a)
  const h=surface(bill.x,bill.z,w.time,w.weather.flood)
  const submerged=h-bill.y
  if(ground(bill.x,bill.z)>h-.056)return
  if(!a.contacted&&submerged>-.023){
    const splash={x:bill.x,y:h,z:bill.z}
    w.emit(a,'splash',.531,splash)
    w.events[w.events.length-1].yaw=a.yaw
    a.contacted=true
    a.wet=Math.max(.31,a.wet)
    a.speed*=.893
  }
  let catchFish:Fish|undefined,near=Infinity
  for(const f of targets){
    const q=flank(f,bill)
    const dx=bill.x-q.x,dz=bill.z-q.z
    // Length of the open bill and a narrow transverse contact width.
    const delta=Math.hypot((dx*s+dz*c)*.741,(dx*c-dz*s)*1.163,(q.y-bill.y)*.938)
    if(delta>=near||delta>.119*a.size+.109*f.length)continue
    near=delta
    catchFish=f
  }
  if(!catchFish)return
  landFish(w,a,catchFish,flank(catchFish,bill))
}

export function landFish(w:World,a:Animal,f:Fish,contact:Aim){
  a.goal=contact
  a.hit=true
  a.catchAge=0
  a.catchId=f.id
  a.chaseFish=-1
  f.amount=0
  f.lastBite=w.time
  if(a.air)a.vertical=Math.max(1.19,a.vertical)
  a.stamina=clamp(a.stamina+.07)
  w.emit(a,'fish',1,a.goal)
  for(const other of w.shoals.pools[f.shoal].school){
    if(other!==f)other.startle=1
  }
}

export function swallow(w:World,a:Animal,dt:number){
  a.catchAge+=dt
  if(a.alive&&a.catchAge<swallowTime)return
  if(a.alive){
    a.hunger=clamp(a.hunger-.462)
    a.thirst=clamp(a.thirst-.476)
    a.vitality=clamp(a.vitality+.024)
    w.emit(a,'eat',.54,a.at(a.species.skull,a.species.eye*.837))
  }
  a.catchId=-1
}

export function tossHead(a:Animal){
  if(a.catchId<0)return 0
  return smooth(.745,1.274,a.catchAge)*(1-smooth(1.489,swallowTime,a.catchAge))
}

export function closeBill(a:Animal){
  if(a.catchId<0)return 0
  const caught=smooth(.01,.08,a.catchAge)
  const swallow=smooth(1.18,1.41,a.catchAge)*(1-smooth(1.472,1.656,a.catchAge))
  return caught*mix(.101,.349,swallow)*(1-smooth(1.62,swallowTime,a.catchAge))
}
