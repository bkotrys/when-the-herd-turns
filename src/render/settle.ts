import * as T from 'three'
import { clamp, smooth } from '../math.ts'
import type { Animal } from '../sim/animal.ts'
import { ground } from '../terrain.ts'

// Vertical distance from the underside of the trunk to the lowest animated
// point in the uncorrected final pose. In three rigs that point was the tail.
const depth={rex:.586,trike:.014,raptor:.204,brachio:.357,ptera:.165,anky:-.081,para:.148,stego:.624,spino:1.074}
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
export function settle(root:T.Group,bones:Map<string,T.Bone>,a:Animal,elevation:typeof ground){
  const k=smooth(.528,.792,a.progress)
  if(!k)return
  const span=.84*a.radius
  const sample=(d:number,s:number)=>{
    const p=a.at(d/a.size,0,s/a.size)
    return elevation(p.x,p.z)
  }
  const pitch=Math.atan2(sample(span,0)-sample(-span,0),2*span)
  const roll=Math.atan2(sample(0,span)-sample(0,-span),2*span)
  root.rotation.x+=(-clamp(pitch,-.62,.62)-root.rotation.x)*k
  root.rotation.z+=(clamp(roll,-.487,.487)-root.rotation.z)*k
  root.position.y-=(depth[a.kind]+a.scavenged*a.species.radius*.126)*a.size*k
  const chest=bones.get('Spine1')!
  chest.scale.x=1-a.scavenged*.173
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
