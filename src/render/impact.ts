import * as T from 'three'
import {clamp,hash,smooth} from '../math.ts'
import type {Animal,Aim,Wound} from '../sim/animal.ts'
import type {TissueLoss} from './tissue-loss.ts'
import {TissueLoad} from './tissue-load.ts'

const zero=new T.Vector3()
const surface=new T.Triangle(),rest=new T.Triangle()
const projected=new T.Vector3(),bary=new T.Vector3()
const scratch=new T.Vector3(),gravity=new T.Vector3(0,-1,0)
let positions=new Float32Array(0)

// The same joint palette applies to all vertices on a mesh. Build it
// directly from this tick's world matrices: the GPU bone texture can still
// contain the preceding frame when a jaw makes contact.
const palette:T.Matrix4[]=[]
const model=new T.Matrix4(),posed=new T.Vector3()
function samplePose(mesh:T.SkinnedMesh,center:T.Vector3,loss?:TissueLoss){
  const g=mesh.geometry,{bones,boneInverses}=mesh.skeleton
  const bind=g.attributes.position
  const indices=g.attributes.skinIndex,weights=g.attributes.skinWeight
  const targets=g.morphAttributes.position,blend=mesh.morphTargetInfluences
  model.multiplyMatrices(mesh.matrixWorld,mesh.bindMatrixInverse)
  model.elements[12]-=center.x
  model.elements[13]-=center.y
  model.elements[14]-=center.z
  for(let i=0;i<bones.length;i++){
    const m=palette[i]??(palette[i]=new T.Matrix4())
    m.multiplyMatrices(bones[i].matrixWorld,boneInverses[i]).multiply(mesh.bindMatrix)
  }
  if(positions.length<bind.count*3)positions=new Float32Array(bind.count*3)
  for(let i=0;i<bind.count;i++){
    let x=bind.getX(i),y=bind.getY(i),z=bind.getZ(i)
    if(targets&&blend)for(let k=0;k<targets.length;k++){
      if(blend[k]===0)continue
      const t=targets[k]
      x+=blend[k]*(t.getX(i)-(g.morphTargetsRelative?0:bind.getX(i)))
      y+=blend[k]*(t.getY(i)-(g.morphTargetsRelative?0:bind.getY(i)))
      z+=blend[k]*(t.getZ(i)-(g.morphTargetsRelative?0:bind.getZ(i)))
    }
    if(loss?.count.value){
      loss.offset(bind.getX(i),bind.getY(i),bind.getZ(i),scratch)
      const soft=loss.soft(mesh,i)
      x+=scratch.x*soft;y+=scratch.y*soft;z+=scratch.z*soft
    }
    let X=0,Y=0,Z=0
    for(let k=0;k<4;k++){
      const weight=weights.getComponent(i,k)
      if(!weight)continue
      const m=palette[indices.getComponent(i,k)].elements
      X+=(m[0]*x+m[4]*y+m[8]*z+m[12])*weight
      Y+=(m[1]*x+m[5]*y+m[9]*z+m[13])*weight
      Z+=(m[2]*x+m[6]*y+m[10]*z+m[14])*weight
    }
    posed.set(X,Y,Z).applyMatrix4(model).toArray(positions,i*3)
  }
}

// One projection per impact, after this frame's joint constraints and
// corrective shapes. Keep the three vertices as well. A jaw bearing weight
// needs the corresponding position on the deformed skin on subsequent frames.
function project(mesh:T.SkinnedMesh,center:T.Vector3,tear:T.Vector3,best:number,frame:Anchor,loss?:TissueLoss){
  const g=mesh.geometry,bind=g.attributes.position
  const indices=g.index?.array
  const count=bind.count
  samplePose(mesh,center,loss)
  let distance=Math.sqrt(best)
  const start=g.drawRange.start
  const n=Math.min(indices?indices.length:count,start+g.drawRange.count)
  for(let i=start;i<n;i+=3){
    const a=indices?indices[i]:i,b=indices?indices[i+1]:i+1,c=indices?indices[i+2]:i+2
    const u=a*3,v=b*3,w=c*3
    let j=0
    for(;j<3;j++){
      const x=positions[u+j],y=positions[v+j],z=positions[w+j]
      if(x>distance&&y>distance&&z>distance||x< -distance&&y< -distance&&z< -distance)break
    }
    if(j!==3)continue
    surface.a.fromArray(positions,u)
    surface.b.fromArray(positions,v)
    surface.c.fromArray(positions,w)
    surface.closestPointToPoint(zero,projected)
    const error=projected.lengthSq()
    if(!(error<best)||!surface.getBarycoord(projected,bary))continue
    if(loss&&loss.soft(mesh,a)*bary.x+loss.soft(mesh,b)*bary.y+loss.soft(mesh,c)*bary.z<.88)continue
    rest.a.fromBufferAttribute(bind,a)
    rest.b.fromBufferAttribute(bind,b)
    rest.c.fromBufferAttribute(bind,c)
    if(rest.getArea()<1e-10)continue
    // Interpolate the original coordinates. The same point appears on
    // neighbouring charts even where the UVs or bone groups are split.
    frame.center.copy(rest.a).multiplyScalar(bary.x)
      .addScaledVector(rest.b,bary.y).addScaledVector(rest.c,bary.z)
    frame.mesh=mesh
    frame.vertices.set(a,b,c)
    frame.weights.copy(bary)
    rest.getNormal(frame.normal)
    surface.getBarycoord(scratch.addVectors(projected,tear),bary)
    frame.tangent.copy(rest.a).multiplyScalar(bary.x)
      .addScaledVector(rest.b,bary.y).addScaledVector(rest.c,bary.z)
      .sub(frame.center)
    if(frame.tangent.lengthSq()<.001){
      frame.tangent.subVectors(rest.b,rest.a)
    }
    frame.tangent.normalize()
    // Transport the original downhill direction to the undeformed hide.
    // Subsequent turns carry the small wet streaks with the surrounding
    // scales, even on an overturned animal.
    surface.getBarycoord(scratch.addVectors(projected,gravity),bary)
    frame.down.copy(rest.a).multiplyScalar(bary.x)
      .addScaledVector(rest.b,bary.y).addScaledVector(rest.c,bary.z)
      .sub(frame.center)
    if(frame.down.lengthSq()<.004)frame.down.copy(frame.tangent)
    frame.down.normalize()
    frame.grade=1-Math.abs(surface.getNormal(scratch).y)
    best=error
    distance=Math.sqrt(best)
  }
  return best
}

export interface Anchor {
  center:T.Vector3
  normal:T.Vector3
  tangent:T.Vector3
  down:T.Vector3
  grade:number
  mesh:T.SkinnedMesh|null
  vertices:T.Vector3
  weights:T.Vector3
}

export function locate(meshes:Map<string,T.SkinnedMesh>,point:T.Vector3,tear:T.Vector3,loss?:TissueLoss){
  const anchor:Anchor={center:new T.Vector3(),normal:new T.Vector3(),tangent:new T.Vector3(),
    down:new T.Vector3(),grade:0,mesh:null,vertices:new T.Vector3(),weights:new T.Vector3()}
  let best=Infinity
  for(const name of ['Body','Head_1']){
    const mesh=meshes.get(name)
    if(mesh&&(!loss||name==='Body'))best=project(mesh,point,tear,best,anchor,loss)
  }
  return Number.isFinite(best)?anchor:null
}

export function posedPoint(anchor:Anchor|null|undefined,out:T.Vector3){
  if(!anchor?.mesh)return false
  const {mesh,vertices:i,weights:w}=anchor
  mesh.getVertexPosition(i.x,out).multiplyScalar(w.x)
  out.addScaledVector(mesh.getVertexPosition(i.y,scratch),w.y)
  out.addScaledVector(mesh.getVertexPosition(i.z,scratch),w.z)
  out.applyMatrix4(mesh.matrixWorld)
  return true
}

const style={bite:0,horn:1,rake:2,bruise:3}
const vector=()=>new T.Vector4(0,0,0,0)

export class Impacts {
  readonly pressure=new TissueLoad()
  private anchors=new WeakMap<Wound,Anchor|null>()
  private meals=new WeakMap<Aim,Anchor>()
  readonly center=[vector(),vector(),vector()]
  readonly normal=[vector(),vector(),vector()]
  readonly tangent=[vector(),vector(),vector()]
  readonly state=[vector(),vector(),vector()]
  posedPoint(cut:Wound,out:T.Vector3){
    return posedPoint(this.anchors.get(cut),out)
  }
  // Resolve the approach and the confirmed serving to the same patch.
  // If neither animal was visible, resolve it when the body comes into view.
  mealAt(meshes:Map<string,T.SkinnedMesh>,point:Aim,yaw:number){
    const cached=this.meals.get(point)
    if(cached)return cached
    const tear=new T.Vector3(Math.sin(yaw),-1,Math.cos(yaw))
    const anchor=locate(meshes,new T.Vector3().copy(point),tear,this.pressure.loss)
    if(anchor)this.meals.set(point,anchor)
    return anchor
  }
  update(meshes:Map<string,T.SkinnedMesh>,a:Animal,time:number){
    this.pressure.clear()
    for(let i=0;i<3;i++){
      const cut=a.wounds[i]
      this.center[i].w=0
      if(!cut||!a.wound)continue
      let anchor=this.anchors.get(cut)
      const age=Math.max(0,time-cut.time)
      if(anchor===undefined){
        const {x,y,z}=age<.068?cut.point:a.at(cut.z,cut.y,cut.x)
        const yaw=a.yaw+cut.angle
        const reach=cut.type==='bite'?.86:cut.type==='rake'?1.26:.32
        const tear=new T.Vector3(Math.sin(yaw)*reach,-1,Math.cos(yaw)*reach)
        anchor=locate(meshes,new T.Vector3(x,y,z),tear)
        this.anchors.set(cut,anchor)
      }
      if(!anchor)continue
      const {center,normal,tangent,down,grade}=anchor
      const healing=clamp(a.wound*26)
      const vertical=cut.type==='bite'||cut.type==='horn'
      const axis=vertical?down:tangent
      const slope=vertical?scratch.crossVectors(axis,normal).dot(tangent):0
      const seed=hash(a.id,Math.round(cut.time*60),79)
      this.center[i].set(center.x,center.y,center.z,1/cut.radius)
      this.normal[i].set(normal.x,normal.y,normal.z,style[cut.type])
      this.tangent[i].set(axis.x,axis.y,axis.z,healing*(.44+.56*cut.severity))
      this.state[i].set(1-smooth(5,47,age),smooth(.19,2.4,age)*Math.sqrt(grade)*cut.severity,slope,seed)
      if(i===a.wounds.length-1)this.pressure.update(a,cut,anchor,age)
    }
    if(!a.alive&&a.portions.length){
      const loss=this.pressure.loss
      while(loss.taken<a.portions.length){
        const serving=a.portions[loss.taken++]
        loss.update(serving.time)
        const anchor=this.mealAt(meshes,serving.point,serving.yaw)
        if(anchor)loss.add(anchor,serving,a.species.radius)
      }
      loss.update(time)
      // The teeth mark the skin just before the fold tears away. Leave
      // any previous combat wounds in their original slots.
      const last=a.portions[a.portions.length-1],anchor=this.meals.get(last.point)
      if(anchor&&a.wounds.length<3){
        const {center,normal,down}=anchor
        const i=a.wounds.length,age=Math.max(0,time-last.time)
        this.center[i].set(center.x,center.y,center.z,1/(last.radius*1.41))
        this.normal[i].set(normal.x,normal.y,normal.z,style.bite)
        this.tangent[i].set(down.x,down.y,down.z,.832*smooth(0,.086,age))
        this.state[i].set(1-smooth(5,24,age),.38*smooth(.28,1.8,age),.283,hash(a.id,i,93))
      }
    }
  }
}
