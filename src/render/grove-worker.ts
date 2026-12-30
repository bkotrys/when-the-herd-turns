import type {BufferGeometry} from 'three'
import {tree,type Form} from './trees.ts'

export type Timber={
  streams:{name:string;array:Float32Array;size:number}[]
  index:Uint16Array|Uint32Array
}
export type Canopy={wood:Timber;green:Timber}[][]
export type Plan={form:Form;seed:number}[]

// The worker only builds the shared meshes. Their placement and identity
// remain in the habitat that handles navigation, sight lines and browsing.
self.onmessage=({data}:MessageEvent<Plan>)=>{
  const buffers:Transferable[]=[]
  function send(g:BufferGeometry):Timber{
    const index=g.index!.array as Uint16Array|Uint32Array
    buffers.push(index.buffer)
    const streams=Object.entries(g.attributes).map(([name,value])=>{
      const array=value.array as Float32Array
      buffers.push(array.buffer)
      return {name,array,size:value.itemSize}
    })
    return {streams,index}
  }
  const groups:Canopy=data.map(({form,seed})=>([0,1,2] as const).map(tier=>{
    const {wood,green}=tree(form,seed,tier)
    return {wood:send(wood),green:send(green)}
  }))
  self.postMessage(groups,{transfer:buffers})
}
