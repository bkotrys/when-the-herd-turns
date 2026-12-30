import * as T from 'three'
import { clamp, random, TAU } from '../math.ts'
import type { Habitat } from '../sim/habitat.ts'
import { V, type Vec } from './botany.ts'

/** Individual cooling joints. A ring consists of a broken polygon with
 * chipped bevels. Successive beds step sideways at a fracture. */
export function columns(habitat:Habitat,material:T.Material){
  const vertices:number[]=[],field:number[]=[],normals:number[]=[]
  const n=V(),edge=V()
  for(const column of habitat.obstacles){
    if(!column.basalt)continue
    const {x,z,y,yaw,r,height,seed}=column
    const u=random(seed)
    const points=5+Math.floor(u()*3)
    const angular=TAU/points
    const edges=Array.from({length:points},(_,i)=>{
      const angle=yaw+angular*(i+.22*u())
      const radius=r*(.912+u()*.225)
      return V(Math.sin(angle)*radius,(u()-.5)*r*.421,Math.cos(angle)*radius)
    })
    const pigment=.62+u()*.377
    const emit=(a:Vec,b:Vec,c:Vec,light:number)=>{
      n.subVectors(b,a).cross(edge.subVectors(c,a))
      if(n.lengthSq()<1e-8)return
      n.normalize()
      for(const p of [a,b,c]){
        vertices.push(p.x,p.y,p.z)
        normals.push(n.x,n.y,n.z)
        field.push(.64,0,light,pigment)
      }
    }
    const skew=(u()-.5)*.323,dip=(u()-.5)*.427
    const ring=(level:number,size:number,breakX:number,breakZ:number)=>{
      const t=level/height
      return edges.map(p=>{
        const taper=size*(.95+.081*u())
        return V(x+p.x*taper+(.5-t)*skew+breakX,y+level+p.y+.14*p.x+dip*p.z,z+p.z*taper+breakZ)
      })
    }
    let previous=ring(0,1.12,0,0)
    const add=(level:number,size:number,x:number,z:number,brightness:number)=>{
      const row=ring(level,size,x,z)
      for(let j=0;j<points;j++){
        const next=(j+1)%points
        emit(previous[j],previous[next],row[j],brightness)
        emit(row[j],previous[next],row[next],brightness)
      }
      previous=row
    }
    let dx=0,dz=0
    for(let d=.916+u()*3.137;d<height-.837;d+=1.17+u()*3.87){
      const size=1.073-.093*d/height
      add(d-.091,size,dx,dz,.761)
      add(d-.018,size*.874,dx,dz,.321)
      dx=(u()-.5)*.276
      dz=(u()-.5)*.276
      add(d+.086,size*.973,dx,dz,.516)
    }
    const step=clamp(height*.18,.086,r*.393)
    add(height-step,.966,dx,dz,.827)
    add(height,.741+u()*.169,dx,dz,.953)
    const tip=V(x+dx,y+height+.026,z+dz)
    for(let i=0;i<points;i++)emit(previous[i],previous[(i+1)%points],tip,.907)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geo.setAttribute('bed',new T.Float32BufferAttribute(field,4))
  const cliff=new T.Mesh(geo,material)
  cliff.name='Split basalt'
  cliff.receiveShadow=cliff.castShadow=true
  return cliff
}
