import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Sample real half-float scene light and the one-pixel exposure history.
// Only the test reads from the GPU. The normal renderer never stalls on it.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(()=>{
    const g=window.game,c=g.lens.camera,w=g.world,r=g.renderer
    const f=g.terrain.frame,photo=f.photometry
    const pixel=new Uint16Array(4)
    function reading(){
      r.readRenderTargetPixels(photo.before,0,0,1,1,pixel)
      return Array.from(new Float16Array(pixel.buffer))
    }
    function measure(t,angle,flash=0){
      w.time=t
      c.position.set(-5.4,1.66,18.3)
      c.lookAt(-4.3,1+angle*5.2,15.93)
      c.updateMatrixWorld(true)
      w.weather.flash=flash
      g.terrain.update(w,c)
      g.compose()
      return reading()
    }
    const before=reading()
    const samples=[]
    for(let i=0;i<226;i++){
      const angle=Math.max(0,Math.min(1,Math.min(i-24,146-i)/24))
      samples.push(measure(1+i/60,angle,i===70?1:0))
    }
    const rest=measure(w.time,0)
    // A sub-threshold scene must not glow. A small isolated highlight
    // should contribute across the whole chain, falling off with radius.
    const input=f.temporal.frame
    const clear=r.getClearColor(new g.terrain.sky.sun.color.constructor())
    const light=(strength,point)=>{
      r.setRenderTarget(input)
      r.setClearColor(0,1)
      r.clear()
      if(point){
        const x=Math.floor(input.width/2),y=Math.floor(input.height/2)
        r.setScissor(x-6,y-6,12,12)
        r.setScissorTest(true)
      }
      r.setClearColor(clear.clone().setRGB(strength,strength,strength),1)
      r.clear()
      r.setScissorTest(false)
      photo.render(r,c,++w.time,true)
      const glow=photo.coat[0],x=Math.floor(glow.width/2),y=Math.floor(glow.height/2)
      const energy=[]
      for(const d of [0,2,6,12,21,32,54]){
        r.readRenderTargetPixels(glow,x+d,y,1,1,pixel)
        energy.push(new Float16Array(pixel.buffer)[0])
      }
      return {energy,meter:reading()}
    }
    const dark=light(.08,false),spark=light(8,true),bright=light(2,false)
    r.setClearColor(clear)
    r.setRenderTarget(null)
    return {before,samples,rest,dark,spark,bright,gl:r.getContext().getError()}
  })
  const {before,samples,rest,dark,spark,bright,gl}=result
  const difference=samples.slice(1).map((s,i)=>Math.abs(s[0]-samples[i][0]))
  const jump=Math.max(...difference)
  const trace=[0,24,48,69,70,115,146,225].map(i=>samples[i].slice(0,3))
  console.log({before,trace,jump,dark,spark,bright,rest,gl})
  assert.equal(gl,0)
  assert.ok(jump<.026,'visible exposure step')
  assert.ok(samples[24][0]-samples[115][0]>.12,'no measurable adaptation in direct light')
  assert.ok(samples[225][0]-samples[115][0]>.075,'no recovery in shade')
  assert.equal(samples[69][0],samples[70][0],'lightning affected meter')
  assert.equal(rest[0],samples.at(-1)[0],'paused exposure drifted')
  assert.ok(dark.energy.every(e=>e===0))
  assert.ok(spark.energy[0]>.08&&spark.energy[4]>.0001)
  assert.ok(spark.energy.slice(1).every((e,i)=>e<=spark.energy[i]))
  assert.ok(bright.energy.every(e=>e>.9&&e<1.6))
  assert.ok(bright.meter[0]>-.22&&bright.meter[0]<-.19)
},{width:960,height:540})
