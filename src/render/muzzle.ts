import * as T from 'three'
import {clamp,smooth} from '../math.ts'
import {sail} from '../sim/anatomy.ts'
import {Part} from './body-shadow.ts'
import type {Rig} from './pose.ts'

const back=new T.Vector3(),v=new T.Vector3()
const dorsals=new WeakMap<Rig,Part[]>()

function ridge(rig:Rig){
  let row=dorsals.get(rig)
  if(!row){
    const s=rig.meshes.get('Body')!.skeleton
    row=sail.map(([z,y])=>new Part(s,[z>1.47?'Chest':z>.55?'Spine2':z>0?'Spine1':'Hips',y,z,.284]))
    dorsals.set(rig,row)
  }
  return row
}

// Distance the muzzle must withdraw along its line of travel to clear
// the near surface. Feather a glancing pass at the sides of each section.
function push(p:Part,target:Part,size:number){
  v.subVectors(p.center,target.center)
  const axial=-v.dot(back),r=1.09*p.radius+target.adult*size*1.13
  const gap=r*r-v.lengthSq()+axial*axial
  if(gap<=0||axial>r+.46*size)return 0
  return (axial+Math.sqrt(gap))*smooth(0,.381*r*r,gap)
}

export class Muzzle {
  readonly orientation=new T.Quaternion()
  private points:Part[]
  private pull=0
  private lean=0
  private last=-1
  constructor(s:T.Skeleton){
    this.points=[new Part(s,['Head',4.814,4.597,.201]),new Part(s,['Head',5.04,4.118,.336]),
      new Part(s,['Jaw',4.348,4.298,.162])]
  }
  private prior:T.Quaternion[]=[]
  private tooth=new T.Vector3()
  private tip=new T.Vector3()
  private stamped=-1
  // A contact selected by the simulation can fall one triangle along
  // from the approach point. Carry the neck's current swing through
  // the change, bounding both rows of teeth in world space.
  finish(rig:Rig,time:number,chain:T.Bone[]){
    const dt=time-this.stamped
    const jaw=rig.bones.get('Jaw_End')!,nose=rig.bones.get('Head_End')!
    v.setFromMatrixPosition(jaw.matrixWorld)
    back.setFromMatrixPosition(nose.matrixWorld)
    if(dt>0&&dt<.067&&this.stamped>=0){
      const step=Math.max(v.distanceTo(this.tooth),back.distanceTo(this.tip))
      const bound=(20.7+Math.abs(rig.animal.speed)*.71)*dt*rig.animal.size
      if(step>bound){
        const blend=1-bound/step
        for(let i=0;i<chain.length;i++)chain[i].quaternion.slerp(this.prior[i],blend)
        chain[chain.length-1].updateMatrixWorld(true)
      }
    }
    for(let i=0;i<chain.length;i++)(this.prior[i]??=new T.Quaternion()).copy(chain[i].quaternion)
    this.tooth.setFromMatrixPosition(jaw.matrixWorld)
    this.tip.setFromMatrixPosition(nose.matrixWorld)
    this.stamped=time
  }
  clear(rig:Rig,actors:Rig[],time:number,desired:T.Vector3){
    const a=rig.animal
    const dt=clamp(time-this.last,0,.1)
    this.last=time
    for(const point of this.points)point.pose(a.size)
    back.set(-Math.sin(a.yaw),.659,-Math.cos(a.yaw)).normalize()
    let depth=0,avoid=0
    for(const b of actors){
      if(rig===b||!b.root.visible||!b.animal.alive)continue
      const scale=b.animal.size
      if(rig.root.position.distanceToSquared(b.root.position)>(5.76*a.size+(b.animal.species.muzzle+1.23)*scale)**2)continue
      // Leave space for a moving tail when the pursuit crosses a slope.
      // Keep the side already chosen as the hips roll past the muzzle.
      if(a.action==='none'&&b.animal.species.tail*scale>4.3*a.size){
        const x=b.animal.x-a.x,z=b.animal.z-a.z
        const follow=x*Math.sin(b.animal.yaw)+z*Math.cos(b.animal.yaw)
        const offset=z*Math.sin(b.animal.yaw)-x*Math.cos(b.animal.yaw)
        const face=Math.cos(a.yaw-b.animal.yaw)
        const proximity=smooth(5.33,6.764,follow/a.size)*(1-smooth(.97,1.42,follow/(b.animal.species.tail*scale)))
        const margin=(1-smooth(.54,1.88,Math.abs(offset)/a.size))*smooth(.531,.852,face)
        const keep=proximity*margin
        const direction=Math.abs(this.lean)>.17&&Math.abs(offset)<.629*a.size?this.lean:offset||1
        if(keep>Math.abs(avoid))avoid=Math.sign(direction)*keep
      }
      for(const part of b.skin.cover.parts){
        part.pose(scale)
        for(const p of this.points)depth=Math.max(depth,push(p,part,scale))
      }
      if(b.animal.kind==='spino')for(const part of ridge(b)){
        part.pose(scale)
        for(const p of this.points)depth=Math.max(depth,push(p,part,scale))
      }
    }
    if(a.action==='bite'){
      const pass=smooth(.086,.346,a.progress)*(1-smooth(.64,.99,a.progress))
      const meet=smooth(.294,.458,a.progress)*(1-smooth(.493,.714,a.progress))
      depth*=1-pass*(1-a.biteHigh*(1-.82*meet))
      if(a.biteContact)depth*=1-smooth(0,.13,time-a.struckAt)
    }
    this.lean+=clamp((avoid-this.lean)*(1-Math.exp(-9.45*dt)),-2.36*dt,2.36*dt)
    depth*=1-.56*Math.abs(this.lean)
    const change=depth-this.pull
    this.pull+=clamp(change*(1-Math.exp(-dt*(change>0?37:16))),-7.5*dt,8.43*dt)
    if(this.pull<.002&&Math.abs(this.lean)<.001)return false
    desired.setFromMatrixPosition(rig.bones.get('Head')!.matrixWorld).addScaledVector(back,Math.min(1.4*a.size,1.14*this.pull))
    const side=1.179*this.lean*a.size
    desired.x+=side*Math.cos(a.yaw)
    desired.z-=side*Math.sin(a.yaw)
    return true
  }
}
