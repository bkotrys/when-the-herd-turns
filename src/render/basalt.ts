import * as T from 'three'
import { clamp, random, TAU } from '../math.ts'
import type { RockPlant } from './scree.ts'
import {ground,waterLevel} from '../terrain.ts'
import type { Habitat } from '../sim/habitat.ts'
import { V, type Vec } from './botany.ts'

/** Individual cooling joints. A ring consists of a broken polygon with
 * chipped bevels. Successive beds step sideways at a fracture. */
export function columns(habitat:Habitat,material:T.Material,gardens:RockPlant[]=[]){
  const vertices:number[]=[],field:number[]=[],normals:number[]=[]
  const n=V(),edge=V()
  for(const column of habitat.obstacles){
    if(!column.basalt)continue
    const {x,z,y,yaw,r,height,seed}=column
    const u=random(seed),weather=random(seed+17648)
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
        normals.push(Math.round(n.x*32767),Math.round(n.y*32767),Math.round(n.z*32767))
        field.push(163,0,Math.round(light*255),Math.round(pigment*255))
      }
    }
    const skew=(u()-.5)*.323,dip=(u()-.5)*.427
    // The local bed dips through the entire rock. Preserve the same
    // cut on both sides of each broken joint.
    const fault=new Float32Array(points)
    const ring=(level:number,size:number,breakX:number,breakZ:number)=>{
      const t=level/height
      return edges.map((p,j)=>{
        const taper=size*(.95+.081*u())
        return V(x+p.x*taper+(.5-t)*skew+breakX,y+level+p.y+.14*p.x+dip*p.z+fault[j],z+p.z*taper+breakZ)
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
    // Colonise vertices where cooling joints actually open out into
    // the valley. Reject fissures enclosed by another basalt column.
    const spores=random(seed+4039)
    const colonise=()=>{
      if(spores()>.821)return
      const root=previous[Math.floor(spores()*points)]
      if(root.y<Math.max(ground(root.x,root.z)+.317,waterLevel(root.x)+.62))return
      if(root.x< -204&&root.z> -3.08&&root.z<17.5&&root.y<28.94)return
      const angle=Math.atan2(root.x-x,root.z-z)
      const nx=Math.sin(angle),nz=Math.cos(angle)
      const px=root.x+.23*nx,pz=root.z+.23*nz
      if(root.y<=ground(px,pz)+.12)return
      const enclosed=habitat.solid.near(px,pz,2.1,other=>other!==column&&other.basalt&&
        root.y<other.y+other.height+.03&&Math.hypot(px-other.x,pz-other.z)<other.r*1.092)
      if(enclosed)return
      const length=.604+spores()*.863
      gardens.push({
        x:root.x-.033*nx,z:root.z-.033*nz,y:root.y-.008,rot:angle,
        height:length,shape:.31+spores()*.68,hue:.128+.633*spores(),
        plant:spores()<.648?'hanging':'fern',ledge:true
      })
    }
    let dx=0,dz=0
    for(let d=.916+u()*3.137;d<height-.837;d+=1.17+u()*3.87){
      const size=1.073-.093*d/height
      for(let j=0;j<points;j++)fault[j]=(weather()-.5)*.352*r
      add(d-.091,size,dx,dz,.761)
      colonise()
      add(d-.018,size*(.723+.18*weather()),dx,dz,.321)
      dx=(u()-.5)*.276
      dz=(u()-.5)*.276
      add(d+.086,size*.973,dx,dz,.516)
    }
    fault.fill(0)
    const step=clamp(height*.18,.086,r*.393)
    add(height-step,.966,dx,dz,.827)
    add(height,.741+u()*.169,dx,dz,.953)
    const tip=V(x+dx,y+height+.026,z+dz)
    for(let i=0;i<points;i++)emit(previous[i],previous[(i+1)%points],tip,.907)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  // Keep the seams and plant attachments at world precision. Facet
  // normals and material weights are bounded and can be normalised on read.
  geo.setAttribute('normal',new T.Int16BufferAttribute(normals,3,true))
  geo.setAttribute('bed',new T.Uint8BufferAttribute(field,4,true))
  const cliff=new T.Mesh(geo,material)
  cliff.name='Split basalt'
  cliff.receiveShadow=cliff.castShadow=true
  return cliff
}
