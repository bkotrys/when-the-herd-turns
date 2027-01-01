import type { World } from './world.ts'
import { rally, trumpet } from './family.ts'
import { gatherPack, scatterPack } from './pack.ts'
import { soundGuard } from './stand.ts'
import { answerRoar, canWarnOff, challenger, distress } from './rescue.ts'
import { diveDuration, fish, swallow } from './fishing.ts'
import { Animal, type Aim, type Control, type Injury } from './animal.ts'
import { angle, approach, bearing, clamp, distance, mix, smooth } from '../math.ts'
import { body, strikePoint, tailPoint, type Volume } from './anatomy.ts'
import { counterReady, liftSnout, plunge, riverDanger, slash, snap } from './shore.ts'
import { armoured, tips } from './tails.ts'
import { biteEntry, catchHide, releaseBite } from './bite.ts'
import { feed, startEating } from './feeding.ts'

const dist3=(a:Aim,b:Aim)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)

function shoulderBite(w:World,a:Animal,b:Animal){
  if(armoured(b)||b.mass<=a.mass*.27)return false
  const facing=angle(bearing(b,a)-b.yaw)
  // Follow the exposed shoulder through its turn while the legs catch
  // up. Switching to a low frontal snap midway would close in empty air.
  return Math.abs(facing)>1.04||b.stumbleAt===a.twistedAt&&w.time-b.stumbleAt<2.11&&
    b.action!=='brace'&&b.action!=='charge'&&Math.sin(facing)*b.stumbleSide>.23
}

export function startAttack(w:World,a:Animal,hold=false){
  if(!a.canAct||a.stamina<.045)return
  if(a.kind==='para'){
    trumpet(a)
    return
  }
  if(w.peaceful)return
  switch(a.kind) {
    case 'rex':{
      a.do('bite',1.22)
      a.heldBite=hold
      // Commit to a low bite before the windup if there is smaller prey in
      // front. No mid-strike homing. A target that sidesteps can escape.
      let near=8.9*a.size
      for(const b of w.animals){
        const d=distance(a,b)
        if(b===a||!b.alive||b.air||d>near||Math.abs(angle(bearing(a,b)-a.yaw))>.49)continue
        if(w.habitat.blocked(a,a.eye,b,b.eye))continue
        near=d
        // A low shoulder fits between the open jaws. A deep chest can
        // meet the bridge of the upper snout first, checking the lunge.
        a.biteHigh=smooth(2.25,3.12,b.species.chest*b.size/a.size)
        const height=b.y+b.species.chest*b.size-a.y
        a.dip=clamp(2.42-height/a.size+Math.sin(a.pitch)*4.8-.876*a.biteHigh,-.876*a.biteHigh,1.59)
        const sine=Math.sin(bearing(a,b)-a.yaw)
        const side=sine*d/a.size
        a.biteSide=clamp(side*.84,-.63,.63)*(1-smooth(.18,.455,Math.abs(sine)))
        a.biteTarget=shoulderBite(w,a,b)?b.id:-1
        // A planted bite can flex around the near side of a shoulder.
        // A running strike still needs the outstretched snout to check
        // the animal's momentum before the teeth pass through the prey.
        a.bitePlant=a.biteTarget<0?0:1-smooth(.87,3.76,Math.abs(a.speed))
      }
      break
    }
    case 'trike': a.do(hold?'brace':'toss',hold?5:1.21);break
    case 'raptor':
      if(a.swim>.51)return
      a.do('pounce',1.136)
      break
    case 'brachio': a.do('sweep',2.4);break
    case 'anky': a.do(hold?'brace':'sweep',hold?5:1.89);break
    case 'stego': a.do('sweep',1.635);break
    case 'spino':
      if(riverDanger(w,a)){
        if(!counterReady(w,a)){
          a.counter=hold
          return
        }
      }else if(a.catchId>=0||plunge(w,a))return
      return slash(w,a)
    case 'ptera':
      if(a.catchId>=0)return
      if(!a.air){startEating(w,a,'food');return}
      a.do('fish',diveDuration)
      break
  }
  if(a.action!=='brace'){
    a.stamina=clamp(a.stamina-(a.air?.035:.09))
    w.emit(a,'lunge',.54)
  }
}

/** Strength that would actually be applied if the guard was released now. */
export function guardPower(a:Animal){
  if(a.action!=='brace')return 0
  if(a.kind==='anky')return smooth(.04,1.08,a.elapsed)
  return a.elapsed<.19?0:clamp(.24+a.elapsed*.73,.35,1)
}

export function releaseCharge(w:World,a:Animal) {
  if(a.action!=='brace'||w.peaceful||a.hit)return
  const power=guardPower(a)
  if(a.kind==='anky'){
    a.do('sweep',1.89)
    a.strength=power
    a.stamina=clamp(a.stamina-.08-.052*power)
  }else if(!power) a.do('toss',1.24)
  else {
    a.do('charge',.76+power*1.21)
    a.strength=power
    a.stamina=clamp(a.stamina-.12*power)
  }
  w.emit(a,'lunge',.9)
}

export function call(a:Animal) {
  if(!a.canAct||a.called>0)return
  a.do('call',a.kind==='raptor'?1.24:2.67)
  a.called=a.duration+2.6
  a.noise=1
  a.exposed=3
}

export function canQueue(a:Animal){
  return a.action==='none'&&a.cooldown>0&&a.cooldown<=.213&&a.recovery>0&&!a.falling
}

export function controls(w:World,a:Animal,c:Control,dt=1/60){
  // Taking over an animal preserves its pose. The first deliberate step
  // can leave an inherited stance without waiting out an AI action timer.
  const step=!!(c.thrust||c.steer)
  const rival=riverDanger(w,a)
  if(a.kind==='spino'&&(c.thrust<-.25||step&&c.run||rival&&(c.pressed||step)))liftSnout(w,a)
  if(a.counter){
    if(!rival||!c.primary||c.use||c.call||c.thrust<-.25||c.run&&step)a.counter=false
    else if(counterReady(w,a))slash(w,a)
  }
  // A backward step cancels the planted stance even if the player
  // releases the attack on the same tick. The second press is deliberate.
  const back=a.heldGuard&&c.thrust<-.25
  const unguard=a.action==='brace'&&!a.hit&&(back||!c.primary&&!c.release&&(step||c.call||c.use))
  const interrupt=a.eating&&(c.pressed||step&&!c.use)||a.action==='call'&&c.pressed
  if(unguard||interrupt){
    a.unplantAt=w.time
    a.do('none',0)
  }
  // Accept one tap near the end of recovery. Holding a button through
  // a complete action never triggers an unrequested follow-up attack.
  if(c.call||c.use||a.falling||w.peaceful)a.queued=false
  if(c.pressed&&canQueue(a)&&!w.peaceful&&!c.call&&!c.use){
    a.queued=true
  }else if(c.pressed||a.queued&&a.canAct){
    const guard=(a.kind==='trike'||a.kind==='anky')&&(c.pressed||c.primary)
    a.queued=false
    startAttack(w,a,guard||(a.kind==='rex'||a.kind==='spino')&&c.primary)
  }
  if(a.action==='bite'){
    if(!c.primary)releaseBite(a)
    if(a.grip)a.grip.pull=approach(a.grip.pull,c.thrust<-.1?1:0,dt*4.85)
  }
  a.heldGuard=c.primary&&a.action==='brace'
  if(c.release&&a.action==='brace')releaseCharge(w,a)
  if(c.use&&!w.broods.tend(w,a))startEating(w,a)
  if(c.call){
    const guard=challenger(w,a)
    if(guard&&canWarnOff(w,a,guard)){
      a.unplantAt=w.time
      a.do('call',2.46)
      a.challenge=angle(bearing(a,guard)-a.yaw)
      a.called=a.duration+3.16
      a.stamina=clamp(a.stamina-.139)
      a.noise=1
      a.exposed=3.68
    }else if(a.action==='brace'&&a.heldGuard)soundGuard(w,a)
    else call(a)
  }
  if(c.climb>.15&&a.kind==='ptera'&&!a.air&&a.canAct){
    a.do('takeoff',1.3)
    a.stamina=clamp(a.stamina-.05)
  }
}

export function fatal(w:World,a:Animal){
  if(!a.alive||w.peaceful)return
  a.vitality=0
  a.deadSince=w.time
  a.behavior='dead'
  a.catchId=-1
  a.chaseFish=-1
  a.do('die',2.72*clamp((a.mass/5500)**.104,.623,1.202))
  a.air=false
  a.speed=0
  a.vector.x=a.vector.z=0
  a.yawRate=0
  a.vertical=Math.min(0,a.vertical)
  a.strainX=a.strainZ=0
  a.rescue=null
  a.stand=undefined
  a.repelled=undefined
  a.flanking=undefined
  a.retreat=undefined
  a.stopTracking()
  a.drive=0
  const amount=clamp(Math.round(a.mass/475),1,24)
  const meat=w.habitat.place('carrion',a.x,a.z,a.y+a.radius*.89,amount)
  a.carcass=meat.id
  meat.source=a.id
  w.emit(a,'death',1)
}

interface Contact { other:Animal; point:Aim; score:number; clean:number }

const attackSurface:Volume[]=[]
function findContact(w:World,a:Animal,p:Aim,pointRadius:number,ignoreSpecies=false,preview=false) {
  let best:Contact|undefined
  for(const other of w.animals) {
    if(other===a||!other.alive||other.air||distance(other,p)>9)continue
    if(a.kind===other.kind&&(a.id!==w.player||ignoreSpecies))continue
    if(a.kind==='raptor'&&other.mass>a.mass*6)continue
    // At shoulder height the teeth meet the animal as the mouth closes.
    // The lower jaw can catch small prey and the rim of a lowered frill
    // earlier in the stroke. Don't let a wide-open mouth wound a flank.
    const broad=a.action==='bite'&&shoulderBite(w,a,other)
    if(preview&&!broad&&a.biteHigh===0||!preview&&broad&&a.progress<.472)continue
    for(const center of body(other,attackSurface)){
      const radius=center.r
      const d=dist3(p,center)
      // The tooth rows straddle the centreline. A side graze can catch
      // the outer row without extending the muzzle's forward reach.
      const sideways=broad&&!preview?
        Math.abs((p.x-center.x)*Math.cos(a.yaw)-(p.z-center.z)*Math.sin(a.yaw))/Math.max(.001,d):0
      const span=radius+(broad&&!preview?.154+.15*sideways:pointRadius)*a.size
      if(d>span)continue
      const score=d/span
      if(best&&score>=best.score)continue
      if(w.habitat.blocked(a,a.eye,center,center.y,.09))continue
      const t=clamp(1-radius/Math.max(.01,d))
      const point={x:mix(p.x,center.x,t),y:mix(p.y,center.y,t),z:mix(p.z,center.z,t)}
      if(a.action==='bite'&&!biteEntry(a,p,center,d,point))continue
      if(broad&&!preview){
        // The socket is at the tip of the muzzle. The first pair of
        // maxillary teeth sit behind it. Wait until they reach the flank.
        const depth=(point.x-a.x)*Math.sin(a.yaw)+(point.z-a.z)*Math.cos(a.yaw)
        if(depth>(4.945+.039*sideways)*a.size)continue
      }
      best={other,score,point,clean:1-smooth(.62,1.01,score)}
    }
  }
  return best
}

function closest(list:(Contact|undefined)[]) {
  let best:Contact|undefined
  for(const c of list)if(c&&(!best||c.score<best.score))best=c
  return best
}

function contactFor(w:World,a:Animal){
  if(a.action==='sweep'){
    if(armoured(a)){
      const radius=a.kind==='anky'?.281:.107
      // The spike tips can travel over half a metre in a single tick.
      // Test subdivisions in time, not an inflated disc behind the animal.
      for(const dt of [2/180,1/180,0]){
        const points=tips(a,a.progress-dt/a.duration)
        const hit=closest(points.map(p=>findContact(w,a,p,radius)))
        if(hit)return hit
      }
      return
    }
    const points=[0,1,2].map(i=>tailPoint(a,i))
    const hits=points.map((p,i)=>findContact(w,a,p,.49-i*.13))
    // A hit on the middle of a tail segment counts as well as a joint.
    for(let i=0;i<2;i++){
      const p=points[i],q=points[i+1]
      for(const f of [.33,.67])hits.push(findContact(w,a,{
        x:mix(p.x,q.x,f),y:mix(p.y,q.y,f),z:mix(p.z,q.z,f)
      },.45-i*.14))
    }
    return closest(hits)
  }
  if(a.kind==='trike')return closest([-1,1].map(s=>findContact(w,a,strikePoint(a,s),a.action==='toss'?.24:.091,a.action==='brace')))
  if(a.kind==='raptor'){
    const talons=[-1,1].map(s=>findContact(w,a,strikePoint(a,s),.12))
    const bite=a.progress>.67?findContact(w,a,a.at(.846,.87-.19*smooth(.68,.77,a.progress)),.145):undefined
    return closest([...talons,bite])
  }
  return findContact(w,a,strikePoint(a),a.kind==='rex'?.48:.22)
}

function knock(a:Animal,from:Aim,amount:number){
  const yaw=bearing(from,a)
  a.knockX+=Math.sin(yaw)*amount
  a.knockZ+=Math.cos(yaw)*amount
  // Carry away the sternum, then let the feet find support before
  // accelerating into the same horns again. Backing out is always possible.
  const load=smooth(.6,4.6,amount)
  a.speed*=1-.91*load
  a.stagger=Math.max(a.stagger,.38*load)
}

function wound(w:World,victim:Animal,attacker:Animal,damage:number,contact:Aim) {
  if(w.peaceful||!victim.alive)return
  victim.queued=false
  if(victim.kind==='spino'&&victim.action==='fish')liftSnout(w,victim)
  if(victim.action==='bite')releaseBite(victim)
  victim.vitality=clamp(victim.vitality-damage/(victim.species.health*victim.size**1.85))
  victim.wound=clamp(victim.wound+damage/victim.species.health)
  victim.pain=1
  victim.interest=attacker.id
  victim.seenAt=w.time
  victim.memory.x=attacker.x
  victim.memory.z=attacker.z
  victim.woundAt=w.time
  const dx=contact.x-victim.x,dz=contact.z-victim.z
  const localX=(dx*Math.cos(victim.yaw)-dz*Math.sin(victim.yaw))/victim.size
  victim.woundSide=localX>0?1:-1
  const type:Injury=attacker.action==='bite'?'bite':attacker.kind==='trike'||attacker.kind==='stego'?'horn':
    attacker.kind==='raptor'||attacker.action==='slash'?'rake':'bruise'
  const severity=clamp(1.84*damage/(victim.species.health*victim.size**1.85),.18,1)
  if(type==='bite'||attacker.kind==='trike'){
    const side=(contact.x-attacker.x)*Math.cos(attacker.yaw)-(contact.z-attacker.z)*Math.sin(attacker.yaw)
    attacker.residueSide=clamp(side/(.26*attacker.size),-1,1)
    attacker.residue=clamp(.24*attacker.residue+1.62*severity)
  }
  const span=type==='bite'?.843:type==='horn'?.713:type==='rake'?1.03:.904
  const radius=Math.min(.91*victim.species.radius,span*attacker.radius*(.65+.35*severity)/victim.size)
  victim.wounds.push({
    x:localX,y:(contact.y-victim.y)/victim.size,z:(dz*Math.cos(victim.yaw)+dx*Math.sin(victim.yaw))/victim.size,
    type,time:w.time,radius,angle:bearing(victim,attacker)-victim.yaw,severity,point:{...contact}
  })
  if(victim.wounds.length>3)victim.wounds.shift()
  victim.alert=1
  if(victim.kind==='rex'&&(attacker.kind==='trike'||armoured(attacker)||attacker.action==='slash')){
    victim.caution=w.time+(attacker.action==='charge'?5.8:3.26)
    victim.exposed=0
    victim.avoidHerd=attacker.herd
    victim.avoidUntil=w.time+(victim.vitality<.746?67:6.72)
    if(attacker.action==='charge'||attacker.action==='brace'||attacker.action==='sweep'||attacker.action==='slash'){
      // A timely defensive hit interrupts an uncompleted bite. Keep the
      // retreating animation instead of cutting straight to idle.
      if(victim.action==='bite')victim.hit=true
      victim.cooldown=Math.max(victim.cooldown,1.4)
    }
  }
  victim.thinkAt=w.time
  if(victim.eating)victim.do('none',0)
  const impact=w.emit(victim,'hit',.38+clamp(damage/66),contact)
  impact.injury=type
  impact.attacker=attacker.id
  impact.yaw=bearing(victim,attacker)
  if(victim.vitality<=0)fatal(w,victim)
  else if(type==='bite'&&severity>.347)distress(w,victim,attacker)
}

function strike(w:World,a:Animal,dt:number){
  if(w.peaceful||a.hit||a.harmless)return
  const t=a.progress
  if(a.action==='bite'&&t>=.347&&t<=.653){
    // Take up the slack in the neck before the teeth close against a
    // broad flank. This pose preview cannot score damage or turn the bite.
    const near=t<=.521?findContact(w,a,strikePoint(a,0,.48),.74,false,true):null
    if(near){
      const p=near.point
      const aim=a.biteNear??={...p,blend:0}
      const fade=Math.min(1,dt*9.54*a.size/Math.max(.001,dist3(aim,p)))
      aim.x=mix(aim.x,p.x,fade)
      aim.y=mix(aim.y,p.y,fade)
      aim.z=mix(aim.z,p.z,fade)
      aim.blend=Math.min(1,aim.blend+dt*9.8)
    }else if(a.biteNear){
      a.biteNear.blend=Math.max(0,a.biteNear.blend-dt*9.8)
    }
  }
  const brace=a.action==='brace'
  if(brace&&a.kind==='anky')return
  const active=a.action==='charge'?Math.abs(a.speed)>1.65||a.hornRise>.64&&a.elapsed>.17:brace?a.elapsed>.28:
    a.action==='bite'?t>=.426&&t<=.521:
    a.action==='slash'?(t>=.262&&t<.354||t>=.496&&t<.591):
    a.action==='toss'?t>.268&&t<.47:
    a.action==='sweep'?(armoured(a)?t>=.3&&t<.72:t>.302&&t<.52):
    a.action==='pounce'?t>.45&&t<.84:false
  if(!active||a.kind==='trike'&&w.time-a.displayAt<.813)return
  if(a.action==='pounce')w.burrows.pin(w,a)
  if(a.hit)return
  const contact=contactFor(w,a)
  if(!contact)return
  const {other,point,clean}=contact
  if(brace&&(other.kind!=='rex'||other.speed<2.8||Math.abs(angle(bearing(other,a)-other.yaw))>.67))return
  a.hit=true
  a.goal=point
  a.struckAt=w.time
  const facing= Math.abs(angle(bearing(other,a)-other.yaw))<.85
  const guard=other.kind==='trike'&&facing&&w.time-other.displayAt>=.813&&
    (other.action==='brace'||other.action==='charge')
  const hunkered=other.kind==='anky'&&other.action==='brace'?smooth(.06,.68,other.elapsed):0
  const damage=a.kind==='spino'?44:a.kind==='anky'?53+34*a.strength:a.kind==='stego'?82:a.kind==='rex'?57:a.kind==='raptor'?31:a.kind==='brachio'?63:
    a.action==='charge'?31+Math.min(1,Math.abs(a.speed)/6)*39:brace?22:39
  let force=clamp(Math.sqrt(a.mass/other.mass),.25,3)*mix(2.4,5.3,clean)
  if(a.action==='charge')force*=1.32+.54*a.strength
  if(brace){
    other.cooldown=1.38
    // Holding and releasing one brace is a single defensive action.
    // Keep the planted pose through contact before allowing a new charge.
    a.duration=a.elapsed+.31
    a.cooldown=1.18
    force*=1.53
  }
  if(guard){
    force*=.11
    knock(a,other,3.1)
    a.cooldown=1.6
    // Closing on a raised frill checks the head. Only a separate contact
    // between a horn tip and this animal can actually pierce it.
    a.caution=w.time+2.3
    if(a.kind==='rex'&&a.action==='bite'){
      const offset=angle(bearing(other,a)-other.yaw)
      a.flanking={id:other.id,at:w.time,side:Math.abs(offset)>.08?Math.sign(offset):a.hue>.5?1:-1}
    }
  }
  const shield=other.kind==='anky'?mix(.712,.089,hunkered):guard?.14:1
  // A second clean bite across a still exposed shoulder has more
  // purchase. A retreat, a late snap at the tail or a braced head is safe
  // from that advantage. The original wound cannot tick for more damage.
  let purchase=1
  const age=w.time-other.stumbleAt
  if(a.action==='bite'&&!guard&&age<2.11&&other.stumbleAt===a.twistedAt){
    const side=Math.sin(bearing(other,a)-other.yaw)*other.stumbleSide
    const along=((point.x-other.x)*Math.sin(other.yaw)+(point.z-other.z)*Math.cos(other.yaw))/other.size
    const shoulder=smooth(-.32,.36,along)*(1-smooth(1.46,2.38,along))
    purchase+=.286*shoulder*smooth(.37,.79,side)*(1-smooth(1.66,2.11,age))
  }
  wound(w,other,a,damage*shield*purchase*mix(.47,1,clean)*a.size,point)
  if(a.action==='bite'&&!guard){
    catchHide(w,a,other,clean,point)
    force*=a.grip?.093:.58
  }
  knock(other,a,force*(1-.96*hunkered)*(a.kind==='anky'?1.72:1))
  if(a.action==='charge'){
    a.speed*=.29
    a.elapsed=a.duration-.21
  }
}

function meetRush(w:World,a:Animal,dt:number){
  let rise=0
  if(a.action==='charge'||a.action==='brace'){
    const s=Math.sin(a.yaw),c=Math.cos(a.yaw)
    for(const b of w.animals){
      if(b===a||!b.alive||b.air||b.kind==='trike')continue
      const dz=b.z-a.z,dx=b.x-a.x
      const ahead=(dx*s+dz*c)/a.size
      const lane=Math.abs(dx*c-dz*s)
      const span=b.radius*1.41+.36*a.size
      if(ahead<2.1||ahead>6.36+1.9*b.radius/a.size||lane>span)continue
      const closing=a.speed-b.speed*Math.cos(a.yaw-b.yaw)
      if(a.action==='brace'&&closing<.92)continue
      const height=(b.y+b.species.chest*b.size*.736-a.y)/a.size-4*Math.sin(a.pitch)
      // When the frill is already pressed into the attacker's breast,
      // meet the load with an upward thrust even if the feet cannot advance.
      const planted=a.action==='charge'&&a.blockedBy===b.id?smooth(.012,.139,a.pressure):0
      const remaining=ahead-(.18*clamp(closing,0,9)+.84*planted)/a.size
      const thrust=1-smooth(5.05,6.51,remaining)
      rise=Math.max(rise,thrust*clamp(height-1.99,0,.853))
    }
    if(a.hit)rise=Math.max(rise,a.hornRise)
  }
  a.hornRise=approach(a.hornRise,rise,dt*(rise>a.hornRise?5.8:3.47))
}

export function advanceAction(w:World,a:Animal,dt:number) {
  if(a.catchId>=0)swallow(w,a,dt)
  if(a.kind==='trike')meetRush(w,a,dt)
  if(a.action==='none')return
  a.elapsed+=dt
  if(a.grip)a.elapsed=Math.min(a.duration*.5,a.elapsed)
  const t=a.progress
  if(a.fighting||a.action==='brace')strike(w,a,dt)
  if(a.action==='fish'){
    if(a.kind==='spino')snap(w,a,dt)
    else fish(w,a,dt)
  }
  if(a.action==='die')return
  if(a.action==='takeoff'&&!a.air&&t>.37){
    a.air=true
    a.clearance=0
    a.flap=.31
    a.vertical=3.15
    a.speed=Math.max(a.speed,3.95)
    w.emit(a,'wing',1)
  }
  if(a.action==='land'&&t>.71)a.air=false
  if(a.action==='call'&&!a.hit&&t>(a.kind==='para'?.241:a.challenge!==null?.116:.16)){
    a.hit=true
    const voice=w.emit(a,'call',a.strength===1?1.38:a.strength<0?.65:1)
    if(a.pack&&a.strength<0)voice.replyTo=a.pack.caller
    if(a.id===w.player&&!w.observer&&a.strength>=0){
      if(a.kind==='raptor')gatherPack(w,a)
      if(a.kind==='rex'&&a.challenge===null)scatterPack(w,a)
      if(a.kind==='spino')w.shoals.flush(w,a)
    }
    if(a.challenge!==null)answerRoar(w,a)
    if(a.strength>=0)rally(w,a)
  }
  if(a.eating)feed(w,a)
  // An inherited pose may have only a fraction of a second left. A
  // player holding guard chooses when to strike, even at the end of the
  // AI animation. An exhausted animal can only lower its guard.
  if(a.action==='brace'&&a.heldGuard&&!a.hit&&a.id===w.player&&!w.observer){
    if(a.elapsed>1.14)a.stamina=clamp(a.stamina-dt*.077)
    if(a.stamina<.041||a.exhausted){
      a.unplantAt=w.time
      a.heldGuard=false
      a.cooldown=.82
      a.do('none',0)
    }
    return
  }
  if(a.action==='brace'&&t===1){
    a.do('none',0)
    return
  }
  if(t===1){
    // Letting go as the shoulder rolls away leaves the head over the
    // target. The short recovery still requires another deliberate bite.
    const ready=a.action==='bite'&&w.time-a.twistedAt<.693
    a.cooldown=Math.max(a.cooldown,ready?.21:a.fighting?.56:.13)
    a.do('none',0)
  }
}
