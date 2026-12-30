import * as T from 'three'
import type { Animal } from '../sim/animal.ts'
import type { Model } from '../skeleton.ts'

const prepared=new WeakMap<T.BufferGeometry,T.BufferGeometry[]>()

function subset(original:T.BufferGeometry,indices:T.BufferAttribute){
  const g=new T.BufferGeometry()
  // Only indices change. Both levels share the bind geometry and the
  // same corrective shapes (including the wing camber during a turn).
  for(const [k,v] of Object.entries(original.attributes))g.setAttribute(k,v)
  g.morphAttributes=original.morphAttributes
  g.morphTargetsRelative=original.morphTargetsRelative
  g.setIndex(indices)
  return g
}

export class Silhouette {
  parts:{mesh:T.SkinnedMesh;levels:T.BufferGeometry[]}[]=[]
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
      let levels=prepared.get(g)
      if(!levels){
        levels=[g,...ids.map(id=>subset(g,model.levels!.get(id)!))]
        prepared.set(g,levels)
      }
      this.parts.push({mesh,levels})
    }
  }
  update(d:number,scale:number){
    const extent=d/Math.max(.4,this.span*scale)
    const tier=extent<(this.tier===0?8.2:7.1)?0:extent<(this.tier===2?16.8:19.1)?1:2
    if(tier===this.tier)return
    this.tier=tier
    for(const part of this.parts)part.mesh.geometry=part.levels[tier]
    for(const eye of this.eyes)eye.visible=tier<2
  }
}
