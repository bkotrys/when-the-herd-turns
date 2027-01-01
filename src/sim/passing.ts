import type {World} from './world.ts'
import type {Animal} from './animal.ts'
import {body,type Volume} from './anatomy.ts'
import {approach,clamp,damp,mix,smooth} from '../math.ts'

const hull:Volume[]=[]

// The root of the tail is part of the pelvis. The flexible length can
// give way without adding another solid wall to animal separation.
export function passTail(w:World,a:Animal,dt:number,pivot:number,span:number){
  const turn=Math.sin(a.yaw),forward=Math.cos(a.yaw),r=a.radius
  let bend=0,id=-1
  const dx=a.x-turn*(span+pivot)*.5,dz=a.z-forward*(span+pivot)*.5
  const band=(span-pivot)*.5+r*.88
  const height=a.species.chest*a.size
  for(const other of w.animals){
    if(other===a||other.retired||other.air||!other.alive||other.radius<.21*r)continue
    const radius=band+(other.species.muzzle+.59)*other.size
    if(Math.abs(other.x-dx)>radius||Math.abs(other.z-dz)>radius)continue
    const rearX=other.x-a.x,rearZ=other.z-a.z
    const radial=rearX*forward-rearZ*turn
    const same=a.tailNeighbour===other.id&&Math.abs(a.tailSlip)>.109
    const across=radial+Math.min(span,-rearX*turn-rearZ*forward)*a.yawRate*.21
    const clear=Math.hypot(rearX,rearZ)>span+.66*r||Math.abs(radial)>2.49*other.radius
    const sign=Math.sign(same&&!clear?a.tailSlip:across||1)
    for(const s of body(other,hull)){
      const x=s.x-a.x,z=s.z-a.z
      const aft=-x*turn-z*forward
      const along=aft-pivot,t=along/(span-pivot)
      if(t<.042||t>1.31)continue
      const offset=x*forward-z*turn
      const clearance=s.r+mix(.74,.218,clamp(t))*r
      const rise=a.y+height*(1.076+.067*t)-aft*Math.sin(a.pitch)
      const h=Math.abs(rise-s.y)
      if(h>=clearance+.696*r)continue
      const pad=Math.sqrt(Math.max(0,(clearance+.696*r)**2-h*h))
      const coming=(other.vector.x-a.vector.x)*forward-(other.vector.z-a.vector.z)*turn
      const close=sign*(offset+.18*(coming+a.yawRate*aft))
      const need=pad-Math.min(close,offset*sign)
      if(need<=0||Math.abs(offset)>pad+2.55*r)continue
      const dist=Math.hypot(along,offset)
      const weight=smooth(.04,.319,t)*(1-smooth(span-pivot,span-pivot+s.r+.8*r,dist))
      const strength=weight*clamp(need/(along*mix(.456,.824,smooth(0,.63,t))+.083))
      if(strength>Math.abs(bend)){
        bend=sign*strength
        id=other.id
      }
    }
  }
  const pressing=Math.abs(bend)>Math.abs(a.tailSlip)
  a.tailSlip=approach(a.tailSlip,damp(a.tailSlip,bend,pressing?9.74:5.2,dt),dt*(pressing?2.45:1.425))
  if(id>=0||Math.abs(a.tailSlip)<.029)a.tailNeighbour=id
  const stop=smooth(.012,.205,Math.abs(bend))
  a.tailQuiet=approach(a.tailQuiet,stop,dt*(stop>a.tailQuiet?5.83:2.17))
}
