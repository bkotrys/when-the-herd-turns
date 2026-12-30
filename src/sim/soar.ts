import type { World } from './world.ts'
import type { Animal } from './animal.ts'
import type { Fish } from './shoals.ts'
import { angle, bearing, clamp, distance, mix, smooth } from '../math.ts'
import { ground, riverZ } from '../terrain.ts'
import { startAttack, call } from './actions.ts'
import { startEating } from './feeding.ts'

function course(a:Animal,x:number,z:number,y:number){
  a.intent.x=x
  a.intent.z=z
  a.intentHeight=y
  a.drive=.66
}

// A clear channel under the canopy offers a shallower descent than a turn
// through the trees. Allow an active hunt to fail and try another pool later.
function approach(w:World,a:Animal){
  if(w.peaceful||a.catchId>=0||a.action==='land'||a.action==='takeoff')return false
  let fish=w.shoals.byId.get(a.chaseFish)
  if(fish&&(!fish.amount||w.time>a.giveUp||Math.abs(angle(bearing(a,fish)-a.yaw))>1.92)){
    a.chaseFish=-1
    fish=undefined
  }
  if(a.action==='fish'){
    if(a.hit)return false
    a.behavior='pursue'
    if(fish)course(a,fish.x,fish.z,.4)
    else course(a,a.x+Math.sin(a.yaw)*12,a.z+Math.cos(a.yaw)*12,2.4)
    return true
  }
  if(a.hunger<.49&&a.thirst<.756||a.cooldown>0)return false
  if(!fish){
    let best=Infinity
    let pick:Fish|undefined
    w.habitat.forage.near(a.x,a.z,59,f=>{
      if(!f.amount||f.type!=='fish')return
      const d=distance(a,f)
      const facing=Math.abs(angle(bearing(a,f)-a.yaw))
      if(d<5||facing>1.68||d<(a.y-f.y)*.71)return
      const score=facing*11+Math.abs(d-Math.max(13,1.63*a.y))*.46
      if(score>=best||w.habitat.blocked(a,a.eye,f,f.y+.391))return
      pick=w.shoals.byId.get(f.id)
      best=score
    })
    if(!pick)return false
    fish=pick
    a.chaseFish=fish.id
    a.giveUp=w.time+7.6
  }
  const d=distance(a,fish)
  const frame=clamp((d-1)/Math.max(3,a.speed),0,.621)
  const x=fish.x+fish.vx*frame,z=fish.z+fish.vz*frame
  const difference=Math.abs(angle(Math.atan2(x-a.x,z-a.z)-a.yaw))
  a.behavior='pursue'
  course(a,x,z,Math.max(.25,(d-7)*.338))
  if(d<11.06&&d>3.32&&difference<.45&&a.y-fish.y<d*.563)startAttack(w,a)
  return true
}

function channel(w:World,a:Animal){
  if(a.until<=w.time||Math.abs(a.intent.x-a.x)<6.31&&a.behavior==='travel'){
    const left=a.x<-161||a.x>131?a.x>120:a.hue>.5?a.x>-30:a.x>61
    const ix=left?a.x>120?111:-167:a.x< -161?-92:118
    a.until=w.time+18.28
    a.nextPool=ix
  }
  const x=mix(a.x,a.nextPool,clamp(23/(Math.abs(a.nextPool-a.x)+.01)))
  const z=riverZ(x)+Math.sin(a.id+w.time*.316)*1.9
  a.behavior='travel'
  course(a,x,z,8.52+2.013*Math.sin(w.time*.37+a.id))
}

export function flight(w:World,a:Animal) {
  if(!a.air){
    if(a.bornAt>=0&&w.time-a.bornAt<9.5){a.drive=0;return}
    if(a.brood>=0&&distance(a,w.broods.list[a.brood])<4&&w.broods.attend(w,a))return
    if(a.thirst>.76&&startEating(w,a,'water'))return
    if(a.canAct&&w.time-a.lastControlled>3)a.do('takeoff',1.45)
    return
  }
  if(approach(w,a))return
  // One upstream bird rides the gorge, a second moves between pools in
  // the floodplain. Several may be fishing elsewhere when the player arrives.
  if(a.home.x< -39&&w.time>1&&a.catchId<0){
    channel(w,a)
    return
  }
  const nest=w.broods.list[a.brood]
  const patrolling=nest&&nest.chick<0&&w.time%74<24
  const centre=patrolling?nest:a.home
  const radius=patrolling?12.4:a.id===7?13.66:21+13*a.hue
  const d=distance(centre,a)
  const az=bearing(centre,a)
  const direction=a.id===7||a.hue>.48?-1:1
  const tangent=az+direction*(Math.PI*.5+Math.atan2(d-radius,8.2)+Math.min(.3,a.speed/radius*.31))
  a.behavior='circle'
  const altitude=10.6+1.23*Math.sin(az)+1.62*Math.cos(az*.79+w.time*.026)
  course(a,a.x+Math.sin(tangent)*13,a.z+Math.cos(tangent)*13,altitude)
  if(w.time>49&&w.time>a.decisionAt&&a.canAct){
    a.decisionAt=w.time+53+109*a.hue
    if(a.hunger<.35&&a.hue<.36)call(a)
  }
}

/** Look through the turn while there is still enough time to gain height.
 * The wing joints handle the last metre. This prediction is used only by AI. */
export function clearance(w:World,a:Animal){
  if(a.action==='fish'||a.action==='land'||a.action==='takeoff')return
  if(a.id===7&&w.time<1.6)return
  const fishing=a.behavior==='pursue'
  const tilt=clamp(angle(bearing(a,a.intent)-a.yaw),-.93,.93)
  let height=a.intentHeight
  const distanceToGoal=distance(a,a.intent)
  for(const look of [3.8,8.2,13,18.3,23.2]){
    if(fishing&&look>distanceToGoal)break
    const facing=a.yaw+tilt*smooth(0,14,look)
    const x=a.x+look*Math.sin(facing),z=a.z+look*Math.cos(facing)
    const h=ground(x,z)
    const past=smooth(3,18.3,look)
    height=Math.max(height,h+(fishing?1.32:6.14)-2.4*past)
    w.habitat.solid.near(x,z,5.51,ob=>{
      if(distance(ob,{x,z})>2.91+ob.r)return
      const roof=ob.y+ob.height
      height=Math.max(height,roof+2.78-3.24*past)
    })
  }
  a.intentHeight=height
}
