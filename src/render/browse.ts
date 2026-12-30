import * as T from 'three'
import { clamp, smooth } from '../math.ts'
import type { Animal } from '../sim/animal.ts'

const target=new T.Vector3(),arm=new T.Vector3(),offset=new T.Vector3()
const previous=new T.Quaternion(),next=new T.Quaternion(),local=new T.Quaternion()
const euler=new T.Euler(0,0,0,'YXZ')

/** Lay the cervical column along a curve of fixed bone lengths. The radius
 * is chosen so that the chord ends on a bough or the water. Distributing the
 * bend prevents a reversed snout or a kink at the base of the skull. */
export class Browsing {
  neck:T.Bone[]
  drink:T.Bone[]
  tip:T.Bone
  shoulders:{arm:T.Bone,rotation:T.Quaternion}[]
  jaw:T.Bone
  spans=new Float32Array(10)
  angles=new Float32Array(10)
  length=0
  correction=0
  constructor(bones:Map<string,T.Bone>){
    this.neck=['Neck1','Neck2','Neck3','Neck4','Neck5','Head'].map(n=>bones.get(n)!)
    this.drink=[bones.get('Spine1')!,bones.get('Spine2')!,bones.get('Chest')!,...this.neck]
    this.shoulders=['Left','Right'].map(s=>({arm:bones.get(s+'ArmUpper')!,rotation:new T.Quaternion()}))
    this.tip=bones.get('Jaw_End')!
    this.jaw=bones.get('Jaw')!
  }
  chord(curvature:number,n:number){
    let h=0,v=0,t=this.length*.5
    for(let i=0;i<n;i++){
      const len=this.spans[i]
      const theta=(t-.5*len)*curvature
      this.angles[i]=theta
      h+=Math.cos(theta)*len
      v+=Math.sin(theta)*len
      t-=len
    }
    this.correction=Math.atan2(v,h)
    return Math.hypot(h,v)
  }
  solve(a:Animal){
    if(!a.eating||!a.goal)return
    const t=a.progress,drink=a.action==='drink'
    const chain=drink?this.drink:this.neck,n=chain.length
    const weight=smooth(.013,.325,t)*(1-smooth(.717,.998,t))
    if(weight<.0001)return
    if(drink)for(const leg of this.shoulders)leg.arm.getWorldQuaternion(leg.rotation)
    const lift=smooth(.17,.305,t)*(1-smooth(.34,.436,t))
    const chew=smooth(.43,.58,t)*(.5+.5*Math.sin(t*46.64))
    const angle=drink?-.185+chew*.084:-.238+lift*.315+chew*.181
    this.jaw.rotation.x+=weight*(angle-this.jaw.rotation.x)
    arm.copy(this.tip.position).applyQuaternion(this.jaw.quaternion).add(this.jaw.position)
    target.set(a.goal.x,a.goal.y,a.goal.z)
    target.sub(offset.setFromMatrixPosition(chain[0].matrixWorld))
    const dir=Math.atan2(target.x,target.z)
    const slope=Math.atan2(target.y,Math.hypot(target.x,target.z))
    const d=target.length()/a.size
    this.length=0
    for(let i=0;i<n;i++){
      const span=i===n-1?arm:chain[i+1].position
      this.spans[i]=span.length()
      this.length+=this.spans[i]
    }
    let low=0,high=drink?.264:.546
    for(let i=0;i<13;i++){
      const mid=(low+high)*.5
      if(this.chord(mid,n)>d)low=mid
      else high=mid
    }
    this.chord((low+high)*.5,n)
    chain[0].parent!.getWorldQuaternion(previous)
    for(let i=0;i<n;i++){
      const child=i===n-1?arm:chain[i+1].position
      const origin=Math.atan2(child.y,child.z)
      const theta=slope+this.angles[i]-this.correction
      // The final few degrees rotate around the target while stripping foliage.
      const turn=origin-clamp(theta,drink?-1.963:-1.295,1.881)
      next.setFromEuler(euler.set(turn,dir,0))
      local.copy(previous).invert().multiply(next)
      chain[i].quaternion.slerp(local,weight)
      previous.copy(next)
    }
    chain[0].updateMatrixWorld(true)
    if(drink)for(const {arm,rotation}of this.shoulders){
      arm.parent!.getWorldQuaternion(local)
      arm.quaternion.copy(local.invert()).multiply(rotation)
      arm.updateMatrixWorld(true)
    }
  }
}
