import * as T from 'three'
import { clamp, smooth } from '../math.ts'
import type { Animal } from '../sim/animal.ts'
import { ground } from '../terrain.ts'
import { restDepth, restIncline } from '../sim/fallen.ts'

const cheek={rex:.936,trike:.856,raptor:.101,brachio:1.04,ptera:.298,anky:.489,para:.727,stego:.484,spino:.971}
const p=new T.Vector3(),q=new T.Vector3(),axis=new T.Vector3()
const delta=new T.Quaternion(),parent=new T.Quaternion()
const up=new T.Vector3(0,1,0)

function seat(joint:T.Bone,tip:T.Bone,radius:number,weight:number,elevation:typeof ground){
  p.setFromMatrixPosition(joint.matrixWorld)
  q.setFromMatrixPosition(tip.matrixWorld)
  const target=elevation(q.x,q.z)+radius
  q.sub(p)
  const span=Math.hypot(q.x,q.z)
  if(span<.001)return
  const difference=Math.asin(clamp((target-p.y)/q.length(),-.84,.84))-Math.atan2(q.y,span)
  axis.crossVectors(q,up).normalize()
  delta.setFromAxisAngle(axis,weight*clamp(difference,-.38,.38))
  joint.parent!.getWorldQuaternion(parent)
  joint.quaternion.premultiply(delta.multiply(parent).premultiply(parent.invert()))
  joint.updateMatrixWorld(true)
}

/** A slow last roll fits the torso to the slope. The distal neck and tail
 * then find the ground independently rather than propping up the body. */
export function settle(root:T.Group,bones:Map<string,T.Bone>,a:Animal,elevation:typeof ground,time:number){
  const k=smooth(.528,.792,a.progress)
  if(!k)return
  const {pitch,roll}=restIncline(a,elevation)
  root.rotation.x+=(pitch-root.rotation.x)*k
  root.rotation.z+=(roll-root.rotation.z)*k
  root.position.y-=(restDepth[a.kind]+a.scavenged*a.species.radius*.126)*a.size*k
  const chest=bones.get('Spine1')!
  chest.scale.x=1-a.scavenged*.173
  const last=a.portions.at(-1)
  if(last){
    // Load the flank as the jaw rises, then let its weight take over.
    // The pressure fades promptly if the scavenger is driven away.
    const u=(time-last.time)/last.duration+.42
    const release=1-smooth(.012,.174,time-last.heldUntil)
    const jerk=smooth(.608,.753,u)*(1-smooth(.763,.833,u))
    const rebound=smooth(.774,.847,u)*(1-smooth(.846,.949,u))
    const draw=smooth(.433,.513,u)*(1-smooth(.645,.73,u))
    const pull=(jerk-.246*rebound+.31*draw)*release*last.leverage
    const load=pull*a.radius
    root.position.x-=.049*load*Math.sin(last.yaw)
    root.position.z-=.049*load*Math.cos(last.yaw)
    root.position.y+=.034*load
    root.rotation.z+=.041*pull*Math.sin(last.yaw-a.yaw)
    root.rotation.x-=.018*pull*Math.cos(last.yaw-a.yaw)
    chest.rotateZ(.047*pull*Math.sin(last.yaw-a.yaw))
  }
  root.updateMatrixWorld(true)
  const scale=a.size*(1-.12*a.scavenged)
  if(a.kind==='anky')seat(chest,bones.get('Head')!,.894*scale,k,elevation)
  seat(bones.get('Neck1')!,bones.get('Head')!,cheek[a.kind]*scale,k,elevation)
  if(a.kind==='anky'){
    seat(bones.get('Neck2')!,bones.get('Head')!,cheek.anky*scale,k,elevation)
    seat(bones.get('Head')!,bones.get('Head_End')!,.109*scale,k,elevation)
  }
  if(a.kind!=='ptera'){
    // A club and two paired spikes roll with the body. The outer edge
    // supports the tail above the soil even when the spine lies sideways.
    const tip=a.kind==='anky'?.469:a.kind==='stego'?1.009:a.species.radius*.023
    seat(bones.get('Tail1')!,bones.get('Tail_End')!,(tip+.016*a.species.radius)*scale,k,elevation)
    seat(bones.get('Tail3')!,bones.get('Tail_End')!,tip*scale,k,elevation)
  }
}
