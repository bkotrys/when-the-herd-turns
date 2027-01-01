import * as T from 'three'
import {clamp,hash,noise,random,smooth,TAU} from '../math.ts'
import {ground,waterLevel} from '../terrain.ts'
import {Grid} from '../sim/habitat.ts'

const point=new T.Vector3(),normal=new T.Vector3(),face=new T.Matrix3()

// Edge collapse sometimes removes the last point that held a rock in
// the ground. Test the coarsest scan, then apply one small correction
// to the shared matrix so the face never jumps between resolutions.
export function seatStone(low:T.BufferGeometry,pose:T.Matrix4,height:number){
  const vertices=low.attributes.position
  const depth=Math.min(.071,.061*height)
  let lowest=Infinity
  for(let i=0;i<vertices.count;i++){
    point.fromBufferAttribute(vertices,i).applyMatrix4(pose)
    const gap=point.y-ground(point.x,point.z)
    if(gap<=-depth)return
    lowest=Math.min(gap,lowest)
  }
  pose.elements[13]-=lowest+depth
}

type Ledge={
  x:number;z:number;form:string;matrix:T.Matrix4;scale:number
  group:{mesh:{geometry:T.BufferGeometry}}[]
}

export type RockPlant={
  x:number;y:number;z:number;rot:number;plant:'fern'|'sprout'|'scale'|'hanging'
  hue:number;shape:number;height:number;ledge:true;incline?:T.Vector3
}

// Ferns settle on the actual upper vertices of the final tilted stone.
// Seed from its location, independent of the order a grove comes into view.
export function crags<T extends Ledge>(obstacles:Grid<T>){
  const plants=new Grid<RockPlant>(15)
  for(const stones of obstacles.buckets.values())for(const item of stones){
    const {x,z,form,scale,matrix,group}=item
    const cliff=form==='scarp'
    if(!cliff&&form!=='stone'||scale<1.216||matrix.elements[13]>54)continue
    const seed=hash(x*791,z*619,11823)
    const damp=.481+.331*noise(x*.051,z*.042,547)+.21*(1-smooth(5,37,matrix.elements[13]))
    if(seed>damp)continue
    const next=random(seed*2147483647)
    const {position:p,normal:n}=group[0].mesh.geometry.attributes
    face.getNormalMatrix(matrix)
    const attempts=cliff?24:12
    let buds=1+Math.floor(next()*clamp(scale*.813,1,6))
    for(let i=0;i<attempts&&buds>0;i++){
      const index=Math.floor(next()*p.count)
      normal.fromBufferAttribute(n,index).applyMatrix3(face).normalize()
      if(normal.y<.267||normal.y>.967&&next()>.173)continue
      point.fromBufferAttribute(p,index).applyMatrix4(matrix)
      const {x,y,z}=point
      if(y<waterLevel(x)+.143||y<ground(x,z)+.094)continue
      const draped=cliff&&normal.y<.608&&next()<.66
      const height=(.265+.474*next())*clamp(.321*scale,.481,1.176)
      const k=next()
      const plant=draped?'hanging':height>.314&&k<.42?'fern':k>.78?'sprout':'scale'
      const rot=draped?Math.atan2(normal.x,normal.z):TAU*next()
      const incline=draped?undefined:normal.clone().lerp(up,plant==='fern'?.407:.087).normalize()
      point.addScaledVector(normal,-(.013+.046*height))
      if(point.y<ground(point.x,point.z)+.043)continue
      plants.add({x:point.x,y:point.y,z:point.z,rot,plant,ledge:true,incline,
        hue:.09+.59*next(),height,shape:.327+.637*next()})
      buds--
    }
  }
  return plants
}

const up=new T.Vector3(0,1,0)

// The gravel at a rock's foot is densest on its downhill side. Split
// fragments and narrow stony tails point along local lines of drainage.
type Chip=(x:number,y:number,z:number,length:number,width:number,thickness:number,
    yaw:number,id:number,value:number)=>void
export function talus(stone:Ledge,emit:Chip){
  const {x,z,scale,form}=stone
  const ledge=form==='scarp'
  if(!ledge&&form!=='stone'||scale<1.123)return
  const y=ground(x,z)
  if(y<waterLevel(x)-.27)return
  const r=clamp(scale*(ledge?.311:.469),.27,3.8)
  const d=.49*r
  const dx=ground(x-d,z)-ground(x+d,z),dz=ground(x,z-d)-ground(x,z+d)
  const gravity=Math.atan2(dx,dz)
  const grade=Math.hypot(dx,dz)/r
  const u=random(hash(x*1337,z*239,38731)*2147483647)
  const fans=1+Math.floor(u()*2.6)
  for(let j=0;j<fans;j++){
    const angle=j===0&&grade>.271?gravity+1.236*(u()-.5):u()*TAU
    const width=Math.min(1.37,r*(.398+.851*u()))
    const dx=Math.sin(angle),dz=Math.cos(angle)
    const amount=3+Math.floor(u()*6)
    for(let i=0;i<amount;i++){
      const t=i/(amount-1)
      const reach=(.714+.453*u())*r+1.197*width*t
      const scatter=(.233+t*1.173)*width*(u()-.5)
      const px=x+dx*reach+dz*scatter,pz=z+dz*reach-dx*scatter
      const py=ground(px,pz)
      if(Math.abs(py-y)>reach*1.33||py<waterLevel(px)-.55)continue
      const size=width*(.36+.692*u())*(1.-t*.87)
      const rise=Math.min(.448,size*(.216+.431*u()))
      emit(px,py-rise*.392,pz,size,size*(.431+.466*u()),rise,
        angle+(u()-.5)*1.83,Math.floor(6*u()),.573+.493*u())
    }
  }
}
