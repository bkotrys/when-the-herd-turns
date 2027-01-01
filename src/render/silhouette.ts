import * as T from 'three'
import type { Animal } from '../sim/animal.ts'
import type { Model } from '../skeleton.ts'

type Range={start:number;count:number}
type Shape={geometry:T.BufferGeometry;levels:Range[]}
const prepared=new WeakMap<T.BufferGeometry,Shape>()

// WebGL packs all muscle, breath and wing corrections into a texture
// per geometry. A separate geometry per tier triples this data and can
// stall the very first turn towards a distant herd. Pack only the three
// index lists together. Leave the source untouched for juvenile sculpts.
function pack(source:T.BufferGeometry,subsets:T.BufferAttribute[]):Shape{
  const geometry=new T.BufferGeometry()
  for(const [k,v] of Object.entries(source.attributes))geometry.setAttribute(k,v)
  geometry.morphAttributes=source.morphAttributes
  geometry.morphTargetsRelative=source.morphTargetsRelative
  const indices=[source.index!,...subsets]
  const ArrayType=source.attributes.position.count>=65535?Uint32Array:Uint16Array
  const packed=new ArrayType(indices.reduce((total,a)=>total+a.count,0))
  let start=0
  const levels=indices.map(index=>{
    const span={start,count:index.count}
    packed.set(index.array,start)
    start+=index.count
    return span
  })
  geometry.setIndex(new T.BufferAttribute(packed,1))
  geometry.setDrawRange(0,levels[0].count)
  return {geometry,levels}
}

export class Silhouette {
  parts:{mesh:T.SkinnedMesh;levels:Range[]}[]=[]
  eyes:T.SkinnedMesh[]=[]
  tier=0
  span:number
  constructor(model:Model,meshes:Map<string,T.SkinnedMesh>,a:Animal){
    const s=a.species
    this.span=Math.max(s.height,(s.muzzle+s.tail)*.39,a.kind==='ptera'?3.26:0)
    if(!model.levels)return
    for(const [name,mesh] of meshes){
      if(name.startsWith('Eye'))this.eyes.push(mesh)
      const ids:number[]|undefined=mesh.userData.silhouettes
      if(!ids)continue
      const g=mesh.geometry
      let shape=prepared.get(g)
      if(!shape){
        shape=pack(g,ids.map(id=>model.levels!.get(id)!))
        prepared.set(g,shape)
      }
      const {geometry,levels}=shape
      mesh.geometry=geometry
      // The same mesh data may be used by a nearby and a distant animal
      // in a single pass. Select per draw, restoring full detail for
      // off-camera bites and posed-skin queries between passes.
      mesh.onBeforeShadow=mesh.onBeforeRender=()=>{
        const span=levels[this.tier]
        geometry.setDrawRange(span.start,span.count)
      }
      mesh.onAfterShadow=mesh.onAfterRender=()=>geometry.setDrawRange(0,levels[0].count)
      this.parts.push({mesh,levels})
    }
  }
  update(d:number,scale:number){
    const extent=d/Math.max(.4,this.span*scale)
    const tier=extent<(this.tier===0?8.2:7.1)?0:extent<(this.tier===2?16.8:19.1)?1:2
    if(tier===this.tier)return
    this.tier=tier
    for(const eye of this.eyes)eye.visible=tier<2
  }
}
