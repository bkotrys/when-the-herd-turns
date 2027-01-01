import { angle, approach, bearing, clamp, damp, mix, smooth } from '../math.ts'
import type { Aim, Animal, Grip } from './animal.ts'
import type { Volume } from './anatomy.ts'
import type { World } from './world.ts'

export type BiteCue='horns'|'grip'|'bite'|'again'|'approach'

// Read the visible line of the hunt. This predicts a window for the
// hunter's pose and key hint, without moving the animal or scoring a hit.
// The swing still commits to its own bearing when the button is pressed.
export function readStrike(w:World,a:Animal){
  if(a.kind!=='rex'||!a.alive||w.peaceful||a.grip||a.eating)return
  const s=Math.sin(a.yaw),c=Math.cos(a.yaw)
  const size=a.size
  let best=16*size
  let result:{cue:BiteCue,look:number,lower:number,weight:number,until:number}|undefined
  for(const b of w.animals){
    if(b===a||!b.alive||b.air)continue
    const x=b.x-a.x,z=b.z-a.z
    const ahead=s*x+c*z,side=c*x-s*z
    if(ahead<size||ahead>best||Math.abs(side)>b.radius+1.23*size)continue
    const d=Math.hypot(x,z)
    if(d>best||w.habitat.blocked(a,a.eye,b,b.eye))continue
    const facing=Math.abs(angle(bearing(b,a)-b.yaw))
    const braced=b.action==='brace'||b.action==='charge'
    const crossing=b.vector.x*c-b.vector.z*s
    const closing=a.speed-b.vector.x*s-b.vector.z*c
    const flank=b.kind!=='anky'&&b.kind!=='stego'&&b.mass>a.mass*.27&&facing>1.04
    const exposed=b.stumbleAt===a.twistedAt&&w.time-a.twistedAt<1.57
    let cue:BiteCue
    let until=0
    if(b.kind==='trike'&&braced&&facing<.97&&d<13*size){
      cue='horns'
    }else if(exposed&&ahead<5.16*size+b.radius){
      cue='again'
    }else{
      // The teeth start closing about half a second into the lunge.
      // Broad shoulders check the stride. A low crossing does not.
      const near=3.66*size-b.radius+(flank?0:.365*Math.max(0,closing))
      const far=4.94*size+.94*b.radius+.474*closing
      const lead=side+.312*crossing
      if(ahead<near||Math.abs(lead)>b.radius+1.08*size)continue
      const remaining=Math.max(ahead-far,flank?0:d-8.9*size)
      if(remaining>0){
        if(closing<.25||remaining>.79*closing)continue
        until=remaining/closing
        cue='approach'
      }else cue=flank&&b.mass<=1.52*a.mass&&a.stamina>=.205?'grip':'bite'
    }
    const weight=cue==='horns'?0:1-smooth(8.7,15.4,d/size)
    const rise=a.eye-(b.y+b.species.chest*b.size)
    result={cue,weight,until,look:clamp(Math.atan2(side+crossing*.174,ahead),-.27,.27),
      lower:clamp(Math.atan2(rise,Math.max(3*size,ahead-1.6*size)),0,.58)}
    best=d
  }
  return result
}

// Brake for a broad flank in the last stride. Never steer toward a target
// after the wind-up. If it sidesteps, the committed bite can still miss.
export function stopShort(a:Animal,b:Animal,speed:number,dt:number){
  if(speed<=0||!b.alive||a.progress>.73)return speed
  const s=Math.sin(a.yaw),c=Math.cos(a.yaw),dx=b.x-a.x,dz=b.z-a.z
  const ahead=dx*s+dz*c,side=Math.abs(dx*c-dz*s)
  if(ahead<2.1*a.size||side>b.radius+1.2*a.size)return speed
  const left=ahead-4.51*a.size-.88*b.radius
  const room=1-smooth(.71,1.2,(side-.8*b.radius)/a.size)
  const escape=Math.max(0,b.vector.x*s+b.vector.z*c)
  const relative=Math.max(0,a.speed-escape)
  if(left>.15&&relative*relative<left*12)return speed
  const decel=clamp(relative*relative/Math.max(.05,left*2),0,13.8)
  const target=approach(a.speed,escape,room*decel*dt)
  return Math.min(speed,Math.max(0,target))
}

// Intersect the closing arc with the near skin. The final tooth position
// may be beyond the centre of a section during a fast crossing. Projecting
// radially from there places the mark on the opposite side of the torso.
export function biteEntry(a:Animal,p:Aim,center:Volume,d:number,point:Aim){
  const x=p.x-center.x,y=p.y-center.y,z=p.z-center.z
  const r=center.r
  const nx=-.8*Math.sin(a.yaw),ny=.6,nz=-.8*Math.cos(a.yaw)
  const dot=x*nx+y*ny+z*nz
  if(d>=r)return dot>=-.33*d
  const t=Math.sqrt(Math.max(0,dot*dot+r*r-d*d))-dot
  point.x=p.x+t*nx
  point.y=p.y+t*ny
  point.z=p.z+t*nz
  return true
}

/** A quick snap still follows the moving hide during closure. To bear
 * weight the teeth need a clean purchase on an unprotected animal. */
export function catchHide(w:World,a:Animal,b:Animal,clean:number,point:Aim){
  // Even a lethal bite needs a closing animation against the moving
  // wound. A falling body must never become a physics constraint.
  a.biteTarget=b.id
  a.biteContact=b.wounds[b.wounds.length-1]
  if(!b.alive||!a.heldBite||a.stamina<.115||clean<.13||b.mass>a.mass*1.52||
    b.kind==='anky'||b.kind==='stego'||b.kind==='trike'&&Math.abs(angle(bearing(b,a)-b.yaw))<.96)return
  const dx=point.x-a.x,dz=point.z-a.z
  const s=Math.sin(a.yaw),c=Math.cos(a.yaw)
  // Record this bite's lever arm. A shorter bite cannot pull from the
  // normal extended position and a graze cannot become a remote tether.
  const forward=(dx*s+dz*c)/a.size,side=(dx*c-dz*s)/a.size
  if(forward<3.84||forward>5.18||Math.abs(side)>1.23)return
  const stamina=smooth(.08,.58,a.stamina)
  const limit=(w.player===a.id&&!w.observer?1.88:.77)*(.67+.33*clean)*(.61+.39*stamina)
  const flank=Math.sin(a.biteContact.angle)
  // A pull across the shoulder has a moment arm. A hold square on
  // the rump or on a swimming animal can tow, but cannot trip a leg.
  const turn=Math.abs(flank)>.39&&b.swim<.46&&b.mass>.21*a.mass?Math.sign(flank):0
  a.grip={time:0,limit,pull:0,turn,torque:0,forward:clamp(forward,4.22,5.08),side,vx:0,vz:0}
  a.speed*=.23
  b.speed*=.74
}

export function releaseBite(a:Animal){
  a.heldBite=false
  a.grip=null
}

// Integrate actual rotation under load, not time spent holding a key.
// The predator must step back and sweep the clamped shoulder across
// the prey's support polygon before the opponent can face it squarely.
function twistOffBalance(w:World,a:Animal,b:Animal,g:Grip,dt:number){
  if(!g.turn)return
  if(b.airborne||b.fighting){
    g.torque=Math.max(0,g.torque-3.1*dt)
    return
  }
  const braced=b.action==='brace'
  const face=Math.abs(angle(bearing(b,a)-b.yaw))
  const vulnerable=smooth(.236,.836,face)
  const traction=(1-smooth(.16,.64,a.swim))*(1-smooth(.29,.64,b.swim))
  const purchase=g.pull*smooth(.28,1.08,-a.speed/a.speedFactor)*traction
  const sweep=a.yawRate*g.turn
  const resistance=(.58+.57*b.mass/a.mass)*(braced?1.27:1)
  const drive=purchase*sweep*vulnerable
  const settle=mix(.81,.021,smooth(.006,.176,drive))
  g.torque=clamp(g.torque+dt*(drive/(.205*resistance)-settle))
  if(g.torque<1)return
  const s=Math.sin(a.yaw),c=Math.cos(a.yaw)
  const force=clamp(a.mass/b.mass,.64,1.76)
  b.knockX+=force*(1.16*c*g.turn-.592*s)
  b.knockZ+=force*(-1.16*s*g.turn-.592*c)
  b.yawRate-=g.turn*1.28
  b.stumbleAt=w.time
  b.stumbleSide=g.turn
  b.speed*=.19
  b.stamina=clamp(b.stamina-.137)
  b.stagger=Math.max(b.stagger,1.28)
  b.cooldown=Math.max(b.cooldown,1.946)
  if(b.action!=='none'){
    b.unplantAt=w.time
    b.do('none',0)
  }
  // One contact, one injury. The reward is time to move around the horns.
  a.stamina=clamp(a.stamina-.076)
  a.twistedAt=w.time
  releaseBite(a)
}

// Apply a compliant constraint before the solid-body pass. Its velocities
// are bounded, shared by inverse mass and damped. Terrain, other bodies or
// a dodging target can always part the jaws. Damage occurs only at closure.
export function loadBite(w:World,a:Animal,dt:number){
  const grip=a.grip
  const b=w.animals[a.biteTarget]
  if(!grip||!a.biteContact)return
  const cut=a.biteContact
  const p=b.at(cut.z,cut.y,cut.x)
  // Shorten the neck after a full reach. If the prey pivots far enough
  // to roll the contact around its rib cage the teeth slip free.
  grip.forward=approach(grip.forward,Math.min(grip.forward,4.77-.117*grip.pull),dt*.97)
  const aim=a.at(grip.forward,cut.y,grip.side)
  const dx=aim.x-p.x,dz=aim.z-p.z,span=Math.hypot(dx,dz)
  const twist=angle(b.yaw+cut.angle-bearing(b,a))
  grip.time+=dt
  if(!a.heldBite||!b.alive||a.falling||b.falling||b.air||a.woundAt>=cut.time||
     grip.time>grip.limit||a.stamina<.03||span>.76*a.size||Math.abs(twist)>1.18||
     Math.abs(a.y+(2.39-a.dip)*a.size-p.y)>1.49*a.size||
     w.habitat.blocked(a,a.eye,p,p.y,.09)){
    releaseBite(a)
    return
  }
  const load=smooth(0,.15,grip.time)
  const pull=grip.pull
  const share=a.mass/(a.mass+b.mass*(b.action==='brace'?3.7:1))
  const speed=load*Math.min(11.9,(3.18+pull*.98)/Math.max(span,.01))
  grip.vx=damp(grip.vx,dx*speed,21,dt)
  grip.vz=damp(grip.vz,dz*speed,21,dt)
  const x=grip.vx*dt,z=grip.vz*dt
  a.x-=x*(1-share)
  a.z-=z*(1-share)
  b.x+=x*share
  b.z+=z*share
  a.stamina=clamp(a.stamina-dt*(.172+.194*pull))
  b.stamina=clamp(b.stamina-dt*(.081+.136*pull))
  b.stagger=Math.max(b.stagger,load*(.128+pull*.34)*mix(.34,1,share))
  // A resisting animal twists at the hips and shoulders. Leave the feet
  // to the normal stance solver and let the load decay on release.
  const strain=load*(.31+.46*pull+.23*smooth(.06,.68,span))
  const yaw=bearing(b,a)-b.yaw
  b.strainX=damp(b.strainX,strain*Math.sin(yaw),10.4,dt)
  b.strainZ=damp(b.strainZ,strain*Math.cos(yaw),10.4,dt)
  twistOffBalance(w,a,b,grip,dt)
}

export function followBite(w:World,a:Animal){
  const cut=a.biteContact
  if(!cut||!a.goal||!a.grip&&a.progress>.61)return
  const b=w.animals[a.biteTarget]
  if(!b.alive||b.falling){releaseBite(a);return}
  const p=b.at(cut.z,cut.y,cut.x)
  a.goal.x=p.x
  a.goal.y=p.y
  a.goal.z=p.z
}
