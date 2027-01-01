import * as T from 'three'
import {hash,smooth,TAU} from '../math.ts'
import {attach} from './anatomical-surface.ts'

// Project a dressing of enlarged keratin scales onto the outer surface in
// bind space. A strip lookup avoids testing every face for every sample.
const bin=(z:number)=>Math.floor(z*10)
function support(g:T.BufferGeometry,lateral:boolean){
  const pos=g.attributes.position
  const across=lateral?(i:number)=>pos.getY(i):(i:number)=>pos.getX(i)
  const out=lateral?(i:number)=>pos.getX(i):(i:number)=>pos.getY(i)
  const indices=g.index!.array
  const strips=new Map<number,number[]>()
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2]
    if(!lateral&&Math.max(pos.getY(a),pos.getY(b),pos.getY(c))<3)continue
    const l=bin(Math.min(pos.getZ(a),pos.getZ(b),pos.getZ(c)))
    const h=bin(Math.max(pos.getZ(a),pos.getZ(b),pos.getZ(c)))
    for(let k=l;k<=h;k++){
      const s=strips.get(k)??[]
      s.push(i)
      strips.set(k,s)
    }
  }
  return (x:number,z:number,side:number)=>{
    let y=lateral?.108:2.98
    let at=-1,wa=0,wb=0
    for(const i of strips.get(bin(z))??[]){
      const a=indices[i],b=indices[i+1],c=indices[i+2]
      const x0=across(c),z0=pos.getZ(c)
      const ax=across(a)-x0,az=pos.getZ(a)-z0
      const bx=across(b)-x0,bz=pos.getZ(b)-z0
      const det=ax*bz-az*bx
      if(Math.abs(det)<1e-10)continue
      const u=((x-x0)*bz-(z-z0)*bx)/det
      if(u<0||u>1)continue
      const v=((z-z0)*ax-(x-x0)*az)/det
      if(v<0||u+v>1)continue
      const h=(out(a)*u+out(b)*v+out(c)*(1-u-v))*side
      if(h>y){at=i;y=h;wa=u;wb=v}
    }
    if(at<0)return
    const ids=[indices[at],indices[at+1],indices[at+2]],w=[wa,wb,1-wa-wb]
    const axis=new T.Vector3(),n=new T.Vector3()
    for(let i=0;i<3;i++)axis.addScaledVector(n.fromBufferAttribute(g.attributes.normal,ids[i]),w[i])
    if((lateral?axis.x*side:axis.y)<.34)return
    const p=lateral?new T.Vector3(side*y,x,z):new T.Vector3(x,y,z)
    return {p,ids,w,axis:axis.normalize()}
  }
}

const cache=new WeakMap<T.BufferGeometry,T.BufferGeometry>()
function prepare(g:T.BufferGeometry,lateral:boolean){
  const posed=cache.get(g)
  if(posed)return posed
  const project=support(g,lateral)
  type Point=NonNullable<ReturnType<typeof project>>
  const {skinIndex,skinWeight,skinBase,tissue}=g.attributes
  const rest=g.morphAttributes.position??[]
  const morph=rest.map(()=>[] as number[])
  const normals=rest.map(()=>[] as number[])
  const idx:number[]=[],weights:number[]=[],verts:number[]=[],faces:number[]=[]
  const colour:number[]=[],depth:number[]=[],uv:number[]=[],skin:number[]=[]
  const joints=new Map<number,number>()
  const influence=(q:Point,dy:number,id:number,wear:number)=>{
    const {w,ids,p,axis}=q
    p.addScaledVector(axis,dy)
    verts.push(p.x,p.y,p.z)
    skin.push(axis.x,axis.y,axis.z)
    // Separate UV interval selects the matte base and worn shield apex.
    uv.push(-2-id,wear)
    const value=(a:T.BufferAttribute|T.InterleavedBufferAttribute,k:number)=>
      w[0]*a.getComponent(ids[0],k)+w[1]*a.getComponent(ids[1],k)+w[2]*a.getComponent(ids[2],k)
    for(let i=0;i<3;i++)colour.push(skinBase?value(skinBase,i):.284)
    colour.push(0)
    depth.push(tissue?value(tissue,0):.96,(tissue?value(tissue,1):1)*(.93+.07*wear))
    joints.clear()
    // Copy muscle displacement as well as the four leading bone weights.
    for(let j=0;j<3;j++)for(let k=0;k<4;k++){
      const b=skinIndex.getComponent(ids[j],k)
      const f=skinWeight.getComponent(ids[j],k)*w[j]
      if(f>0)joints.set(b,(joints.get(b)??0)+f)
    }
    const leading=Array.from(joints).sort((a,b)=>b[1]-a[1]).slice(0,4)
    const sum=leading.reduce((s,j)=>s+j[1],0)
    for(let k=0;k<4;k++){
      idx.push(leading[k]?.[0]??0)
      weights.push((leading[k]?.[1]??0)/sum)
    }
    for(let j=0;j<rest.length;j++)for(let k=0;k<3;k++){
      morph[j].push(value(rest[j],k))
      normals[j].push(value(g.morphAttributes.normal![j],k))
    }
  }
  const rings=[[.0,1.],[.44,.71],[.79,.206],[1.,-.411]]
  const steps=9
  function scale(x:number,z:number,rx:number,rz:number,h:number,id:number,slope:number,sign=1){
    const points:Point[]=[]
    const phase=id*TAU
    for(const [radius,height] of rings){
      for(let j=0;j<(radius?steps:1);j++){
        const a=TAU*j/steps
        const pinch=1+.09*Math.sin(3*a+phase)+.055*Math.cos(4*a+phase*2)
        const side=radius*Math.cos(a)*rx*pinch
        const along=radius*Math.sin(a)*rz*pinch
        const q=project(x+side+along*slope,z+along-height*rz*.263,sign)
        if(!q)return
        if(lateral&&points.length&&points[0].axis.dot(q.axis)<.689)return
        points.push(q)
      }
    }
    const start=verts.length/3
    for(let i=0;i<points.length;i++){
      const ring=Math.ceil(i/steps)
      const f=rings[ring][1]
      influence(points[i],h*f,id,Math.max(f,0))
      if(!i)continue
      const v=start+i,next=i%steps?v+1:v-steps+1
      if(ring===1)faces.push(start,next,v)
      else faces.push(v-steps,next,v,v-steps,next-steps,next)
    }
  }
  if(lateral){
    // Lobed scales sit on the orbital rim, not the mobile eyelids.
    // Project every vertex so both sides fit even on a flexing cheek.
    for(const side of [-1,1]){
      for(let j=0;j<20;j++){
        const a=j*TAU/20
        const id=hash(j,side,313)
        const brow=Math.max(0,Math.sin(a))
        const z=2.855+.141*Math.cos(a)
        const y=2.44+.096*Math.sin(a)-.13*(z-2.855)
        const r=.015+.009*id+.006*brow
        scale(y,z,-side*r*.93,r*1.14,(.009+.011*brow)*(.71+.45*id),id,-.2,side)
      }
      for(let row=0;row<3;row++){
        for(let i=0;i<14;i++){
          const id=hash(87+i,side,row)
          if(id<.147)continue
          const z=2.649+.056*i+.026*row+.019*(id-.5)
          const y=2.257+.045*row-.256*(z-2.75)+.023*id
          if(Math.hypot(y-2.44,z-2.856)<.138||y<2.133)continue
          const r=.018+.009*id
          scale(y,z,-side*r*.84,r*1.272,.007+.009*hash(i,side,831+row),id,-.271,side)
        }
      }
    }
  }else for(const row of [0,1,-1,2,-2]){
    const side=Math.abs(row)
    for(let i=0,z=-6.93;z<2.969;i++){
      const size=.41+.59*smooth(-6.87,-1.47,z)
      const nape=smooth(.793,2.28,z)
      const interval=size*(.142+.068*hash(i,row,69))*(1+.25*side)
      z+=interval
      const end=1-.63*smooth(2.42,3.019,z)
      const id=hash(i,row,314),rnd=hash(i,row,829)
      if(id<.062+side*side*.088)continue
      const sweep=(.016*Math.sin(7.36*z)+.011*Math.sin(3.43*z-.7))*size
      const taper=.219+.781*smooth(-6.57,-1.16,z)
      const stagger=(.152+.051*Math.sin(z*1.04)+.043*rnd)*taper
      const x=row*stagger+sweep+(.041+.117*side)*(rnd-.5)*size
      const width=size*end*(.034+.058*rnd)*(1-.15*side)
      const rise=size*end*(.012+.019*hash(i,row,968)+.014*nape)*(1-.233*side)
      scale(x,z,width,(.31+.337*rnd)*interval*end*(1-.19*side),rise,id,.56*(hash(i,row,679)-.5))
    }
  }
  const out=new T.BufferGeometry()
  out.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  out.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  out.setAttribute('skinIndex',new T.Uint16BufferAttribute(idx,4))
  out.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  out.setAttribute('skinBase',new T.Float32BufferAttribute(colour,4))
  out.setAttribute('tissue',new T.Float32BufferAttribute(depth,2))
  out.setIndex(faces)
  out.computeVertexNormals()
  // Ease the perimeter back into the underlying smooth body. Computing
  // normals from the cap alone would give a steep, dark wall at the join.
  const n=out.attributes.normal,t=new T.Vector3(),a=new T.Vector3()
  for(let i=0;i<n.count;i++){
    const r=uv[2*i+1]
    t.fromBufferAttribute(n,i).lerp(a.fromArray(skin,i*3),.87*(1-smooth(.021,.491,r))).normalize()
    n.setXYZ(i,t.x,t.y,t.z)
  }
  out.morphTargetsRelative=true
  if(rest.length){
    out.morphAttributes.position=morph.map(v=>new T.Float32BufferAttribute(v,3))
    out.morphAttributes.normal=normals.map(v=>new T.Float32BufferAttribute(v,3))
  }
  cache.set(g,out)
  return out
}

export function scutes(root:T.Group,base:T.SkinnedMesh,lateral=false){
  const m=attach(root,base,lateral?'Orbital scales':'Dorsal scales',prepare(base.geometry,lateral),base.material as T.Material)
  m.morphTargetInfluences=base.morphTargetInfluences
  return m
}
