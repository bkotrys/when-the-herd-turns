import type {BufferGeometry} from 'three'
import {crownLight} from './crown-light.ts'
import {tree,type Form} from './trees.ts'
import {rootBed,type Root} from './root-bed.ts'

export type Timber={
  streams:{name:string;array:Float32Array;size:number}[]
  index:Uint16Array|Uint32Array
}
export type Canopy={wood:Timber;green:Timber}[][]
export type Plan={form:Form;seed:number}[]

export type Grove={groups:Canopy;field:Uint8Array;lowest:Float32Array}

// The visual roots use the navigation surface. Tree identity and the
// collision shapes stay in the habitat through growth and browsing.
self.onmessage=({data}:MessageEvent<{plans:Plan;roots:Root[]}>)=>{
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
  const groups:Canopy=data.plans.map(({form,seed})=>{
    const levels=([0,1,2] as const).map(tier=>tree(form,seed,tier))
    crownLight(levels.map(({green})=>green))
    return levels.map(({wood,green})=>({wood:send(wood),green:send(green)}))
  })
  const {field,lowest}=rootBed(data.roots)
  buffers.push(field.buffer,lowest.buffer)
  self.postMessage({groups,field,lowest},{transfer:buffers})
}
