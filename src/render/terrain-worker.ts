import {watershed} from './watershed.ts'
import {initialTerrain,patchData,size,type Patch} from './landform.ts'

function transfer(bed:Patch){
  const buffers=[bed.pos.buffer,bed.normal.buffer,bed.data.buffer]
  if(bed.parent)buffers.push(bed.parent.buffer)
  return buffers
}

// The initial horizon and future subdivisions share the same height cache.
// Transfer the typed arrays to the display thread without copying.
self.onmessage=({data})=>{
  if(data===null){
    const tiles=initialTerrain()
    const heights=watershed(tiles)
    self.postMessage({tiles,heights},{transfer:[heights.buffer,...tiles.flatMap(({bed})=>transfer(bed))]})
    return
  }
  const {id,x,z,steps}=data
  const bed=patchData(x,z,size,steps)
  self.postMessage({id,bed},{transfer:transfer(bed)})
}
