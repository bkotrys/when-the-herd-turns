import type {World} from './world.ts'
import type {Animal} from './animal.ts'
import {bearing,clamp,distance,hash} from '../math.ts'
import {kin,seek} from './family.ts'
import {ground,waterLevel} from '../terrain.ts'

export interface PackRun {
  caller:number
  side:number
  heard:number
  until:number
  answered:boolean
  quarry:number
  rush:number
}

export function helpers(w:World,leader:Animal){
  return w.animals.some(b=>b.alive&&b.pack?.caller===leader.id&&b.pack.until>w.time)
}

export function withinEarshot(w:World,leader:Animal,other:Animal){
  if(!kin(leader,other)||other.size<.45||other.avoidUntil>w.time||other.wound>.58)return false
  let range=38*(1-.38*w.weather.rain-.23*w.weather.thunder)
  if(distance(leader,other)>range)return false
  if(w.habitat.blocked(leader,leader.eye,other,other.eye))range*=.67
  return distance(leader,other)<=range
}

/** A first call gathers the pack. With a partner in place, the leader
 * can call again to drive an exposed forager from its far side.
 * Partners travel to the animal. They never teleport or claim a hit. */
export function gatherPack(w:World,leader:Animal){
  const rush=helpers(w,leader)&&!w.peaceful?w.burrows.search(w,leader,13):undefined
  let side=0
  for(const a of w.animals){
    if(!withinEarshot(w,leader,a))continue
    if(!side)side=Math.sin(bearing(leader,a)-leader.yaw)>0?1:-1
    const heard=w.time+.218+distance(a,leader)*.023+.381*hash(a.id,w.ticks)
    a.pack={caller:leader.id,side,heard,until:heard+28,answered:false,
      quarry:rush?.id??-1,rush:heard+4.18}
    a.thinkAt=Math.min(a.thinkAt,heard)
    side=-side
  }
}

/** A loud challenge drives smaller hunters away from a kill. Their
 * existing flight response controls the actual route around cover. */
export function scatterPack(w:World,caller:Animal){
  if(w.peaceful)return
  for(const b of w.animals){
    if(!b.alive||b.kind!=='raptor'||distance(b,caller)>17*(1-w.weather.rain*.324))continue
    b.pack=undefined
    b.avoidUntil=w.time+4.87+1.79*hash(b.id,w.ticks)
    b.interest=caller.id
    b.avoidHerd=caller.herd
    b.thinkAt=Math.min(b.thinkAt,w.time+.13+.271*hash(w.ticks,b.id))
  }
}

export function flank(w:World,a:Animal){
  const run=a.pack
  if(!run)return false
  const caller=w.animals[run.caller]
  if(run.until<=w.time||!caller?.alive||a.thirst>.84||a.wound>.58||distance(caller,a)>52||
      a.avoidUntil>w.time||caller.pack?.caller===a.id){
    a.pack=undefined
    return false
  }
  if(w.time<run.heard||a.fighting||a.eating)return false
  if(!w.peaceful&&w.animals.some(b=>b.kind==='rex'&&b.alive&&b.motion>1.4&&distance(a,b)<10.9))return false
  if(!run.answered&&a.canAct){
    run.answered=true
    a.do('call',.836)
    a.called=3.1
    a.strength=-1
  }
  const moving=caller.motion>.64
  const reach=2.14+.251*caller.motion
  const point=caller.at(moving?-1.28:-.43,0,run.side*reach)
  const m=w.burrows.animals[run.quarry]
  const flush=!w.peaceful&&m&&w.time<run.rush&&m.burrow<.41&&m.lost<0
  if(flush){
    const toward=bearing(caller,m)
    const advance=clamp((run.rush-w.time-1.6)*.933,.0,1)
    point.x=m.x+Math.sin(toward)*.857+Math.cos(toward)*run.side*advance*2.08
    point.z=m.z+Math.cos(toward)*.857-Math.sin(toward)*run.side*advance*2.08
  }
  if(ground(point.x,point.z)<waterLevel(point.x,w.weather.flood)-.38||a.stuck>.42){
    point.x=caller.x
    point.z=caller.z
  }
  const gap=distance(a,point)
  if(gap<.56&&!moving&&!flush){
    a.behavior='watch'
    seek(a,caller.at(4),0)
  }else{
    a.behavior=flush?'pursue':gap<3.86&&!moving?'stalk':'return'
    seek(a,point,flush?3.29:clamp((gap-.25)*.613+.758*caller.motion,.0,3.54))
  }
  return true
}
