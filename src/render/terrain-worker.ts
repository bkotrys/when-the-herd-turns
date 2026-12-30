import {initialTerrain} from './landform.ts'

// The player and distant skyline use the same height and trail functions
// as later LOD changes. Transfer these buffers directly into the geometry.
self.onmessage=()=>{
  const tiles=initialTerrain()
  const buffers=tiles.flatMap(({bed})=>[bed.pos.buffer,bed.normal.buffer,bed.data.buffer])
  self.postMessage(tiles,{transfer:buffers})
}
