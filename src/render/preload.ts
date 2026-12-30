import type * as T from 'three'

// Allow held keys, image decode callbacks and the opening progress indicator
// to advance between expensive uploads. Do not wait on requestAnimationFrame:
// a tab opened in the background might not paint for a long time.
const host=globalThis as typeof globalThis&{scheduler?:{yield?:()=>Promise<void>}}
export function releaseThread(){
  return host.scheduler?.yield?.()??new Promise<void>(resolve=>setTimeout(resolve,0))
}

/** Multiple rigs, many identical surface programs. Poll unique GL handles,
 * not every instance of each material. Consume finished uniform tables in
 * short batches while the remaining programs link in the background. */
export async function finishPrograms(r:T.WebGLRenderer,progress:(value:number)=>void){
  const gl=r.getContext()
  const parallel=gl.getExtension('KHR_parallel_shader_compile')
  const session=r.info
  const pending=new Set(session.programs??[])
  const count=pending.size
  while(pending.size){
    // A restore may already have completed during the yield. The context
    // object itself is reused, but the renderer's program table is fresh.
    if(gl.isContextLost()||session!==r.info)throw Error('WebGL context lost during scene preparation')
    const started=performance.now()
    let linking=false
    for(const entry of pending){
      const handle:WebGLProgram|undefined=entry.program
      if(handle){
        if(parallel&&!gl.getProgramParameter(handle,parallel.COMPLETION_STATUS_KHR)){
          linking=true
          continue
        }
        entry.getUniforms()
      }
      pending.delete(entry)
      if(performance.now()-started>12)break
    }
    progress(1-pending.size/count)
    if(pending.size){
      if(linking)await new Promise<void>(resolve=>setTimeout(resolve,17))
      else await releaseThread()
    }
  }
}
