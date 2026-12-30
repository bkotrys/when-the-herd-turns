import * as T from 'three'
import {sculpt} from './sculpt.ts'
import type {Kind} from '../sim/species.ts'

/** Small continuous surfaces follow the same bind pose, joint transforms and
 * muscle deformation as the underlying glTF. Lid closure is a per-animal morph. */
export class Surface {
  kind:Kind
  skeleton:T.Skeleton
  positions:number[]=[]
  close:number[]=[]
  open:number[]=[]
  skin:number[]=[]
  weights:number[]=[]
  uv:number[]=[]
  faces:number[]=[]
  colour:number[]=[]
  constructor(kind:Kind,skeleton:T.Skeleton){
    this.kind=kind
    this.skeleton=skeleton
  }
  joint(name:string){
    const index=this.skeleton.bones.findIndex(b=>b.name===name)
    if(index<0)throw Error('Missing joint '+name)
    return index
  }
  point(p:T.Vector3,c:T.Color,u:number,v:number,joint:number,other=0,weight=0,closed?:T.Vector3,opened?:T.Vector3){
    sculpt(p,this.kind)
    this.positions.push(p.x,p.y,p.z)
    const b=closed?sculpt(closed,this.kind):p
    this.close.push(b.x,b.y,b.z)
    const o=opened?sculpt(opened,this.kind):p
    this.open.push(o.x,o.y,o.z)
    this.skin.push(joint,other,0,0)
    this.weights.push(1-weight,weight,0,0)
    this.colour.push(c.r,c.g,c.b)
    this.uv.push(u,v)
  }
  patch(nx:number,ny:number,fn:(x:number,y:number,u:number,v:number)=>void,reverse=false){
    const offset=this.positions.length/3
    for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++){
      fn(i,j,i/nx,j/ny)
      if(!i||!j)continue
      const d=offset+i*(ny+1)+j,a=d-ny-2
      if(reverse)this.faces.push(a,d-1,a+1,d,a+1,d-1)
      else this.faces.push(a,a+1,d-1,d,d-1,a+1)
    }
  }
  build(morph=false){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.skin,4))
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(this.weights,4))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colour,3))
    g.setIndex(this.faces)
    g.computeVertexNormals()
    if(morph){
      // These small procedural patches have continuous topology and
      // absolute targets. Highlights follow the eyelid over the cornea.
      const poses=[this.close,this.open].map(points=>new T.Float32BufferAttribute(points,3))
      g.morphAttributes.position=poses
      g.morphAttributes.normal=poses.map(p=>{
        const shaped=new T.BufferGeometry().setIndex(g.index).setAttribute('position',p)
        shaped.computeVertexNormals()
        return shaped.attributes.normal
      })
    }
    return g
  }
}

export function attach(root:T.Group,base:T.SkinnedMesh,name:string,geometry:T.BufferGeometry,material:T.Material){
  const mesh=new T.SkinnedMesh(geometry,material)
  mesh.name=name
  mesh.bind(base.skeleton,base.bindMatrix)
  mesh.castShadow=mesh.receiveShadow=true
  mesh.frustumCulled=false
  const parent=base.parent??root
  parent.add(mesh)
  return mesh
}
