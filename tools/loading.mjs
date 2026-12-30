import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Fresh profile. No key, artificial network delay, or step of the game clock.
// Use --trace to time native WebGL calls when investigating launch hitches.
const before=async p=>p.addInitScript(trace=>{
  const a=window.warmup={paints:[],tasks:[],driver:[],last:0,done:false}
  function frame(){
    const t=performance.now()
    const art=document.querySelector('#opening')
    const value=Number(art?.style.getPropertyValue('--ready')||0)
    a.paints.push([Math.round(t),Math.round(t-a.last),Math.round(value*100)])
    a.last=t
    if(!art&&performance.getEntriesByName('valley.live').length){a.done=true;return}
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  if(PerformanceObserver.supportedEntryTypes.includes('longtask')){
    new PerformanceObserver(entries=>{
      for(const entry of entries.getEntries())a.tasks.push([Math.round(entry.startTime),Math.round(entry.duration)])
    }).observe({type:'longtask'})
  }
  if(trace){
    const gl=WebGL2RenderingContext.prototype
    for(const name of ['compileShader','linkProgram','getProgramParameter','getUniformLocation','checkFramebufferStatus',
      'getActiveUniform','getShaderInfoLog','getShaderParameter','drawElements','drawArrays','texImage2D','texSubImage2D',
      'texSubImage3D','texStorage2D','generateMipmap','bufferData','readPixels','createTexture','getParameter']){
      const original=gl[name]
      gl[name]=function(...args){
        if(a.done)return original.apply(this,args)
        const start=performance.now()
        const result=original.apply(this,args)
        const t=performance.now()-start
        if(t>5)a.driver.push([Math.round(start),name,Math.round(t)])
        return result
      }
    }
  }
},process.argv.includes('--trace'))

await desktop(async ({page:p})=>{
  await p.waitForFunction(()=>window.warmup.done,null,{timeout:35000})
  const result=await p.evaluate(()=>{
    const a=window.warmup
    const marks=Object.fromEntries(performance.getEntriesByType('mark').filter(m=>m.name.startsWith('valley.'))
      .map(m=>[m.name.slice(7),Math.round(m.startTime)]))
    const gl=document.querySelector('canvas').getContext('webgl2')
    const parallel=!!gl.getExtension('KHR_parallel_shader_compile')
    const steps=a.paints.filter((v,i)=>!i||a.paints[i-1][2]!==v[2])
    return {parallel,marks,steps,paints:a.paints.length,slow:a.paints.filter(v=>v[1]>=50),
      max:Math.max(...a.paints.map(v=>v[1])),tasks:a.tasks,driver:a.driver,gl:gl.getError()}
  })
  console.log(JSON.stringify(result))
  assert.equal(result.gl,0)
  assert.ok(result.marks.controls<result.marks.live&&result.paints>1)
  assert.ok(result.steps.some(([, ,v])=>v>0&&v<100))
},{port:Number(process.env.PORT)||4192,release:true,width:1920,height:1080,before})
