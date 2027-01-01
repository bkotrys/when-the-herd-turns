import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Run calibrated scene-linear wedges through the actual HDR reduction,
// bloom, automatic exposure, tone mapper and final framebuffer transfer.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(()=>{
    const g=window.game,c=g.lens.camera,r=g.renderer,gl=r.getContext()
    const f=g.terrain.frame,photo=f.photometry,input=f.temporal.frame
    const {width:w,height:h}=input
    const clear=r.getClearColor(new g.terrain.sky.sun.color.constructor())
    const patch=clear.clone()
    const pixel=new Uint8Array(w*4)
    function paint(stops,daylight=1){
      r.setRenderTarget(input)
      r.setScissorTest(true)
      for(let i=0;i<stops.length;i++){
        const start=Math.round(w*i/stops.length),end=Math.round(w*(i+1)/stops.length)
        r.setScissor(start,0,end-start,h)
        const v=stops[i]
        r.setClearColor(patch.setRGB(v,v,v),1)
        r.clear()
      }
      r.setScissorTest(false)
      g.terrain.sky.params.airClock.value.set(5,daylight,0,0)
      photo.render(r,c,5,true)
      r.setRenderTarget(null)
      r.render(f.display,c)
      gl.readPixels(0,Math.floor(h/2),w,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
      const row=new Float32Array(w)
      for(let i=0;i<w;i++)row[i]=.2126*pixel[i*4]+.7152*pixel[i*4+1]+.0722*pixel[i*4+2]
      return row
    }
    function mean(row,x,half=5){
      let sum=0
      for(let i=x-half;i<x+half;i++)sum+=row[i]
      return +(sum/(2*half)).toFixed(2)
    }
    const stops=[0,.001,.004,.009,.017,.032,.06,.12,.25,.5,1,2]
    const strip=day=>{const row=paint(stops,day);return stops.map((_,i)=>mean(row,Math.floor((i+.5)*w/stops.length),10))}
    const day=strip(1),night=strip(0)
    const edge=(a,b)=>{
      const row=paint([a,b])
      return [-421,-96,-52,-28,-16,-7,7,16,28,52,96,421].map(k=>mean(row,w/2+k))
    }
    const shade=edge(.018,.138),sun=edge(.018,.812),wet=edge(.038,2.4)
    r.setClearColor(clear)
    return {day,night,shade,sun,wet,gl:gl.getError()}
  })
  console.log(result)
  assert.equal(result.gl,0)
  for(const strip of [result.day,result.night]){
    for(let i=1;i<strip.length;i++)assert.ok(strip[i]>=strip[i-1]-.5,'non-monotone display')
    assert.ok(strip[0]<7&&strip[strip.length-1]<255)
  }
  assert.ok(result.day[4]>result.night[4]+12,'shadow separation')
  for(const edge of [result.shade,result.sun,result.wet]){
    assert.ok(Math.max(...edge.slice(0,6))<Math.min(...edge.slice(6)),'halo across edge')
  }
  // The below-threshold wedge has no bloom. A reversal here would be
  // from the local exposure, unlike light scattered across the wet edge.
  for(const half of [result.shade.slice(0,6),result.shade.slice(6)]){
    assert.ok(Math.max(...half)-Math.min(...half)<4,'visible exposure halo')
  }
  assert.ok(result.sun[5]-result.sun[0]<8)
  assert.ok(result.wet[5]-result.wet[0]<25)
},{width:1536,height:864})
