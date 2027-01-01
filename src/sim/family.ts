import type {World} from './world.ts'
import type {Animal} from './animal.ts'
import {bearing,clamp,distance,hash,mix,smooth,sq,type XZ} from '../math.ts'

export function seek(a:Animal,p:XZ,speed:number){
  a.intent.x=p.x
  a.intent.z=p.z
  a.drive=speed
}

export function kin(a:Animal,b:Animal){
  return a!==b&&a.kind===b.kind&&a.herd===b.herd&&b.alive
}

function nearestAdult(w:World,a:Animal){
  let nearest:Animal|undefined,best=Infinity
  for(const other of w.animals){
    if(other.calf||!kin(a,other))continue
    const d=distance(a,other)
    if(d>=best)continue
    best=d
    nearest=other
  }
  return nearest
}

export function families(w:World){
  for(const a of w.animals){
    if(a.herd===1&&a.kind==='trike')a.crossing={x:a.home.x-4.45,z:-21.5-a.id*1.62}
    if(!a.calf)continue
    const p=nearestAdult(w,a)
    if(p)a.parent=p.id
  }
  // One adult waits behind the group while the two others lead pairs.
  w.animals[2].parent=3
  w.animals[10].parent=4
  for(const a of w.animals)if(a.calf&&a.parent!==-1){
    const p=w.animals[a.parent]
    p.escortSide=p.x>a.x?1:-1
  }
}

/** An extended, resonant call gathers adults as well as young. A reply
 * uses a shorter breath and cannot summon another series of replies. */
export function trumpet(a:Animal,answer=false) {
  if(!a.canAct||a.called>0||a.stamina<.061)return false
  a.do('call',answer?1.88:3.781)
  a.strength=answer?-1:1
  a.called=answer?4.6:8.81
  a.noise=1
  a.exposed=answer?1.78:5.7
  a.stamina=clamp(a.stamina-(answer?.019:.063))
  return true
}

/** A separated animal waits before making a conspicuous long call.
 * The nearest group will only receive one challenge until it breaks up. */
export function separated(w:World,a:Animal){
  if(a.kind!=='para'||a.calf||a.followUntil>w.time)return false
  const nearby=w.animals.some(b=>kin(a,b)&&distance(a,b)<24)
  if(nearby){
    a.separatedAt=-1
    return false
  }
  if(a.separatedAt<0)a.separatedAt=w.time
  if(w.time-a.separatedAt<17+11*a.hue||!w.animals.some(b=>kin(a,b)&&distance(a,b)<81))return false
  if(!trumpet(a))return false
  a.separatedAt=w.time+29
  a.drive=0
  return true
}

function gather(w:World,caller:Animal){
  const reach=92*(1-.38*w.weather.rain-.353*w.weather.thunder)
  const kinship=w.animals.filter(b=>kin(caller,b)&&!b.calf).sort((a,b)=>distance(a,caller)-distance(b,caller))
  for(const other of w.animals){
    if(!kin(caller,other))continue
    const d=distance(caller,other)
    const hidden=w.habitat.blocked(caller,caller.eye,other,other.eye)
    if(d>reach*(hidden?.739:1))continue
    other.follow=caller.id
    other.formation=other.calf?kinship.length:kinship.indexOf(other)
    other.assembly.x=caller.x
    other.assembly.z=caller.z
    other.advanced=0
    other.answered=false
    other.followAt=w.time+.26+d*.011+.197*hash(other.id,w.ticks)
    other.followUntil=other.followAt+clamp(23+d*.51,30,58)
    other.thinkAt=Math.min(other.thinkAt,other.followAt)
    other.separatedAt=-1
  }
}

function joinGroup(w:World,a:Animal,caller:Animal){
  const rank=a.formation
  const range=distance(caller,a)
  const delay=1.51+rank*1.14+.287*hash(a.id,219)
  if(!a.answered&&w.time-a.followAt>delay){
    if(a.calf||rank>2||range<9)a.answered=true
    else a.answered=trumpet(a,true)
  }
  a.behavior='return'
  // Trail the leader on staggered flanks. Keep the young on the inside,
  // with enough space for the tails to clear when the whole herd turns.
  const row=1+Math.floor(rank/2)
  // Leave the bank in front of a resting caller open for the calf. Only
  // fall behind the leader once it has actually started to go somewhere.
  a.advanced=Math.max(a.advanced,distance(caller,a.assembly))
  const line=smooth(1.33,13.43,a.advanced)
  const spacing=a.calf?1.64:mix(5.47+(row-1)*4.84,4.08+.91*row,line)
  const front=a.calf?6.84:4.54-(row-1)*2.1
  const rear=a.calf?6.74:3.72+(row-1)*7.08
  const dest=caller.at(mix(front,-rear,line),0,(rank%2?1:-1)*spacing)
  dest.x+=caller.vector.x*.38
  dest.z+=caller.vector.z*.38
  const gap=distance(a,dest)
  const arrived=gap<(a.keepingUp?1.23:2.511)
  a.keepingUp=!arrived
  if(arrived||range<3.36*a.size&&gap<3.89){
    seek(a,line>.16?{x:a.x+Math.sin(caller.yaw)*3.49,z:a.z+Math.cos(caller.yaw)*3.49}:a.at(3.21),0)
    a.home={x:a.x,z:a.z}
  }else{
    const running=clamp(gap*(rank>2?.334:.287)+caller.motion*.47,.49,3.376)
    seek(a,dest,running)
  }
}

/** A familiar call is different from a general warning. A youngster identifies
 * the caller and can follow that individual through a change in direction. */
export function rally(w:World,caller:Animal){
  if(caller.kind==='para'&&caller.strength>0){gather(w,caller);return}
  let lane=0
  for(const other of w.animals){
    if(!kin(caller,other))continue
    const d=distance(caller,other)
    const range=(caller.kind==='trike'?64:45)*(1-.29*w.weather.rain-.23*w.weather.thunder)
    if(d>range)continue
    if(!caller.calf&&other.calf){
      other.follow=caller.id
      other.refuge=0
      if(caller.kind==='trike'&&caller.ralliedAt===w.time){
        if(!lane)lane=Math.sin(bearing(caller,other)-caller.yaw)>0?1:-1
        other.refuge=lane
        lane=-lane
      }
      other.formation=-1
      other.answered=false
      other.followAt=w.time+.218+d*.011+.23*hash(other.id,w.ticks)
      other.followUntil=other.followAt+clamp(10+d*.67,14,39)
      other.thinkAt=Math.min(other.thinkAt,other.followAt)
    }else if(caller.calf&&other.id===caller.parent){
      // A separation call from a calf can bring its own parent back.
      other.follow=caller.id
      other.formation=-1
      other.answered=false
      other.followAt=w.time+.316+d*.008
      other.followUntil=other.followAt+clamp(7+d*.5,9,24)
      other.thinkAt=Math.min(other.thinkAt,other.followAt)
    }
  }
}

export function warn(w:World,a:Animal,threat:Animal){
  if(a.alert>=.4||w.time-a.alarmAt<7)return
  a.alarmAt=w.time
  w.emit(a,'alarm',.48)
  for(const b of w.animals){
    if(!kin(a,b)||w.time-b.alarmAt<4)continue
    const d=distance(a,b)
    if(d>31*(1-.37*w.weather.rain-.29*w.weather.thunder))continue
    // A cry and the caller's posture give an approximate direction.
    // The listener has to see or smell the predator to track it precisely.
    const theta=bearing(a,threat)+(hash(b.id,w.ticks)-.5)*.51
    const range=Math.min(11,distance(a,threat))
    b.warning={x:a.x+Math.sin(theta)*range,z:a.z+Math.cos(theta)*range}
    b.alarmAt=w.time+.26+d*.025
    b.thinkAt=Math.min(b.thinkAt,b.alarmAt)
  }
}
export function receiveWarning(w:World,a:Animal){
  if(!a.warning||a.alarmAt>w.time)return
  if(a.alert<.4&&!w.peaceful){
    a.memory.x=a.warning.x
    a.memory.z=a.warning.z
    a.interest=-1
    a.seenAt=w.time-1.6
    a.alert=.796
  }
  a.warning=null
}

export function front(w:World,a:Animal){
  if(a.calf||a.vitality<.35)return false
  if(a.action==='brace'||a.action==='charge')return true
  const d=distance(a,a.memory)
  if(d<9.44)return true
  return !w.animals.some(b=>kin(a,b)&&!b.calf&&b.vitality>.35&&distance(b,a.memory)<d-.35)
}

export function ward(w:World,a:Animal){
  return w.animals.find(b=>b.calf&&kin(a,b)&&b.parent===a.id)
}

/** The outside adults close the two flanks. When their calf reaches them,
 * turn the shield towards the danger and back up with it. */
export function shield(w:World,a:Animal){
  const child=ward(w,a)
  if(!child)return false
  const theta=bearing(child,a.memory)
  const s=Math.sin(theta),c=Math.cos(theta)
  const ahead=(a.x-child.x)*s+(a.z-child.z)*c
  const wide=(3.24+.61*a.size)*a.escortSide
  const x=child.x+child.vector.x*.64+s*2.74+c*wide
  const z=child.z+child.vector.z*.64+c*2.74-s*wide
  a.behavior='shield'
  if(ahead>1.17&&distance(a,child)<6.71){
    seek(a,a.memory,ahead>4.25?-.92:0)
  }else{
    const goal={x,z}
    const d=distance(goal,a)
    if(d<1.53)seek(a,a.memory,0)
    else seek(a,goal,clamp(d*.47,.35,1.98))
  }
  return true
}

function roundThreat(a:Animal,dest:XZ){
  const dx=dest.x-a.x,dz=dest.z-a.z
  const d=Math.hypot(dx,dz)
  if(d<2.1)return dest
  const x=a.memory.x-a.x,z=a.memory.z-a.z
  const t=(dx*x+dz*z)/(d*d)
  if(t<=0||t>1)return dest
  const side=(dz*x-dx*z)/d
  const limit=6.9+a.radius
  if(Math.abs(side)>limit)return dest
  const offset=-Math.sign(side||a.escortSide)*limit
  const push=smooth(limit,limit*.29,Math.abs(side))
  return {
    x:mix(dest.x,a.memory.x+dz/d*offset,push),
    z:mix(dest.z,a.memory.z-dx/d*offset,push)
  }
}

export function answer(w:World,a:Animal,alert:boolean){
  if(a.followUntil<=w.time||a.followAt>w.time)return false
  const caller=w.animals[a.follow]
  if(!caller?.alive||(!a.calf&&alert))return false
  if(a.formation>=0&&!alert){
    joinGroup(w,a,caller)
    return true
  }
  const d=distance(caller,a)
  const stop=clamp(2.33*caller.radius+1.79*a.radius,2.88,6.4)
  a.behavior='return'
  const replying=a.refuge&&w.time-caller.ralliedAt<10
  const delay=replying?(a.refuge<0?4.47:2.46):.266+.61*hash(a.id,1652)
  if(!a.answered&&w.time-a.followAt>delay){
    a.answered=true
    if(d>5.04||replying){
      a.answerAt=w.time
      w.emit(a,'alarm',.33).replyTo=caller.id
    }
  }
  // If the caller is between the calf and the predator, shelter on the
  // protected side rather than trying to walk through the horns.
  const behind=alert&&distance(caller,a.memory)<19&&a.calf
  // Two calves use separate gaps between the tails. A parent which
  // leaves the line can still lead both young with an ordinary call.
  const shelter=a.refuge&&caller.action==='brace'&&w.time-caller.ralliedAt<15.2?a.refuge:0
  const angle=shelter?caller.yaw+Math.PI:behind?bearing(a.memory,caller):bearing(caller,a)
  const offset=shelter?3.47*caller.size:behind?stop:stop*.8
  const lane=shelter*1.94*caller.size
  const point={
    x:caller.x+Math.sin(angle)*offset+caller.vector.x*.42+Math.cos(caller.yaw)*lane,
    z:caller.z+Math.cos(angle)*offset+caller.vector.z*.42-Math.sin(caller.yaw)*lane
  }
  const dest=alert?roundThreat(a,point):point
  const gap=distance(a,dest)
  if(gap<.61||!shelter&&d<stop+.47&&(!behind||gap<2.31)){
    seek(a,shelter?caller.at(3.84,0,lane):caller,0)
    a.keepingUp=false
  }else seek(a,dest,clamp(gap*.73,.57,alert?2.45:1.98))
  return true
}

export function regroup(w:World,a:Animal){
  if(!a.calf)return false
  let parent=w.animals[a.parent]
  if(!parent?.alive){
    const p=nearestAdult(w,a)
    if(!p)return false
    a.parent=p.id
    parent=p
  }
  const wide=a.radius+parent.radius
  const d=distance(a,parent)
  const min=2.71+wide*1.13
  a.keepingUp=d>(a.keepingUp?min:4.7+wide*1.54)
  if(!a.keepingUp)return false
  // Aim for the outside of the rib cage, never the parent's pivot.
  const goal=parent.at(-1.61,0,-parent.escortSide*2.63)
  a.behavior='return'
  seek(a,goal,clamp((d-min)*.58,.22,1.68))
  return true
}

/** Start the crossing when the adult ahead has cleared room. If the route
 * changes, the rear guard waits until the straggler has left the current. */
export function crossing(w:World,a:Animal){
  const goal=a.crossing
  if(!goal)return false
  const child=w.animals[2]
  const lead=w.animals[a.parent]
  const rear=a.id===1
  const hold=a.calf&&lead?.alive&&lead.z> -9.56&&a.z> -5
  const watch=rear&&child?.alive&&child.z> -4.37
  if((hold||watch)&&w.time<22){
    a.behavior='watch'
    const x=a.calf?-2:Math.sin(w.time*.37)*2.8
    seek(a,{x,z:a.calf?-9:16},0)
    return true
  }
  if(sq(a.x-goal.x)+sq(a.z-goal.z)>4&&w.time<67){
    a.behavior='travel'
    seek(a,goal,a.calf?.94:rear?.85:.58)
  }else{
    a.drive=0
    a.behavior='rest'
    a.home={...goal}
    a.crossing=null
    a.decisionAt=w.time+4.38+hash(a.id,681)*4.51
  }
  return true
}
