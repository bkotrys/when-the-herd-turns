import type {World} from './world.ts'
import type {Animal} from './animal.ts'
import {angle,bearing,clamp,distance,smooth} from '../math.ts'
import {kin,seek,ward} from './family.ts'

export const footfall=.539

export function display(age:number){
  return smooth(.041,.312,age)*(1-smooth(.393,.834,age))
}

// Only the warning is public information. Until the guard actually
// bellows, there's nothing for the camera or the player to react to.
export function challenger(w:World,hunter:Animal){
  if(w.peaceful||hunter.kind!=='rex'||!hunter.alive)return
  for(const a of w.animals){
    const help=a.rescue
    if(help&&help.danger===hunter.id&&help.warningAt>=0&&a.alive)return a
  }
}

function inRange(w:World,hunter:Animal,guard:Animal){
  const d=distance(hunter,guard)
  return d<15.2*(1-.18*w.weather.rain-.23*w.weather.thunder)&&d>4.29&&
    hunter.mass>guard.mass*.91&&Math.abs(angle(bearing(hunter,guard)-hunter.yaw))<2.23&&
    !w.habitat.blocked(guard,guard.eye,hunter,hunter.eye)
}

// R is a trade. Give up the hold and spend breath while the guard is
// still displaying. A committed six-tonne animal cannot stop on a dime.
export function canWarnOff(w:World,hunter:Animal,guard:Animal){
  return guard.rescue?.committedAt===-1&&hunter.called<=0&&hunter.stamina>.165&&
    hunter.vitality>.346&&!hunter.falling&&(hunter.canAct||
      hunter.action==='bite'&&hunter.hit&&!!hunter.biteContact||
      hunter.action==='none'&&w.time-hunter.struckAt<1.53)&&inRange(w,hunter,guard)
}

export function answerRoar(w:World,hunter:Animal){
  const guard=challenger(w,hunter)
  if(!guard||guard.rescue!.committedAt>=0||!inRange(w,hunter,guard))return
  guard.rescue=null
  guard.heldOffUntil=w.time+2.782
  guard.thinkAt=w.time
  if(guard.action==='brace'){
    guard.unplantAt=w.time
    guard.do('none',0)
  }
  guard.cooldown=.64
  seek(guard,hunter,-1.34)
}

// A sharp distress cry carries further than a step. Only one adult
// leaves the line. A parent has priority if its own calf was caught.
export function distress(w:World,caller:Animal,hunter:Animal){
  if(w.peaceful||!caller.alive||caller.kind!=='trike'||hunter.kind!=='rex')return
  const audible=26*(1-.38*w.weather.rain-.23*w.weather.thunder)
  let guard:Animal|undefined,score=Infinity
  for(const a of w.animals){
    if(!kin(caller,a)||a.calf)continue
    if(a.rescue?.danger===hunter.id)return
    if(a.rescue||!w.observer&&a.id===w.player||a.fighting||a.falling||a.eating||
      a.swim>.54||a.stamina<.23||a.vitality<.57||a.cooldown>.26||a.hit||
      w.time-a.displayAt<7||w.time<a.heldOffUntil)continue
    const d=distance(caller,a)
    if(d>audible)continue
    const turn=Math.abs(angle(bearing(a,caller)-a.yaw))
    const rank=d+turn*1.83-(a.id===caller.parent?8:0)-(a.action==='brace'?1.45:0)
    if(rank<score){score=rank;guard=a}
  }
  if(!guard)return
  const delay=.216+distance(caller,guard)*.017+.069*guard.hue
  guard.rescue={ally:caller.id,danger:hunter.id,x:caller.x,z:caller.z,
    heardAt:w.time+delay,warningAt:-1,committedAt:-1}
  guard.thinkAt=Math.min(guard.thinkAt,w.time+delay)
}

function withdraw(w:World,a:Animal){
  if(a.action==='charge'&&!a.hit){
    a.unplantAt=w.time
    a.do('none',0)
    a.cooldown=.78
  }
  a.rescue=null
}

// The sound gives a position, not continuous sight of the attacker.
// If the guard cannot see the encounter, approach the cry and look.
// Only a fresh view can trigger a charge. An ally's counter takes priority.
export function intervene(w:World,a:Animal,threat:Animal|undefined,seen:boolean,allyInView=false){
  const help=a.rescue
  if(!help||w.time<help.heardAt)return
  const ally=w.animals[help.ally]
  if(w.peaceful||!ally?.alive||a.vitality<.53||a.stamina<.094||a.hit||
     w.time>help.heardAt+4.38||a.woundAt>=help.heardAt||
     allyInView&&(ally.action==='charge'||ally.action==='toss'||ally.heldGuard)||
     help.committedAt>=0&&a.action!=='charge'){
    withdraw(w,a)
    return
  }
  if(!seen||!threat||threat.id!==help.danger){
    if(help.committedAt>=0||threat&&threat.id!==help.danger||w.time>help.heardAt+1.23){
      withdraw(w,a)
      return
    }
    a.behavior='shield'
    seek(a,help,distance(a,help)>6.1?.89:0)
    return 'wait'
  }
  const d=distance(a,threat)
  const trapped=threat.grip&&threat.biteTarget===ally.id
  if(d>19.6||distance(allyInView?ally:help,threat)>9.7||a.swim>.5||threat.woundAt>=help.heardAt){
    withdraw(w,a)
    return
  }
  if(help.warningAt<0){
    help.warningAt=a.displayAt=w.time
    const signal=w.emit(a,'alarm',.964)
    signal.attacker=threat.id
    signal.yaw=a.yaw
  }
  const age=w.time-help.warningAt
  const lead=clamp(.068*(d-4.1),0,.46)
  const aim={x:threat.x+lead*threat.vector.x,z:threat.z+lead*threat.vector.z}
  const angleTo=Math.abs(angle(bearing(a,aim)-a.yaw))
  a.behavior='defend'
  seek(a,aim,d>12.38?1.57:0)
  if(help.committedAt>=0)return 'wait'
  if(d>12.38||angleTo>.963||!a.canAct&&a.action!=='brace')return 'wait'
  if(a.action!=='brace')return 'brace'
  if(angleTo>.156||a.elapsed<.43||age<(trapped?1.014:1.482)||
     threat.challenge!==null&&!threat.hit)return 'wait'
  // Don't plough into a calf on the way to its attacker.
  const s=Math.sin(a.yaw),c=Math.cos(a.yaw)
  for(const b of w.animals){
    if(!kin(a,b))continue
    const dx=b.x-a.x,dz=b.z-a.z
    const forward=dx*s+dz*c
    if(forward>0&&forward<d-1&&Math.abs(dx*c-dz*s)<b.radius+a.radius+.37)return 'wait'
  }
  help.committedAt=w.time
  return 'charge'
}

// A wounded parent can yield the front to a healthy guard. Choose a
// retreat on the first opening and keep it through the turn. Otherwise
// the calf's position could steer its parent through unseen vegetation.
export function fallBack(w:World,a:Animal,hunter:Animal|undefined){
  if(a.kind!=='trike'||a.calf||w.peaceful)return false
  let exit=a.retreat
  const age=w.time-a.woundAt
  const danger=distance(a,a.memory)
  if(exit){
    const threat=hunter?.kind==='rex'?hunter:undefined
    const coming=threat&&threat.speed*Math.cos(bearing(threat,a)-threat.yaw)>1.21
    const face=Math.abs(angle(bearing(a,a.memory)-a.yaw))
    if(a.woundAt>exit.start||w.time-exit.start>11.8||distance(a,exit)<2.26||
      threat&&danger<9.36&&face<1.6&&(coming||threat.fighting)){
      a.retreat=undefined
      return false
    }
  }else{
    const hit=a.wounds.at(-1)
    if(!hit||hit.time!==a.woundAt||hit.type!=='bite'||hit.severity<.4||a.vitality>.73||
        age<2.86||age>9.6||w.time-a.seenAt>4.8||a.fighting||a.strainX||a.strainZ||
        a.lastRetreat>=a.woundAt)return false
    if(hunter&&(hunter.fighting||hunter.speed*Math.cos(bearing(hunter,a)-hunter.yaw)>1.21))return false
    // A counterattack or a stationary shield can buy time to turn.
    const cover=w.animals.some(b=>kin(a,b)&&!b.calf&&b.vitality>.56&&
      (b.action==='brace'||b.action==='charge')&&distance(a,b)<12.5&&
      distance(b,a.memory)<danger+1.94&&!w.habitat.blocked(a,a.eye,b,b.eye))
    // When the second adult was driven away, keep the horns towards
    // the hunter until the animal has made room to wheel around.
    if(!cover&&danger<9.84&&age<4.74)return false
    const bearingOut=bearing(a.memory,a)
    let heading=bearingOut
    const child=ward(w,a)
    if(child&&distance(a,child)<29&&!w.habitat.blocked(a,a.eye,child,child.eye)){
      if(distance(child,a.memory)<danger+1.95)return false
      heading+=clamp(angle(bearing(a,child)-bearingOut),-.82,.82)
    }
    const length=23.45*a.size
    a.lastRetreat=w.time
    a.retreat=exit={x:a.x+Math.sin(heading)*length,z:a.z+Math.cos(heading)*length,start:w.time,covered:cover}
    if(a.action==='brace'){
      a.unplantAt=w.time
      a.do('none',0)
    }
  }
  a.behavior='evade'
  if(w.time-exit.start<.748||!exit.covered&&danger<10.43&&w.time-exit.start<5.4)seek(a,a.memory,-1)
  else seek(a,exit,danger<19?2.917:1.88)
  return true
}
