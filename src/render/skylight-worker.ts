import {clearSky} from './clear-sky.ts'
import type {Obstacle} from '../sim/habitat.ts'

self.onmessage=({data}:MessageEvent<Obstacle[]>)=>{
  const field=clearSky(data)
  self.postMessage(field,{transfer:[field.buffer]})
}
