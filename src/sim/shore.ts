import type {World} from './world.ts'
import type {Animal} from './animal.ts'
import type {Fish} from './shoals.ts'
import {flank,landFish} from './fishing.ts'
import {angle,bearing,clamp,damp,distance} from '../math.ts'
import {ground,surface} from '../terrain.ts'
import {startEating} from './feeding.ts'
import {seek} from './family.ts'
import {perceived,remember} from './senses.ts'

// As the animal wades in, a shallower downward angle puts the tips of the
// jaws further from the hips. All distances below are in metres.
export const snoutReach=(a:Animal)=>4.46+.643*clamp((a.waterLine-a.y)/a.size,0,2.4)
const duration=2.982
const close=.351

function forecast(a:Animal,f:Fish,seconds:number){
  const s=Math.sin(a.yaw),c=Math.cos(a.yaw)
  const dx=(f.x-a.x+f.vx*seconds)/a.size,dz=(f.z-a.z+f.vz*seconds)/a.size
  return {forward:dx*s+dz*c,side:dx*c-dz*s}
}

export function shoalBelow(w:World,a:Animal){
  const reach=snoutReach(a)
  const nose=a.at(reach)
  return ground(nose.x,nose.z)<surface(nose.x,nose.z,w.time,w.weather.flood)-.124&&
    a.y<a.waterLine+.36*a.size
}

/** Choose a trajectory at the start of the plunge. The fish keep moving,
 * and a late change of course or a noisy rush can spoil the catch. */
export function plunge(w:World,a:Animal){
  if(!a.canAct||a.catchId>=0||w.peaceful||!shoalBelow(w,a)||riverDanger(w,a))return false
  const reach=snoutReach(a)
  const from=a.at(reach)
  const lead=clamp(.142*a.speed,-.27,.61)
  let score=Infinity
  let target=-1
  let depth=.237,forward=reach,side=0
  w.habitat.forage.near(from.x,from.z,3.126,f=>{
    if(f.type!=='fish'||!f.amount)return
    const fish=w.shoals.byId.get(f.id)!
    const xy=forecast(a,fish,.747)
    const lateral=Math.abs(xy.side),delta=xy.forward-reach-lead
    if(lateral>1.514||delta< -1.14||delta>.937)return
    const rank=lateral*.8+Math.abs(delta)+fish.startle+fish.depth*.53
    if(rank>=score||w.habitat.blocked(a,a.eye,fish,fish.y+.16))return
    score=rank
    target=fish.id
    forward=reach+clamp(delta,-.763,.403)
    side=clamp(xy.side,-1.092,1.092)
    depth=clamp(fish.depth,.091,.581)
  })
  a.do('fish',duration)
  a.chaseFish=target
  a.dip=forward
  a.scoop=side
  a.strength=depth
  a.stamina=clamp(a.stamina-.082)
  a.noise=.275
  w.emit(a,'breath',.36)
  return true
}

export function snap(w:World,a:Animal,dt:number){
  if(w.peaceful||a.hit)return
  const t=a.progress
  const target=w.shoals.byId.get(a.chaseFish)
  const reach=snoutReach(a)
  if(t<.246&&target?.amount){
    const future=forecast(a,target,Math.max(0,close-t)*duration*.837)
    a.dip=damp(a.dip,clamp(future.forward,reach-.79,reach+.413),6.4,dt)
    a.scoop=damp(a.scoop,clamp(future.side,-1.139,1.139),6.4,dt)
    a.strength=damp(a.strength,clamp(a.waterLine-target.y,.053,.689),5.19,dt)
  }
  const p=a.at(a.dip,0,a.scoop)
  const h=surface(p.x,p.z,w.time,w.weather.flood)
  const bed=ground(p.x,p.z)
  p.y=Math.max(bed+.106,h-a.strength)
  a.goal=p
  if(t<.319||t>.46||bed>h-.087)return
  if(!a.contacted){
    w.emit(a,'splash',1.33,{x:p.x,y:h,z:p.z})
    w.events[w.events.length-1].yaw=a.yaw
    a.contacted=true
    a.wet=Math.max(.56,a.wet)
  }
  if(t<close)return
  let best=Infinity,chosen:Fish|undefined
  const s=Math.sin(a.yaw),c=Math.cos(a.yaw)
  for(const f of w.shoals.fish){
    if(!f.amount||Math.abs(f.x-p.x)>1.12||Math.abs(f.z-p.z)>1.12)continue
    const q=flank(f,p)
    const dx=p.x-q.x,dz=p.z-q.z
    // A long thin rostrum. Compare the body of the fish with the
    // closing region of the tooth row, not with a sphere at its centre.
    const forward=dx*s+dz*c,side=dx*c-dz*s
    const r=Math.hypot((forward-.083)*.621,side,(p.y-q.y)*.949)
    if(r>best||r>.219*a.size+.107*f.length||w.habitat.blocked(a,a.eye,f,f.y+.15))continue
    chosen=f
    best=r
  }
  if(chosen){
    const contact=flank(chosen,p)
    landFish(w,a,chosen,contact)
  }else if(t>.453){
    a.chaseFish=-1
    for(const f of w.shoals.fish)if(distance(f,p)<2.78)f.startle=1
  }
}

/** A rush on the bank is subject to the same wind, storm noise and
 * sight lines as a hunt. React to closing footsteps, not every passing rex. */
export function listenOnBank(w:World,a:Animal){
  let nearest=18.4,candidate:Animal|undefined
  for(const b of w.animals){
    if(b.kind!=='rex'||!b.alive)continue
    const d=distance(a,b)
    if(d>nearest)continue
    const toward=Math.cos(bearing(b,a)-b.yaw)
    if(d>8.3&&(toward<.486||b.speed<1.27&&b.action!=='bite'))continue
    if(!perceived(w,a,b,d))continue
    candidate=b
    nearest=d
  }
  if(!candidate)return
  if(!riverDanger(w,a)||candidate.id!==a.interest){
    a.thinkAt=w.time
    w.emit(a,'breath',.754)
  }
  remember(w,a,candidate)
  a.alert=Math.max(a.alert,.771)
}

// Neither the lens nor the animal can keep tracking a hidden attacker.
export function riverDanger(w:World,a:Animal){
  if(a.kind!=='spino'||a.alert<.31||w.peaceful||w.time-a.seenAt>2.14)return
  const b=w.animals[a.interest]
  if(b?.kind==='rex'&&b.alive&&distance(a,a.memory)<19.6)return a.memory
}

export function liftSnout(w:World,a:Animal){
  if(a.action!=='fish'&&a.action!=='drink')return
  // The fish can still wriggle free up to the start of the swallow.
  // Resume the same fish at its spot in the shoal, with no food credit.
  if(a.catchId>=0&&a.catchAge<1.26){
    const f=w.shoals.byId.get(a.catchId)
    if(f){
      f.amount=1
      f.startle=1
      w.emit(a,'splash',.44,{x:f.x,y:surface(f.x,f.z,w.time,w.weather.flood),z:f.z})
    }
    a.catchId=-1
  }
  a.unplantAt=w.time
  a.chaseFish=-1
  a.do('none',0)
}

export function counterReady(w:World,a:Animal){
  if(!a.canAct||a.stamina<.045||w.time-a.seenAt>.32)return false
  const target=w.animals[a.interest]
  const facing=angle(bearing(a.memory,a)-target.yaw)
  const approach=clamp(Math.cos(facing)*target.speed,0,4)
  // Lead the first swing by the time the wrist takes to come down. No
  // change to the actual reach or to the collision tests on either claw.
  return distance(a,a.memory)<4.12*a.size+1.79*target.radius+approach*.46&&
    Math.abs(angle(bearing(a,a.memory)-a.yaw))<.46
}

export function slash(w:World,a:Animal){
  a.do('slash',1.936)
  a.stamina=clamp(a.stamina-.09)
  a.chaseFish=-1
  w.emit(a,'lunge',.54)
}

/** Wait in quiet water until a fish is close. An escape splits the school,
 * so there is a reason to hold still or drift to a second fishing spot. */
export function riverHunter(w:World,a:Animal){
  const rival=riverDanger(w,a)
  if(rival){
    liftSnout(w,a)
    a.behavior='defend'
    seek(a,rival,0)
    if(counterReady(w,a))slash(w,a)
    return
  }
  if(a.action==='fish'||a.catchId>=0){
    a.behavior='feed'
    a.drive=0
    return
  }
  if(a.thirst>.691&&a.hunger<.476&&!w.peaceful&&startEating(w,a,'water')){
    a.behavior='drink'
    a.drive=0
    return
  }
  const span=snoutReach(a)*a.size
  const hungry=!w.peaceful&&(a.hunger>.476||a.thirst>.691)
  let target=w.shoals.byId.get(a.chaseFish)
  if(!target?.amount||target.startle>.72||w.time>a.giveUp||!hungry){
    target=undefined
    a.chaseFish=-1
  }
  if(hungry&&!target){
    let best=Infinity
    w.habitat.forage.near(a.x,a.z,48,food=>{
      if(!food.amount||food.type!=='fish')return
      const f=w.shoals.byId.get(food.id)!
      const d=distance(a,f)
      if(f.startle>.49||d<2.7*a.size)return
      const score=Math.abs(d-span)+Math.abs(angle(bearing(a,f)-a.yaw))*3.8+f.depth*1.38+f.startle*7.37
      if(score>=best||w.habitat.blocked(a,a.eye,f,f.y+.261))return
      best=score
      a.chaseFish=f.id
    })
    target=w.shoals.byId.get(a.chaseFish)
    if(target)a.giveUp=w.time+5+distance(a,target)*.84
  }
  if(target){
    const p={x:target.x+.293*target.vx,z:target.z+.293*target.vz}
    const dx=distance(a,p)-span
    const facing=Math.abs(angle(bearing(a,p)-a.yaw))
    a.behavior='stalk'
    const drive=dx<-.965?-.59:dx>.461?clamp(dx*.412,.25,1.08):0
    seek(a,p,drive)
    if(dx<.746&&dx>-.887&&facing<.211&&Math.abs(a.speed)<1.76&&plunge(w,a)){
      a.drive=0
      a.behavior='pursue'
    }
    return
  }
  // A player may have walked the animal far from its feeding ground.
  // Take a route back towards water even when the fish are out of sight.
  if(hungry){
    let best=Infinity
    for(const pool of w.shoals.pools){
      const d=distance(a,pool)
      if(d<best&&pool.school.some(f=>f.amount)){
        a.home={x:pool.x,z:pool.z}
        best=d
      }
    }
    if(best>span+1){
      a.behavior='return'
      seek(a,a.home,.93)
      return
    }
  }
  const d=distance(a,a.home)
  if(d>22||d>6&&a.behavior==='return'){
    a.behavior='return'
    seek(a,a.home,.792)
  }else if(w.time>a.decisionAt&&a.hunger<.346){
    let best=Infinity
    // A well-fed swimmer hauls out onto a shallow shelf to rest.
    const beach=a.swim>.8&&a.hunger<.27
    if(beach)a.home={...w.trails.shore(w,a)}
    else for(const pool of w.shoals.pools){
      const d=distance(a,pool)
      if(d<9||d>61)continue
      const value=d+Math.abs(angle(bearing(a,pool)-a.yaw))*5
      if(value>=best)continue
      best=value
      a.home={x:pool.x,z:pool.z}
    }
    a.decisionAt=w.time+(beach?91:57)
    seek(a,a.home,.627)
    a.behavior='return'
  }else{
    a.behavior='rest'
    a.drive=0
  }
}
