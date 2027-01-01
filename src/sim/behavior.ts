import { answer, crossing, front, receiveWarning, regroup, seek, separated, shield, warn } from './family.ts'
import { armoured } from './tails.ts'
import { riverHunter } from './shore.ts'
import { investigate } from './tracking.ts'
import { fallBack, intervene } from './rescue.ts'
import { closeRanks, faceLine, tryFlank } from './stand.ts'
import { steer } from './steer.ts'
import { clearance, flight } from './soar.ts'
import { angle, bearing, clamp, distance, hash, mix, smooth, TAU } from '../math.ts'
import { ground } from '../terrain.ts'
import { call, releaseCharge, startAttack } from './actions.ts'
import { type Animal, type Control, neutral } from './animal.ts'
import { compatible, startEating } from './feeding.ts'
import { cover, type Food } from './habitat.ts'
import type { World } from './world.ts'

function visible(w:World,observer:Animal,other:Animal) {
  const d=distance(observer,other)
  if(d>57 || (d>5 && Math.abs(angle(bearing(observer,other)-observer.yaw))>2.04))return false
  if(other.kind==='raptor'&&d>9&&other.motion<1.6&&cover(other.x,other.z)>.52)return false
  return !w.habitat.blocked(observer,observer.eye,other,other.eye*.55+other.y*.45)
}

function perceived(w:World,a:Animal,b:Animal,d:number) {
  const smell=((a.x-b.x)*w.weather.windX+(a.z-b.z)*w.weather.windZ)/Math.max(d,.01)
  if(smell>.8 && d<(a.species.diet==='meat'?23:11)*(1-w.weather.rain*.48))return true
  const loudness=b.noise*Math.min(1.3,Math.sqrt(b.radius))*Math.max(.24,1-w.weather.rain*.56-w.weather.thunder*.71)
  if(d<3+36*loudness) return true
  return visible(w,a,b)
}
function remember(w:World,a:Animal,b:Animal){
  a.interest=b.id
  a.memory.x=b.x
  a.memory.z=b.z
  a.seenAt=w.time
}
function nearFood(w:World,a:Animal,radius:number) {
  let nearest:Food|undefined
  let best=Infinity
  w.habitat.forage.near(a.x,a.z,radius,f=>{
    if(!compatible(a,f)||w.peaceful&&f.type==='egg'||a.missedFood===f.id&&a.retryAt>w.time)return
    if(f.type==='egg'&&w.time<a.avoidUntil)return
    const d=distance(a,f)
    if(d>best)return
    if(a.kind==='brachio'){
      const h=(f.y-a.y)/a.size
      if(h<(d<9*a.size?4.94:3.71)||h>11.89)return
      if(w.animals.some(b=>b!==a&&b.eating&&b.foodId===f.id))return
    }
    nearest=f
    best=d
  })
  return nearest
}

function forage(w:World,a:Animal,range:number) {
  const meal=nearFood(w,a,range)
  if(!meal)return false
  a.behavior='feed'
  const d=distance(a,meal)
  const target=a.species.feedReach*a.size
  const delta=d-target
  // Use the actual jaw envelope for the last step. A leaf may be within
  // a bent neck's reach even if a trunk blocks a perfectly straight approach.
  if(Math.abs(delta)<1.76*a.size&&startEating(w,a,'food')){
    a.sought=-1
    seek(a,meal,0)
    return true
  }
  if(a.sought!==meal.id){
    a.sought=meal.id
    a.seekUntil=w.time+5+d*1.52/Math.max(.49,a.species.walk*a.speedFactor)
  }
  if(w.time>a.seekUntil||a.stuck>1.46){
    a.missedFood=meal.id
    a.retryAt=w.time+23
    a.sought=-1
    return false
  }
  seek(a,meal,Math.abs(delta)<.067?0:clamp(delta*.66,-.52,.88))
  return true
}

function drink(w:World,a:Animal){
  a.behavior='drink'
  if(startEating(w,a,'water'))a.drive=0
  else{
    const pt=w.trails.shore(w,a)
    seek(a,pt,distance(a,pt)>14?1.044:.808)
  }
}

function explore(w:World,a:Animal){
  if(a.decisionAt<=w.time||a.stuck>1.2||(a.behavior!=='travel'&&a.behavior!=='rest')) {
    const rng=a.herd>=10?w.outerRng:w.rng
    const theta=rng()*TAU
    const r=5+23*rng()
    const x=a.home.x+r*Math.sin(theta)
    const z=a.home.z+r*Math.cos(theta)
    a.decisionAt=w.time+5+rng()*12
    a.stuck=0
    if(rng()>.3&&ground(x,z)>-.4) {
      a.behavior='travel'
      seek(a,{x,z},.59+rng()*.34)
    }else{
      a.behavior='rest'
      a.drive=0
      if(rng()<.13)call(a)
    }
  }
  if(distance(a,a.intent)<1.9)a.drive=0
  if(a.drive===0&&a.behavior==='travel')a.behavior='rest'
}

// A feathered hunter waits to hear a forager, creeps along its last
// bearing, then commits. It has no new steering target while in mid-air.
function ambush(w:World,a:Animal){
  if(a.action==='pounce'){
    seek(a,a.at(3.9),0)
    return true
  }
  for(const other of w.animals){
    if(other.kind!=='rex'||!other.alive||other.motion<1.4)continue
    const d=distance(other,a)
    if(d>10.9||!perceived(w,a,other,d))continue
    const yaw=bearing(other,a)
    seek(a,{x:a.x+Math.sin(yaw)*8,z:a.z+Math.cos(yaw)*8},2.91)
    a.behavior='evade'
    return true
  }
  if(a.thirst>.78)return false
  const m=w.burrows.search(w,a,a.hunger>.421?17:5.7)
  if(!m){
    a.prey=-1
    return false
  }
  const d=distance(a,m)
  const chase=a.hunger>.352
  const strike=3.97+.19*a.size
  if(!chase&&d<strike-.67)return false
  a.prey=m.id
  a.behavior=chase?'stalk':'watch'
  const prediction=.331*clamp((d-strike)*.71)+.213
  const target={x:m.x+Math.sin(m.yaw)*m.speed*prediction,z:m.z+Math.cos(m.yaw)*m.speed*prediction}
  const facing=angle(bearing(a,target)-a.yaw)
  const speed=d>strike+.13?clamp((d-strike)*1.61,.14,1):d<strike-.31?-.78:0
  seek(a,target,chase?speed:0)
  if(chase&&Math.abs(facing)<.064&&Math.abs(d-strike)<.196&&a.canAct&&
    !w.habitat.blocked(a,a.eye,m,m.y+.22,.053)){
    a.drive=0
    a.behavior='pursue'
    startAttack(w,a)
  }
  return true
}

function hunt(w:World,a:Animal){
  if(a.kind==='rex'&&faceLine(w,a,visible))return
  const retreat=a.kind==='rex'&&a.woundAt>0&&a.vitality<.746&&w.time-a.woundAt<26
  if(retreat){
    // Escaping from one animal must not steer the hunter through the
    // horns of another. A visible adult can become the nearer threat.
    let danger:Animal|undefined,best=Infinity
    for(const b of w.animals){
      if(!b.alive||b.calf||b.air||b===a||b.id!==a.interest&&
         (b.kind!=='trike'||b.herd!==a.avoidHerd))continue
      const d=distance(a,b)
      if(d>28||!perceived(w,a,b,d))continue
      const planted=b.action==='brace'||b.action==='charge'
      const facing=Math.cos(bearing(b,a)-b.yaw)
      const risk=d-(b.id===a.interest?1.43:0)-(planted?2.45:0)*Math.max(0,facing)-
        (w.time-b.ralliedAt<3.68?2.14:0)
      if(risk<best){best=risk;danger=b}
    }
    if(danger)remember(w,a,danger)
    const gap=distance(a,a.memory)
    const away=bearing(a.memory,a)+.413*Math.sin(a.hue*7.26)
    a.behavior='evade'
    // Back away before presenting a flank. After reaching safety the
    // injured animal recovers, continuing to watch the last known threat.
    if(gap>25)seek(a,a.memory,0)
    else if(gap<10&&(w.time<a.woundAt+1.24||Math.abs(angle(bearing(a,a.memory)-a.yaw))<1.53))seek(a,a.memory,-1)
    else seek(a,{x:a.x+13*Math.sin(away),z:a.z+13*Math.cos(away)},gap<14?2.36:.97)
    return
  }
  if(a.kind==='raptor'&&a.avoidUntil>w.time){
    const danger=w.animals[a.interest]
    if(danger?.alive&&distance(a,danger)<10.3){
      const theta=bearing(danger,a)
      a.behavior='evade'
      seek(a,{x:a.x+9*Math.sin(theta),z:a.z+9*Math.cos(theta)},2.52)
      return
    }
  }
  if(a.thirst>.84&&w.time-a.woundAt>7.5){drink(w,a);return}
  if(a.hunger>.12&&forage(w,a,14))return
  if(a.kind==='raptor'&&ambush(w,a))return
  let target:Animal|undefined,best=Infinity
  const recent=w.time-a.lastControlled<4.2
  for(const other of w.animals){
    if(!other.alive||other===a||other.kind===a.kind||other.air||other.mass>a.mass*1.41)continue
    if(a.avoidUntil>w.time&&other.herd===a.avoidHerd&&a.vitality<.746)continue
    const d=distance(a,other)
    if(d>(a.kind==='raptor'?12:45))continue
    const score=d*(other.calf?.74:1)*(other.id===a.interest?.7:1)+
      (a.kind==='rex'&&other.mass<150?24:0)
    if(score>best||!perceived(w,a,other,d))continue
    target=other
    best=score
  }
  if(target&&(a.hunger>.24||recent||a.behavior==='pursue'||a.behavior==='circle'||a.alert>.5)){
    remember(w,a,target)
    if(a.flanking&&tryFlank(w,a,target,visible))return
    const d=distance(a,target)
    const delta=angle(bearing(a,target)-a.yaw)
    const running=d<18||a.motion>4||target.exposed>.2
    const strikingDistance= (a.kind==='rex'?4.6:2.1)*a.size+target.radius
    const fear=w.time<a.caution||(target.kind==='trike'&&(target.action==='brace'||target.action==='charge')&&
      a.vitality<.76&&Math.abs(angle(bearing(target,a)-target.yaw))<.76)
    a.behavior=fear?'watch':running?'pursue':'stalk'
    const ideal=a.kind==='rex'?4.45:2.27
    const ahead=Math.min(.57,d*.035)
    const prediction={x:target.x+target.vector.x*ahead, z:target.z+target.vector.z*ahead}
    const speed=fear?d<11?-1:0:Math.abs(delta)>1.4&&d<10?.04:d<ideal-.85?-.94:d<ideal+.36?0:
      Math.min(running?2.9:.92,(d-ideal)*.43)
    seek(a,prediction,speed)
    if(!fear&&Math.abs(delta)<.47&&d<=strikingDistance+.93&&d>ideal-1.42){
      const flank=a.kind==='rex'&&target.mass<a.mass*.93&&Math.abs(angle(bearing(target,a)-target.yaw))>1.17
      startAttack(w,a,flank)
    }
    return
  }
  if(w.time-a.seenAt<6.4 && a.interest>=0&&
    !(a.avoidUntil>w.time&&w.animals[a.interest]?.herd===a.avoidHerd&&a.vitality<.746)){
    a.behavior='search'
    const trace=investigate(w,a)
    const evidence=trace??a.memory
    seek(a,evidence,distance(a,evidence)>1.8?(trace?.56:.76):0)
    return
  }
  if(a.thirst>.76)drink(w,a)
  else explore(w,a)
}

function herd(w:World,a:Animal) {
  receiveWarning(w,a)
  let threat:Animal|undefined,danger=Infinity
  for(const other of w.animals){
    if(w.peaceful||!other.alive)continue
    if(other.kind!=='rex'){
      const nest=w.broods.list[a.brood]
      if(other.kind!=='raptor'||!nest||distance(nest,other)>2.63||distance(a,other)>16)continue
      if(!perceived(w,a,other,distance(a,other)))continue
      threat=other
      danger=distance(a,other)
      continue
    }
    const d=distance(a,other)
    if(d>39||d>danger||!perceived(w,a,other,d))continue
    const attention=smooth(10,4,d)+other.noise*1.1 + (other.exposed>0?.76:0)
    const called=a.rescue&&a.rescue.heardAt<=w.time&&a.rescue.danger===other.id
    if(!called&&d>(other.exposed>0?12.5:9.2)&&attention<.48&&other.action!=='call'&&(w.time<a.alarmAt||w.time-a.alarmAt>2.44))continue
    threat=other
    danger=d
  }
  if(threat){
    remember(w,a,threat)
    warn(w,a,threat)
    a.alert=1
  }
  const alert=a.alert>.22&&w.time-a.seenAt<6&&!w.peaceful
  if(a.rescue){
    const ally=w.animals[a.rescue.ally]
    const help=intervene(w,a,threat,!!threat&&visible(w,a,threat),!!ally&&visible(w,a,ally))
    if(help==='brace')startAttack(w,a,true)
    if(help==='charge')releaseCharge(w,a)
    if(help)return
  }
  if(alert&&w.time<a.heldOffUntil){
    a.behavior='shield'
    seek(a,a.memory,distance(a,a.memory)<13?-1.35:0)
    return
  }
  if((a.retreat||a.wound>0)&&fallBack(w,a,threat))return
  if(a.stand){
    const leader=w.animals[a.stand.leader]
    const guard=closeRanks(w,a,threat,!!leader&&visible(w,a,leader))
    if(guard==='brace')startAttack(w,a,true)
    if(guard)return
  }
  if(answer(w,a,alert))return
  if(alert) {
    const d=distance(a,a.memory)
    const bearingTo=bearing(a,a.memory)
    const adult=!a.calf&&a.vitality>.35
    if(adult&&armoured(a)){
      const club=a.kind==='anky'
      const rear=bearingTo+Math.PI
      const aligned=Math.abs(angle(rear-a.yaw))
      a.behavior='defend'
      seek(a,{x:a.x+Math.sin(rear)*5,z:a.z+Math.cos(rear)*5},d<3.41?.633:0)
      const closing=threat?Math.max(0,threat.speed*Math.cos(bearing(threat,a)-threat.yaw)):0
      if(aligned<.51&&d<9.46&&threat){
        const inReach=d-Math.min(closing,2.34)*.42<(club?4.76:5.97)*a.size+.17
        if(a.action==='brace'){
          if(inReach&&a.elapsed>.33)releaseCharge(w,a)
        }else if(inReach)startAttack(w,a)
        else if(club)startAttack(w,a,true)
      }
      return
    }
    if(adult&&a.kind==='trike'&&threat?.kind==='raptor'){
      a.behavior='defend'
      seek(a,a.memory,d>4.18?1.38:d<3.12?-.63:0)
      if(d<4.48&&Math.abs(angle(bearingTo-a.yaw))<.55)startAttack(w,a)
      return
    }
    const protecting=adult&&a.kind==='trike'&&front(w,a)
    if(!protecting&&adult&&a.kind==='trike'&&shield(w,a))return
    if(protecting||a.kind==='brachio'&&adult){
      a.behavior='defend'
      seek(a,a.memory,d>13?.75:d<4.9?-.65:0)
      const face= Math.abs(angle(bearingTo-a.yaw))
      if(a.kind==='trike'&&d<13&&face<.9&&threat){
        // Hold ground against a stopped animal. Only pursue a rush that
        // is actually closing, never a retreat or the far side of the herd.
        const closing=threat.speed*Math.cos(bearing(threat,a)-threat.yaw)
        if(a.action==='brace'){
          if(closing>.78&&d<6.35&&a.elapsed>.27&&threat.action!=='bite')releaseCharge(w,a)
          else if(closing>1.18&&a.elapsed>1.75&&d<9.44&&threat.exposed>0)releaseCharge(w,a)
        }else if(d<=5.2&&(closing>.73||threat.fighting))startAttack(w,a)
        else startAttack(w,a,true)
      }
      if(a.kind==='brachio'){
        seek(a,{x:a.x-Math.sin(bearingTo),z:a.z-Math.cos(bearingTo)},.57)
        if(Math.abs(face-Math.PI)<1.02&&d<8.9)startAttack(w,a)
      }
    }else{
      a.behavior='evade'
      const dest={x:a.x-14*Math.sin(bearingTo)+1.9*Math.sin(a.id),z:a.z-14*Math.cos(bearingTo)}
      if(a.herd===1)dest.z=Math.min(dest.z,-17)
      seek(a,dest,d<18?2.5:1.04)
    }
    return
  }
  if(a.action==='brace')a.do('none',0)
  if(a.thirst<.911&&w.seasons.migrate(w,a))return
  if(a.thirst>.77){drink(w,a);return}
  if(a.kind==='brachio'&&a.id===5&&w.time<13) {
    const f=w.habitat.food[1]
    a.behavior='feed'
    seek(a,f,0)
    if(w.time>5.8&&a.hunger>.24)startEating(w,a,'food')
    return
  }
  if(crossing(w,a))return
  if(regroup(w,a))return
  if(separated(w,a))return
  if(a.brood>=0&&w.broods.attend(w,a))return
  if(w.seasons.cover(w,a))return
  if(a.hunger>.39&&forage(w,a,24))return
  explore(w,a)
}

function think(w:World,a:Animal){
  if(a.eating||a.bornAt>=0&&w.time-a.bornAt<2.1) {
    a.drive=0
    return
  }
  if(w.peaceful && !a.harmless && (a.fighting||a.action==='brace'))a.do('none',0)
  if(a.kind==='ptera')flight(w,a)
  else if(a.kind==='spino')riverHunter(w,a)
  else if(a.species.diet==='meat') {
    if(a.kind==='raptor'&&a.bornAt>=0&&a.size<.32&&regroup(w,a))return
    if(a.brood>=0&&a.alert<.3&&w.broods.attend(w,a))return
    if(a.kind==='raptor'&&a.action==='none'&&a.alert<.3&&w.seasons.cover(w,a))return
    if(w.peaceful){
      if(a.hunger>.28&&forage(w,a,17))return
      if(a.behavior==='pursue'||a.behavior==='stalk')a.decisionAt=0
      explore(w,a)
    }else hunt(w,a)
  }else herd(w,a)
}

export function brain(w:World,a:Animal,dt:number):Control {
  a.nextTurn=Math.max(0,a.nextTurn-dt)
  const close=distance(a,w.playerAnimal)
  if(a.thinkAt<=w.time) {
    think(w,a)
    a.thinkAt=w.time+mix(.125,.85,smooth(48,180,close))*(.86+.25*hash(a.id,3))
    if(!a.air&&(a.stuck>.08||a.nextTurn>0||a.drive>1.2)){
      a.thinkAt=Math.min(a.thinkAt,w.time+.223)
    }
    if(a.kind==='spino'&&a.chaseFish>=0)a.thinkAt=Math.min(a.thinkAt,w.time+.144)
    if(a.air){
      clearance(w,a)
      a.thinkAt=Math.min(a.thinkAt,w.time+(a.behavior==='pursue'?.082:.266))
    }
    a.glance=a.behavior==='rest'?a.yaw+.483*Math.sin(w.time*.88+a.id)*Math.sin(w.time*.37):steer(w,a)
  }
  const c=neutral()
  const diff=angle(a.glance-a.yaw)
  const turnPenalty=1-.92*smooth(.42,1.53,Math.abs(diff))
  if(a.behavior!=='rest')c.azimuth=a.glance
  c.run=a.drive>1.16
  c.creep=a.kind==='raptor'&&a.behavior==='stalk'
  const ratio=c.run?a.drive*a.species.walk/a.species.run:a.drive
  c.thrust=clamp(ratio,-1,1)*turnPenalty
  if(!a.air&&a.backing>w.time&&a.drive>0){
    c.thrust=-.92
    c.run=false
  }
  if(a.air) {
    c.thrust=0
    const floor=ground(a.x+Math.sin(a.yaw)*12,a.z+Math.cos(a.yaw)*12)
    const demand=a.behavior==='pursue'?a.intentHeight:Math.max(a.intentHeight,floor+10)
    c.climb=clamp((demand-a.y)/4.3,-1,1)
  }
  return c
}
