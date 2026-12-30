import { samples, timbres } from './synthesis.ts'

// Prepare all variants while the scene is building. Only PCM data crosses
// the worker boundary. No AudioContext or user gesture is required here.
for(const name of timbres){
  for(let i=0;i<((name==='wind'||name==='rain')?1:3);i++){
    const data=samples(name,i)
    self.postMessage({key:name+i,data},{transfer:[data.buffer]})
  }
}
self.postMessage(null)
