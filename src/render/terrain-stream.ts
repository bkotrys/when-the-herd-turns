import {patchData,size,subdivisions,type Patch,type Section} from './landform.ts'

type Tile={x:number;z:number;steps:number;level:number;distance:number}
type Request={steps:number;started:boolean;bed?:Patch}

/** Warm the narrow ring ahead of each detail change. Retain one neighbour
 * per tile and let a new camera position discard work that is no longer
 * useful. Only two requests can be in flight, even across a camera cut. */
export class TerrainStream {
  private task!:Worker
  private cache=new Map<Tile,Request>()
  private active=new Map<number,Request>()
  private waiting:Tile[]=[]
  private serial=0
  private offline=false
  private stop=()=>{
    this.task.terminate()
    this.offline=true
    this.cache.clear()
    this.active.clear()
    this.waiting.length=0
  }
  open(){
    const job=this.task=new Worker(new URL('./terrain-worker.ts',import.meta.url),{type:'module'})
    return new Promise<{tiles:Section[];heights:Uint8Array<ArrayBuffer>}>((resolve,reject)=>{
      job.onerror=e=>{this.stop();reject(e)}
      job.onmessage=({data})=>{
        job.onerror=this.stop
        job.onmessage=({data:{id,bed}})=>{
          const request=this.active.get(id)
          if(request)request.bed=bed
          this.active.delete(id)
          this.issue()
        }
        resolve(data)
      }
      job.postMessage(null)
    })
  }
  private issue(){
    while(this.waiting.length&&this.active.size<2){
      const tile=this.waiting.pop()!
      const request=this.cache.get(tile)
      if(!request||request.started)continue
      request.started=true
      const id=++this.serial
      this.active.set(id,request)
      this.task.postMessage({id,x:tile.x,z:tile.z,steps:request.steps})
    }
  }
  anticipate(tiles:Tile[],resident:(tile:Tile,steps:number)=>boolean){
    if(this.offline)return
    this.waiting.length=0
    for(const tile of tiles){
      const last=tile.steps,d=tile.distance
      let steps=tile.level
      if(last===steps){
        steps=subdivisions(d-12,last)
        if(steps===last)steps=subdivisions(d+12,last)
      }
      if(steps===last||resident(tile,steps)){
        this.cache.delete(tile)
        continue
      }
      if(this.cache.get(tile)?.steps===steps)continue
      this.cache.set(tile,{steps,started:false})
    }
    for(const [tile,request] of this.cache)if(!request.started)this.waiting.push(tile)
    this.waiting.sort((a,b)=>Number(a.level!==a.steps)-Number(b.level!==b.steps)||b.distance-a.distance)
    this.issue()
  }
  take(tile:Tile){
    const request=this.cache.get(tile)
    this.cache.delete(tile)
    // An instantaneous move or an unavailable worker cannot delay a frame
    // waiting for a message. The same generator runs locally as a fallback.
    return request?.steps===tile.level&&request.bed?request.bed:patchData(tile.x,tile.z,size,tile.level)
  }
}
