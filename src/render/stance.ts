import * as T from 'three'
import { angle, clamp, mix, smooth } from '../math.ts'
import type { PivotPad } from '../sim/pivot.ts'
import type { Animal } from '../sim/animal.ts'
import { ground } from '../terrain.ts'
import { foothold, padSupport } from '../sim/timber.ts'
import { gaitTracks, support } from '../sim/gait.ts'
import { footfall } from '../sim/rescue.ts'

const hip=new T.Vector3(),knee=new T.Vector3(),ankle=new T.Vector3(),goal=new T.Vector3()
const along=new T.Vector3(),bend=new T.Vector3(),targetKnee=new T.Vector3()
const from=new T.Vector3(),to=new T.Vector3(),residual=new T.Vector3()
const q=new T.Quaternion(), frame=new T.Quaternion(), rotation=new T.Quaternion(),locked=new T.Quaternion()
const surfaceNormal=new T.Vector3(),up=new T.Vector3(0,1,0),spin=new T.Quaternion()

/** Transport a bone about its pivot without discarding authored axial twist. */
function align(node:T.Bone,origin:T.Vector3,oldPoint:T.Vector3,newPoint:T.Vector3) {
  from.subVectors(oldPoint,origin).normalize()
  to.subVectors(newPoint,origin).normalize()
  q.setFromUnitVectors(from,to)
  node.parent!.getWorldQuaternion(frame)
  q.multiply(frame).premultiply(frame.invert())
  node.quaternion.premultiply(q)
  node.updateMatrixWorld(true)
}

type Leg={
  hip:T.Bone
  knee:T.Bone
  foot:T.Bone
  rest:T.Vector3
  orientation:T.Quaternion
  anchor:T.Vector3
  planted:boolean
  settle:number
  pad?:PivotPad
  carry:T.Vector3
  carryYaw:number
  entering:number
  raised:number
  handoff:number
  valid:boolean
  previousGoal:T.Vector3
  liftoff:T.Vector3
  sinceRelease:number
  forward:boolean
  side:number
  sole:number
  extent:number
  yaw:number
  weight:number
  samples?:T.Vector3[]
  origin:T.Vector3
}
function limb(bones:Map<string,T.Bone>,side:number,forward:boolean,a:Animal):Leg {
  const name=side>0?'Left':'Right'
  const hip=bones.get(name+(forward?'ArmUpper':'Thigh'))!
  const knee=bones.get(name+(forward?'ArmLower':'Shin'))!
  const foot=bones.get(name+(forward?'Hand':'Foot'))!
  const track=gaitTracks(a.kind)[forward?1:0]
  const orientation=foot.getWorldQuaternion(new T.Quaternion())
  return {hip,knee,foot,orientation,origin:foot.getWorldPosition(new T.Vector3()),
    rest:foot.position.clone(),anchor:new T.Vector3(),forward,
    carry:new T.Vector3(),carryYaw:0,entering:0,raised:0,handoff:0,valid:false,
    previousGoal:new T.Vector3(),liftoff:new T.Vector3(),settle:0,sinceRelease:10,
    side,sole:track.sole*a.size,extent:track.length*a.size,planted:false,yaw:0,weight:0}
}

// Only build this on the first step onto a trunk. Reduce the plantar surface
// to the lowest sample in each cell in bind space. Carry this footprint with
// the ankle, so the tips of individual claws can bear weight on a narrow log.
function soleSamples(l:Leg,a:Animal,geometry:T.BufferGeometry){
  const cells=new Map<number,T.Vector3>()
  const pos=geometry.attributes.position
  const track=gaitTracks(a.kind)[l.forward?1:0]
  const spacing=track.length/12
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    if(Math.sign(x)!==l.side||y>track.sole*1.35||Math.abs(z-l.origin.z)>track.sole*5)continue
    const cell=Math.floor(x/spacing)+Math.floor(z/spacing)*256
    const prev=cells.get(cell)
    if(!prev||prev.y>y)cells.set(cell,new T.Vector3(x,y,z))
  }
  const rest=l.orientation.clone().invert()
  return Array.from(cells.values(),v=>v.sub(l.origin).applyQuaternion(rest))
}

function logContact(l:Leg,a:Animal,geometry:T.BufferGeometry,g:number){
  const pad=l.samples??=soleSamples(l,a,geometry)
  let clearance=0
  for(const sample of pad){
    from.copy(sample).applyQuaternion(rotation).multiplyScalar(a.size)
    const height=foothold(a,goal.x+from.x,goal.z+from.z,.009,g-.48*l.extent)
    clearance=Math.max(clearance,height-g-l.sole-from.y)
  }
  return clearance
}

export class FootRig {
  elevation=ground
  legs:Leg[]
  a:Animal
  body:T.BufferGeometry
  constructor(bones:Map<string,T.Bone>,a:Animal,body:T.BufferGeometry){
    this.a=a
    this.body=body
    this.legs=[limb(bones,1,false,a),limb(bones,-1,false,a)]
    if(gaitTracks(a.kind).length>1)this.legs.push(limb(bones,1,true,a),limb(bones,-1,true,a))
  }
  reset(){
    for(const l of this.legs){
      l.planted=false
      l.pad=undefined
      l.valid=false
      l.handoff=0
      l.entering=0
      l.settle=0
      l.sinceRelease=10
      l.foot.position.copy(l.rest)
    }
  }

  solve(root:T.Group,phase:number,walk:number,dt:number,warning=1){
    const a=this.a
    const ground=this.elevation
    for(const l of this.legs){
      // Drop the previous fractional toe displacement before evaluating this frame.
      l.foot.position.copy(l.rest)
      l.foot.updateMatrixWorld(true)
      hip.setFromMatrixPosition(l.hip.matrixWorld)
      knee.setFromMatrixPosition(l.knee.matrixWorld)
      ankle.setFromMatrixPosition(l.foot.matrixWorld)
      const track=gaitTracks(a.kind)[l.forward?1:0]
      if(a.bornAt>=0){
        l.sole=track.sole*a.size
        l.extent=track.length*a.size
      }
      const window=support(track,a.gait,l.side)
      const t=(phase+2-window.start)%1
      const end=window.end-window.start
      const pad=a.pivot?.feet[(l.forward?2:0)+(l.side<0?1:0)]
      if(l.pad!==pad){
        if(pad){
          // Keep the existing support point until this foot takes its
          // first turn step. A moving or culled animal can enter mid-cycle.
          if(l.valid&&!pad.placed&&dt<.095){
            l.carry.set(l.previousGoal.x-pad.x,0,l.previousGoal.z-pad.z)
            l.carryYaw=angle(l.yaw-pad.yaw)*l.weight
            l.entering=1
            l.raised=l.previousGoal.y
          }else{
            l.carry.set(0,0,0)
            l.carryYaw=0
            l.entering=0
          }
          l.handoff=0
        }else if(l.valid){
          l.carry.copy(l.previousGoal)
          l.handoff=1
        }
        l.pad=pad
      }
      const on=!!pad||walk<.105||t<end
      const maxOffset=a.size*(a.kind==='raptor'?.127:a.kind==='brachio'?1.24:a.kind==='ptera'?.18:.65)*(a.eating?1.32:1)
      if(!l.planted||dt>.095){
        l.anchor.copy(ankle)
        l.yaw=a.yaw
        l.settle=0
      }
      let lock=on?Math.max(1-smooth(.09,.3,walk),smooth(0,.053,t)*(1-smooth(end-.059,end,t))):0
      const swing=pad?pad.lift:smooth(end-.06,end+.08,t)*(1-smooth(.91,1,t))
      const weight=1-smooth(.22,.75,a.swim)
      const reach=Math.hypot(l.anchor.x-ankle.x,l.anchor.z-ankle.z)
      const duration=.15+.081*Math.sqrt(a.radius)
      // Let the foot lift to find a fresh point of support on a tight pivot
      // or interrupted stride. Never snap the planted ankle to a new anchor.
      if(l.planted&&!on){
        l.sinceRelease=0
        l.liftoff.copy(l.previousGoal)
      }
      let rise=0
      if(pad){
        const carry=pad.placed?0:1-pad.blend
        l.anchor.set(pad.x,ankle.y,pad.z).addScaledVector(l.carry,carry)
        l.yaw=pad.yaw+carry*l.carryYaw
        l.settle=0
        lock=1
      }else if(on&&lock>.01&&l.handoff<=0&&(l.settle>0||reach>maxOffset*(a.eating?.94:.68))){
        l.settle=Math.min(1,l.settle+dt/duration)
        const release=smooth(0,1,l.settle)
        rise=Math.sin(release*Math.PI)*l.extent*.187
        lock*=1-release
        if(l.settle===1){
          l.anchor.copy(ankle)
          l.yaw=a.yaw
          l.settle=0
        }
      }
      l.planted=on
      l.weight=pad?1-smooth(.04,.34,pad.lift):lock
      goal.copy(ankle).lerp(l.anchor,lock)
      if(!on&&l.sinceRelease<duration*.44){
        l.sinceRelease+=dt
        goal.lerp(l.liftoff,1-smooth(0,duration*.44,l.sinceRelease))
      }
      const g=ground(goal.x,goal.z)
      let wood=a.timber.length?padSupport(a,goal.x,goal.z,l.yaw,l.extent,l.forward,g,swing)-g:0
      const radiusFoot=l.extent*.35
      const gx=ground(goal.x+radiusFoot,goal.z)-ground(goal.x-radiusFoot,goal.z)
      const gz=ground(goal.x,goal.z+radiusFoot)-ground(goal.x,goal.z-radiusFoot)
      surfaceNormal.set(-gx,2*radiusFoot,-gz).normalize()
      q.setFromUnitVectors(up,surfaceNormal)
      spin.identity().slerp(q,weight*(1-swing)*.87)
      // The unplanted foot can roll with the animation. During support keep
      // the sole orientation fixed on the terrain, including the middle pad.
      l.foot.getWorldQuaternion(rotation)
      locked.setFromAxisAngle(up,l.yaw).multiply(l.orientation)
      rotation.slerp(locked,Math.max(lock,smooth(.01,.45,wood)*.81)).premultiply(spin)
      if(wood>.01)wood=mix(wood,logContact(l,a,this.body,g),smooth(.01,.15,wood)*(1-swing))
      const arc=Math.max(0,ankle.y-root.position.y-l.sole)
      const stamp=l.forward&&l.side===1&&warning<footfall+.1
      const lift=stamp?.317*a.size*smooth(.153,.398,warning)*(1-smooth(.411,footfall,warning)):0
      const gaitRise=pad?pad.lift*Math.min(l.extent*.244,.192*a.radius):stamp?Math.max(lift,(arc*swing*walk+rise)*(1-smooth(.142,.347,warning))):arc*swing*walk+rise
      goal.y=mix(ankle.y,g+wood+l.sole+gaitRise+.09*wood*swing,weight)
      if(pad&&l.entering>0){
        l.entering=Math.max(0,l.entering-dt/Math.min(.116,duration*.54))
        goal.y=mix(goal.y,l.raised,smooth(0,1,l.entering)*(1-pad.lift))
      }
      if(l.handoff>0){
        l.handoff=Math.max(0,l.handoff-dt/(duration*.702))
        goal.lerp(l.carry,smooth(0,1,l.handoff))
        if(goal.distanceToSquared(l.carry)>.0001)l.weight*=1-l.handoff
      }
      // A loaded outside foot can be further from idle than the inside
      // foot. Include its share of a moving stride and let the two-link
      // solve below enforce the limb's extension limit.
      const stride=(pad?1:l.handoff)*.178*a.strideLength*smooth(0,a.species.walk*a.speedFactor,a.motion)
      goal.sub(ankle).clampLength(0,maxOffset*(pad?1.26:1)+stride+.87*wood).add(ankle)
      l.previousGoal.copy(goal)
      l.valid=true
      const upper=hip.distanceTo(knee)
      const lower=knee.distanceTo(ankle)
      // Treat the articulated shank and hock as one effective link. Solve the
      // knee in the animated bend plane, with a small extension limit at full stride.
      along.subVectors(goal,hip)
      const d=clamp(along.length(),Math.abs(upper-lower)+.002,upper+lower-.001)
      along.normalize()
      const proj=(d*d+upper*upper-lower*lower)/(2*d)
      const radius=Math.sqrt(Math.max(0,upper*upper-proj*proj))
      bend.subVectors(knee,hip)
      bend.addScaledVector(along,-bend.dot(along)).normalize()
      targetKnee.copy(hip).addScaledVector(along,proj).addScaledVector(bend,radius)
      align(l.hip,hip,knee,targetKnee)
      ankle.setFromMatrixPosition(l.foot.matrixWorld)
      knee.setFromMatrixPosition(l.knee.matrixWorld)
      align(l.knee,knee,ankle,goal)
      ankle.setFromMatrixPosition(l.foot.matrixWorld)
      if(ankle.distanceToSquared(goal)>.000001){
        // A small residual is useful on steep edges, never stretch an entire stride.
        residual.subVectors(goal,ankle).clampLength(0,l.extent*.29)
        l.foot.parent!.getWorldQuaternion(frame)
        l.foot.position.add(residual.applyQuaternion(frame.invert()).multiplyScalar(1/a.size))
      }
      l.foot.parent!.getWorldQuaternion(frame)
      l.foot.quaternion.copy(frame.invert()).multiply(rotation)
      l.foot.updateMatrixWorld(true)
    }
  }
}
