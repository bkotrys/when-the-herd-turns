import {Vector3,Box3} from 'three'
import {readRig} from './measure-rigs.mjs'

/** Geometric connected components with coincident texture seams welded.
 * Use the original rig only to measure mouth edges, limb cross sections, etc. */
export function islands(g){
  const pos=g.attributes.position
  const parent=Int32Array.from({length:pos.count},(_,i)=>i)
  const root=i=>{
    while(parent[i]!==i)i=parent[i]=parent[parent[i]]
    return i
  }
  const unite=(a,b)=>{parent[root(a)]=root(b)}
  const byPosition=new Map()
  const v=new Vector3()
  for(let i=0;i<pos.count;i++){
    const p=v.fromBufferAttribute(pos,i)
    const key=[p.x,p.y,p.z].map(c=>Math.round(c*1e5)).join(',')
    if(byPosition.has(key))unite(i,byPosition.get(key))
    else byPosition.set(key,i)
  }
  for(let i=0;i<g.index.count;i+=3){
    unite(g.index.getX(i),g.index.getX(i+1))
    unite(g.index.getX(i),g.index.getX(i+2))
  }
  const groups=new Map()
  for(let i=0;i<pos.count;i++){
    const k=root(i)
    if(!groups.has(k))groups.set(k,{indices:[],box:new Box3()})
    const part=groups.get(k)
    part.indices.push(i)
    part.box.expandByPoint(v.fromBufferAttribute(pos,i))
  }
  return [...groups.values()].sort((a,b)=>b.indices.length-a.indices.length)
}

if(process.argv[1]?.endsWith('/islands.mjs')){
  for(const name of process.argv.slice(2)){
    const model=await readRig(name)
    for(const n of ['Head_1','Body']){
      const mesh=model.scene.getObjectByName(n)
      const parts=islands(mesh.geometry)
      console.log(name,n,parts.length)
      for(const {box,indices} of parts.slice(0,18)){
        const bounds=[...box.min.toArray(),...box.max.toArray()].map(c=>c.toFixed(3))
        console.log(indices.length,indices[0],...bounds)
      }
    }
  }
}
