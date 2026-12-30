import * as T from 'three'
import type {River} from './river.ts'

const worldUp=new T.Vector3(0,1,0)

// Three independent volumes. The reflection is a mirrored copy of the
// eye frustum with a wider field of view. Its oblique near plane can
// push the opposite clip plane far beyond the nominal 254 m. It is
// clipped to the medium on the camera side of the water plane.
export class Views {
  main=new T.Frustum()
  sun=new T.Frustum()
  mirror=new T.Frustum()
  waterSide=new T.Plane()
  private matrix=new T.Matrix4()
  private facing=new T.Quaternion()
  private position=new T.Vector3(1e6,1e6,1e6)
  private daylight=new T.Vector3()
  private direction=new T.Vector3()
  private aspect=0
  private fov=0
  private reflected=false
  private distance=0
  private below=false
  private camera=new T.PerspectiveCamera()
  generation=0

  update(c:T.PerspectiveCamera,sun:T.DirectionalLight,water:River['uniforms']){
    const height=water.mirrorHeight.value,below=water.diving.value>.5
    const reflected=water.mirrorWeight.value>.004
    const light=this.direction.subVectors(sun.position,sun.target.position).normalize()
    if(this.position.distanceToSquared(c.position)<.49&&Math.abs(c.quaternion.dot(this.facing))>.99989&&
      light.dot(this.daylight)>.99992&&this.aspect===c.aspect&&Math.abs(this.fov-c.fov)<.5&&
      this.reflected===reflected&&this.below===below&&Math.abs(this.distance-height)<.18)return
    this.generation++
    this.position.copy(c.position)
    this.facing.copy(c.quaternion)
    this.daylight.copy(light)
    this.aspect=c.aspect
    this.fov=c.fov
    this.reflected=reflected
    this.distance=height
    this.below=below

    // Expand by a little more than the maximum translation and rotation
    // between refreshes, including a small change in zoom. This also keeps
    // sub-pixel jitter completely independent of the visible sets.
    c.updateWorldMatrix(true,false)
    const guard=this.camera
    const perspective=(frustum:T.Frustum,fov:number,far:number)=>{
      guard.aspect=c.aspect
      guard.near=c.near
      guard.far=far
      guard.fov=Math.min(168,fov+6.6/Math.min(1,c.aspect))
      guard.updateProjectionMatrix()
      this.matrix.multiplyMatrices(guard.projectionMatrix,c.matrixWorldInverse)
      frustum.setFromProjectionMatrix(this.matrix)
      for(const plane of frustum.planes)plane.constant+=1.36
    }
    perspective(this.main,c.fov,c.far)
    if(reflected){
      this.waterSide.setComponents(0,below?-1:1,0,(below?height:-height)+.39)
      perspective(this.mirror,Math.min(105,c.fov*1.115),c.far)
      for(const plane of this.mirror.planes){
        plane.constant+=2*height*plane.normal.y
        plane.normal.y*=-1
      }
    }

    // A shadow caster behind us can reach a patch of ground in front.
    // Use this frame's light transform, not the previous shadow texture.
    const m=this.matrix.identity().lookAt(sun.position,sun.target.position,worldUp)
    m.setPosition(sun.position).invert().premultiply(sun.shadow.camera.projectionMatrix)
    this.sun.setFromProjectionMatrix(m)
    for(const plane of this.sun.planes)plane.constant+=3.8
  }
  mask(box:T.Box3,mirror=true,cast=true){
    return (this.main.intersectsBox(box)?1:0)|(mirror&&this.reflection(box)?2:0)|(cast&&this.sun.intersectsBox(box)?4:0)
  }
  reflection(box:T.Box3){
    if(!this.reflected)return false
    if(this.below?box.min.y>this.distance+.39:box.max.y<this.distance-.39)return false
    return this.mirror.intersectsBox(box)
  }
}

// Keep only planes which slice the patch. A clump fully inside its
// camera volume has no plane tests left. Divide by the support of a
// unit cube once so a radius test matches the enclosing AABB exactly.
export class Cuts {
  private sides=Array.from({length:19},()=>({x:0,y:0,z:0,w:0,remove:0}))
  count=0
  private add(p:T.Plane,b:T.Box3,bit:number){
    const {x,y,z}=p.normal
    const {min,max}=b
    const low=x*(x<0?max.x:min.x)+y*(y<0?max.y:min.y)+z*(z<0?max.z:min.z)
    if(low+p.constant>=0)return
    const scale=1/(Math.abs(x)+Math.abs(y)+Math.abs(z))
    const e=this.sides[this.count++]
    e.x=x*scale
    e.y=y*scale
    e.z=z*scale
    e.w=p.constant*scale
    e.remove=~bit
  }
  prepare(v:Views,b:T.Box3,mask:number){
    this.count=0
    if(mask&1)for(const p of v.main.planes)this.add(p,b,1)
    if(mask&2){
      this.add(v.waterSide,b,2)
      for(const p of v.mirror.planes)this.add(p,b,2)
    }
    if(mask&4)for(const p of v.sun.planes)this.add(p,b,4)
  }
  narrow(mask:number,x:number,y:number,z:number,r:number){
    for(let i=0;i<this.count;i++){
      const e=this.sides[i]
      if(x*e.x+y*e.y+z*e.z+e.w< -r)mask&=e.remove
    }
    return mask
  }
}

/** Fixed clumps are collected into spatially compact patches. Test the
 * bounds of an entire patch before reading hundreds of individual plants.
 * Lists retain the original row-major tile order for equal depth ties. */
export class Patch<T>{
  private box=new T.Box3()
  private far=0
  private readonly items:T[]
  constructor(items:T[],measure:(item:T,box:T.Box3)=>number){
    this.items=items
    const box=new T.Box3()
    for(const entry of items){
      this.far=Math.max(this.far,measure(entry,box))
      this.box.union(box)
    }
  }
  visit(views:Views,p:T.Vector3,draw:(entry:T,mask:number)=>void,cuts?:Cuts){
    const {min,max}=this.box
    const x=Math.max(min.x-p.x,p.x-max.x,0)
    const z=Math.max(min.z-p.z,p.z-max.z,0)
    if(x*x+z*z>this.far*this.far)return
    const y=Math.max(min.y-p.y,p.y-max.y,0)
    if(x*x+y*y+z*z>this.far*this.far)return
    const mask=views.mask(this.box)
    if(!mask)return
    cuts?.prepare(views,this.box,mask)
    const a=this.items
    for(let i=0;i<a.length;i++)draw(a[i],mask)
  }
}
export function cluster<T>(grid:Map<number,T[]>,measure:(item:T,box:T.Box3)=>number){
  return [...grid.entries()].sort((a,b)=>a[0]-b[0]).map(([,items])=>new Patch(items,measure))
}
