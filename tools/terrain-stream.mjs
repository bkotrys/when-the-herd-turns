import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Move the reference eye without moving any actors. Yield between moves so
// the terrain worker can reply, then test a teleport with the worker offline.
// Every accepted buffer must equal its CPU-built counterpart byte for byte.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(async()=>{
    const {size,patchData}=await import('/src/render/landform.ts')
    const soil=window.game.terrain.soil,s=soil.stream
    let peak=0,matches=0,misses=0,peakBytes=0,invalid=0
    const take=s.take.bind(s)
    s.take=tile=>{
      const forecast=s.cache.get(tile)?.bed
      const bed=take(tile)
      if(bed===forecast)matches++
      else misses++
      const other=patchData(tile.x,tile.z,size,tile.level)
      for(const field of ['pos','normal','data','parent']){
        const a=bed[field],b=other[field]
        if(!a&&!b)continue
        if(!a||!b||a.length!==b.length||a.some((x,i)=>x!==b[i]))invalid++
      }
      return bed
    }
    const move=(x,z)=>{
      do{
        soil.update({x,z})
        peak=Math.max(peak,s.active.size)
      }while(soil.pending.length)
      let total=0
      for(const {bed} of s.cache.values()){
        if(bed)for(const v of Object.values(bed))total+=v?.byteLength??0
      }
      peakBytes=Math.max(peakBytes,total)
    }
    move(0,18)
    for(let i=0;i<94;i++){
      await new Promise(resolve=>requestAnimationFrame(resolve))
      move(102-102*Math.cos(i*.058),18+41*Math.sin(i*.092))
    }
    const before=misses
    s.stop()
    move(-205,-6)
    return {peak,matches,misses:before,local:misses-before,invalid,peakBytes}
  })
  console.log(result)
  assert.ok(result.matches>150)
  assert.ok(result.local>20)
  assert.equal(result.invalid,0)
  assert.ok(result.peak<=2)
  assert.ok(result.peakBytes<22*1024*1024)
})
