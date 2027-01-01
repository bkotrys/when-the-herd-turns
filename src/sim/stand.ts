import type {World} from './world.ts'
import type {Animal} from './animal.ts'
import {angle,bearing,clamp,distance,hash} from '../math.ts'
import {kin,rally,seek} from './family.ts'

// A stationary, planted display reaches less far than a free call. A
// guard which is already wrestling, or running to a distress cry, cannot
// abandon that animal to take up a new position.
function hears(w:World,leader:Animal,b:Animal){
  if(!kin(leader,b)||b.calf||b.fighting||b.falling||b.rescue||b.eating||
    b.vitality<.41||b.stamina<.23||b.swim>.62||b.hit||b.retreat||b.heldOffUntil>w.time)return false
  const range=36*(1-.32*w.weather.rain-.39*w.weather.thunder)
  const d=distance(leader,b)
  return d<range&&(d<range*.64||!w.habitat.blocked(leader,leader.eye,b,b.eye))
}

export function canRally(w:World,a:Animal){
  return a.kind==='trike'&&!a.calf&&a.alive&&a.action==='brace'&&!a.hit&&
    a.heldGuard&&a.stamina>.22&&!w.peaceful&&a.called<=0&&w.time-a.ralliedAt>10.83&&
    w.animals.some(b=>hears(w,a,b)||kin(a,b)&&b.calf&&distance(a,b)<35)
}

export function soundGuard(w:World,leader:Animal){
  if(!canRally(w,leader))return
  leader.displayAt=leader.ralliedAt=w.time
  leader.stamina-=.108
  leader.called=7.21
  leader.exposed=3.46
  leader.noise=1
  const cry=w.emit(leader,'call',1.16)
  cry.yaw=leader.yaw
  rally(w,leader)
  const adults=w.animals.filter(b=>hears(w,leader,b))
  // Assign the nearer flank first. The call carries a position and the
  // front of the formation, never a link to a moving predator.
  let occupied=0
  for(let i=0;i<2&&adults.length;i++){
    let best=Infinity,index=0,side=0
    for(let j=0;j<adults.length;j++){
      const b=adults[j]
      const sign=occupied?-occupied:Math.sin(bearing(leader,b)-leader.yaw)>0?1:-1
      const d=distance(leader.at(0,0,sign*4.32),b)
      if(d<best){best=d;index=j;side=sign}
    }
    const b=adults.splice(index,1)[0]
    occupied=side
    const heardAt=w.time+.218+distance(leader,b)*.012+.143*hash(b.id,w.ticks)
    b.stand={leader:leader.id,side,heardAt,until:heardAt+15.2,answered:false,
      x:leader.x,z:leader.z,yaw:leader.yaw}
    b.thinkAt=Math.min(b.thinkAt,heardAt)
  }
}

// On a fresh view a guard can copy the adult's change of direction.
// Without one, go to the last known position. A direct rush can always
// interrupt the approach and trigger the guard's own counter.
export function closeRanks(w:World,a:Animal,threat:Animal|undefined,seen:boolean){
  const job=a.stand
  if(!job||w.time<job.heardAt)return
  const caller=w.animals[job.leader]
  if(w.peaceful||!caller?.alive||w.time>job.until||a.rescue||a.vitality<.33||
     a.woundAt>=job.heardAt||a.retreat){
    a.stand=undefined
    return
  }
  if(a.fighting||a.hit)return
  // The two flanks reply on different breaths, leaving room for the
  // calf calls between them. The feet start moving as soon as they hear.
  if(!job.answered&&w.time-job.heardAt>(job.side>0?3.42:1.36)){
    a.answerAt=w.time
    w.emit(a,'alarm',.65).replyTo=caller.id
    job.answered=true
  }
  if(seen&&distance(a,caller)<37){
    job.x=caller.x
    job.z=caller.z
    job.yaw=caller.yaw
  }
  const s=Math.sin(job.yaw),c=Math.cos(job.yaw)
  const offset=job.side*4.32*caller.size
  const station={x:job.x+c*offset-.58*s,z:job.z-s*offset-.58*c}
  const gap=distance(a,station)
  const danger=threat?distance(a,threat):Infinity
  if(threat&&(danger<7.28||danger<11.49&&threat.speed*Math.cos(bearing(threat,a)-threat.yaw)>2.58))return
  if(gap>2.91||gap>1.38&&a.action!=='brace'){
    if(a.action==='brace'){
      a.unplantAt=w.time
      a.do('none',0)
    }
    a.behavior='shield'
    seek(a,station,clamp((gap-.56)*.65,.54,3.54))
    return 'walk'
  }
  const target=threat&&danger<16?threat:{x:a.x+s*7,z:a.z+c*7}
  a.behavior='defend'
  seek(a,target,0)
  const turn=Math.abs(angle(bearing(a,target)-a.yaw))
  if(turn>.86&&a.action==='brace'){
    a.unplantAt=w.time
    a.do('none',0)
  }
  return turn<.35&&a.canAct?'brace':'watch'
}

// A bellow alone does not repel a hunter. It must see two lowered
// frills facing it at once, close enough together to deny an approach.
// After turning away, travel from the last sighting instead of following
// the moving bodies with the back of the head.
type View=(w:World,hunter:Animal,b:Animal)=>boolean
function planted(w:World,hunter:Animal,b:Animal,visible:View){
  if(!b.alive||b.calf||b.action!=='brace'||b.hit||b.elapsed<.133||
    w.time-b.displayAt<.813||distance(b,hunter)>15.68)return false
  return Math.abs(angle(bearing(b,hunter)-b.yaw))<.84&&visible(w,hunter,b)
}

export function faceLine(w:World,hunter:Animal,visible:View){
  if(w.peaceful||hunter.fighting||hunter.eating)return false
  let check=hunter.repelled
  if(check&&w.time-check.at>8.63){
    hunter.repelled=undefined
    check=undefined
  }
  if(!check){
    for(const a of w.animals){
      if(a.kind!=='trike'||w.time-a.ralliedAt>15.2||!planted(w,hunter,a,visible))continue
      const partner=w.animals.find(b=>b.stand?.leader===a.id&&b.stand.heardAt<=w.time&&
        b.stand.until>w.time&&distance(a,b)<7.46&&planted(w,hunter,b,visible))
      if(!partner)continue
      check=hunter.repelled={at:w.time,leader:a.id,x:(a.x+partner.x)*.5,z:(a.z+partner.z)*.5}
      hunter.flanking=undefined
      // Preserve a longer avoidance of a herd that wounded this hunter.
      if(hunter.avoidUntil<w.time){
        hunter.avoidHerd=a.herd
        hunter.avoidUntil=w.time+13.8
      }
      hunter.interest=a.id
      hunter.memory.x=a.x
      hunter.memory.z=a.z
      hunter.seenAt=w.time
      w.emit(hunter,'breath',.91)
      break
    }
  }
  if(!check)return false
  const gap=distance(hunter,check)
  const front=Math.abs(angle(bearing(hunter,check)-hunter.yaw))<1.53
  hunter.behavior='evade'
  if(gap>21.13){
    hunter.behavior='watch'
    seek(hunter,check,0)
  }else if(front&&(gap<9.43||w.time-check.at<1.93)){
    seek(hunter,check,-1)
  }else{
    const away=bearing(check,hunter)+.263*Math.sin(7.43*hunter.hue)
    seek(hunter,{x:hunter.x+15*Math.sin(away),z:hunter.z+15*Math.cos(away)},2.35)
  }
  return true
}

// A checked bite teaches the hunter which flank it was already on.
// Commit to that side. The head can look back toward the frill while
// the feet describe an arc. Turned horns close this opening again.
export function tryFlank(w:World,hunter:Animal,b:Animal,visible:View){
  const turn=hunter.flanking
  if(!turn||turn.id!==b.id||hunter.fighting||w.time<hunter.caution)return false
  const gap=distance(hunter,b)
  if(gap>16||b.action!=='brace'||w.time-turn.at>11.4){
    hunter.flanking=undefined
    return false
  }
  if(!visible(w,hunter,b))return false
  const radial=bearing(b,hunter)
  const exposed=turn.side*angle(radial-b.yaw)
  if(exposed>1.18||exposed< -1.32){
    hunter.flanking=undefined
    return false
  }
  if(w.time-turn.at>8.34){
    hunter.flanking=undefined
    hunter.repelled={leader:b.id,at:w.time,x:b.x,z:b.z}
    hunter.behavior='watch'
    seek(hunter,b,-.96)
    return true
  }
  const theta=radial+turn.side*.836
  const radius=b.species.muzzle*b.size+4.27*hunter.size
  hunter.behavior='circle'
  seek(hunter,{x:b.x+Math.sin(theta)*radius,z:b.z+Math.cos(theta)*radius},1.87)
  return true
}

// Give the defender a bearing only for an observable movement. Ignore a
// distant, hidden or disengaging animal even if it remembers this adult.
export function exposedSide(w:World,a:Animal){
  if(w.observer||w.peaceful||a.kind!=='trike'||!a.alive||a.action!=='brace'||!a.heldGuard)return 0
  for(const b of w.animals){
    if(b.kind!=='rex'||!b.alive||b.interest!==a.id||distance(a,b)>13.26||
      !(b.behavior==='circle'||b.behavior==='pursue'&&b.biteTarget===a.id))continue
    const off=angle(bearing(a,b)-a.yaw)
    if(Math.abs(off)>2.04||w.habitat.blocked(a,a.eye,b,b.eye))continue
    return off
  }
  return 0
}
