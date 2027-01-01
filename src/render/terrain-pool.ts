import * as T from 'three'
import {linkParent} from './terrain-morph.ts'
import type {Patch} from './landform.ts'

const indexCache=new Map<number,Uint16Array>()

export function patch(n:number,bed:Patch,streamed:boolean){
  const pos=new T.BufferAttribute(bed.pos,3)
  const normal=new T.BufferAttribute(bed.normal,3)
  const data=new T.BufferAttribute(bed.data,4)
  const l=n+1,rows=l*l
  let index=indexCache.get(n)
  if(!index){
    const indices:number[]=[]
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const k=j*l+i
      indices.push(k,k+l,k+1,k+1,k+l,k+l+1)
    }
    for(let i=0;i<n;i++){
      const rim=[i,i*l+n,rows-1-i,(n-i)*l],d=[1,l,-1,-l]
      for(let edge=0;edge<4;edge++){
        const a=rim[edge],b=a+d[edge],c=rows+edge*l+i
        indices.push(a,b,c,c,b,c+1)
      }
    }
    index=new Uint16Array(indices)
    indexCache.set(n,index)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',pos)
  g.setAttribute('normal',normal)
  g.setAttribute('bed',data)
  // Share the CPU storage. Each GPU binding must survive the disposal of
  // an unrelated neighbour that happens to have the same subdivision.
  g.setIndex(new T.BufferAttribute(index,1))
  linkParent(g,bed.parent)
  if(streamed){
    for(const a of [pos,normal,data])a.setUsage(T.DynamicDrawUsage)
    const slope=g.getAttribute('parentSlope')
    if(slope instanceof T.InterleavedBufferAttribute)slope.data.setUsage(T.DynamicDrawUsage)
  }
  g.computeBoundingSphere()
  return g
}

// A level has fixed array types, strides, counts and topology. Retain the
// WebGL buffers and bindings. Point the attributes at the worker's new
// arrays without a copy. Both parent attributes share one upload.
function refill(g:T.BufferGeometry,bed:Patch){
  const pos=g.getAttribute('position') as T.BufferAttribute
  const normal=g.getAttribute('normal') as T.BufferAttribute
  const data=g.getAttribute('bed') as T.BufferAttribute
  pos.array=bed.pos
  normal.array=bed.normal
  data.array=bed.data
  pos.needsUpdate=normal.needsUpdate=data.needsUpdate=true
  if(bed.parent){
    const slope=g.getAttribute('parentSlope') as T.InterleavedBufferAttribute
    slope.data.array=bed.parent
    slope.data.needsUpdate=true
  }
  g.computeBoundingSphere()
}

/** Idle tiles only. Preserve an exact tile if the observer turns back.
 * Otherwise recycle the oldest idle allocation of the requested size.
 * The four queues are capped at under 10 MiB of inactive vertex and
 * index data even after long flights or repeated species changes. */
export class TerrainPool {
  private bins=new Map<number,Map<object,T.BufferGeometry>>()
  has=(key:object,steps:number)=>this.bins.get(steps)?.has(key)??false
  give(key:object,steps:number,geometry:T.BufferGeometry){
    let bin=this.bins.get(steps)
    if(!bin)this.bins.set(steps,bin=new Map())
    const capacity=steps===96?6:steps===48?14:steps===24?22:32
    if(bin.size>=capacity){
      const oldest=bin.keys().next().value!
      bin.get(oldest)!.dispose()
      bin.delete(oldest)
    }
    bin.set(key,geometry)
  }
  take(key:object,steps:number,generate:()=>Patch){
    const bin=this.bins.get(steps)
    if(!bin?.size)return patch(steps,generate(),true)
    const source=bin.has(key)?key:bin.keys().next().value!
    const geometry=bin.get(source)!
    bin.delete(source)
    if(source!==key)refill(geometry,generate())
    return geometry
  }
  clear(){
    for(const bin of this.bins.values())for(const geometry of bin.values())geometry.dispose()
    this.bins.clear()
  }
}
