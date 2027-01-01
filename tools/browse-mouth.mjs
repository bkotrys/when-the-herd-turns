import {make} from './gait.mjs'
import {Vector3,Matrix4} from 'three'
import assert from 'node:assert/strict'

// Project the skinned jaw, tongue and enamel in the frame of the skull.
// A lip that looks fine from one side may expose the rear teeth when the
// branch is pulled across the beak, or let the tongue through the chin.
const rig=await make('brachio'),a=rig.animal
const head=rig.meshes.get('Head_1'),bone=rig.bones.get('Head')
const rest=head.skeleton.boneInverses[head.skeleton.bones.indexOf(bone)].clone().invert()
const views=[head,rig.face].map(mesh=>{
  const g=mesh.geometry
  const posed=Array.from({length:g.attributes.position.count},()=>new Vector3())
  return {mesh,posed,projected:posed.map(()=>new Vector3()),indices:g.index.array,uv:g.attributes.uv}
})
const width=648,height=384,rate=345
const depth=new Float32Array(width*height),surface=new Uint8Array(width*height)
const center=new Vector3(0,11.02,6.476)
function pose(){
  const local=new Matrix4().copy(bone.matrixWorld).invert().premultiply(rest)
  for(const {mesh,posed} of views){
    const tr=new Matrix4().multiplyMatrices(local,mesh.matrixWorld)
    for(let i=0;i<posed.length;i++)mesh.getVertexPosition(i,posed[i]).applyMatrix4(tr).sub(center)
  }
}
function coverage(yaw,pitch){
  const right=new Vector3(-Math.sin(yaw),0,Math.cos(yaw))
  const forward=new Vector3(Math.cos(yaw)*Math.cos(pitch),Math.sin(pitch),Math.sin(yaw)*Math.cos(pitch))
  const up=new Vector3().crossVectors(right,forward)
  surface.fill(0)
  depth.fill(-Infinity)
  for(const {mesh,posed,projected,indices,uv} of views){
    for(let i=0;i<posed.length;i++){
      const v=posed[i]
      projected[i].set(width/2+rate*right.dot(v),height/2+rate*up.dot(v),forward.dot(v))
    }
    for(let i=0;i<indices.length;i+=3){
      const a=projected[indices[i]],b=projected[indices[i+1]],c=projected[indices[i+2]]
      const x0=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x))),x1=Math.min(width-1,Math.floor(Math.max(a.x,b.x,c.x)))
      const y0=Math.max(0,Math.ceil(Math.min(a.y,b.y,c.y))),y1=Math.min(height-1,Math.floor(Math.max(a.y,b.y,c.y)))
      if(x1<x0||y1<y0)continue
      const bx=b.x-a.x,by=b.y-a.y,cx=c.x-a.x,cy=c.y-a.y,det=bx*cy-by*cx
      if(Math.abs(det)<.01)continue
      const patch=mesh===head?0:uv.getX(indices[i])
      const id=patch>1.5?1:patch< -4.5?2:0
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const s=((x-a.x)*cy-(y-a.y)*cx)/det,t=((y-a.y)*bx-(x-a.x)*by)/det
        if(s<0||t<0||s+t>1)continue
        const z=a.z+s*(b.z-a.z)+t*(c.z-a.z),k=x+y*width
        if(z>depth[k]){depth[k]=z;surface[k]=id}
      }
    }
  }
  let enamel=0,tongue=0
  for(const part of surface){
    if(part===1)enamel++
    if(part===2)tongue++
  }
  return {enamel,tongue}
}
let closed=0,open=0,leak=0,chin=0
for(let i=0;i<38;i++){
  const t=i/38
  if(i===1){
    a.do('eat',1)
    a.goal={x:0,y:9.12,z:7.214}
  }
  a.elapsed=t
  rig.update(t)
  pose()
  const angle=rig.bones.get('Jaw').rotation.x
  for(const view of [coverage(0,0),coverage(.92,.13),coverage(Math.PI,0),coverage(Math.PI-.92,.13)]){
    if(angle<-.174){
      closed++
      leak=Math.max(leak,view.enamel+view.tongue)
    }
    if(angle>.028){
      open++
      assert.ok(view.enamel>500&&view.tongue>500)
    }
  }
  chin=Math.max(chin,coverage(1.53,-1.34).tongue)
}
console.log({closed,open,leak,chin})
assert.ok(closed>60&&open>=8)
assert.ok(leak<=3&&chin===0)
