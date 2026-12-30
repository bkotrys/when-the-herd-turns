import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Hold the actual lighting, normals and geometry at the nest. In the
// *second* pass only, make the diffuse layers absorb all, or all but
// one, of the incident wavelengths. Compare linear radiances before
// tone mapping. A colour filter or an exposure change would fail this.
await desktop(async ({page})=>{
  const result=await page.evaluate(()=>{
    const g=window.game,c=g.lens.camera,r=g.renderer,t=g.terrain,f=t.frame
    c.position.set(-9.536,1.916,23.364)
    c.lookAt(-10.038,1.667,23.)
    c.fov=41
    c.updateProjectionMatrix()
    c.updateMatrixWorld(true)
    for(let i=0;i<31;i++)t.update(g.world,c)
    g.compose()
    const {width:w,height:h}=f.dry
    const target=f.temporal.frame
    const u=f.finish.material.uniforms
    const data=new Uint8Array(w*h*4)
    r.readRenderTargetPixels(f.dry,0,0,w,h,data,undefined,3)
    const real=u.diffuseBuffer.value
    const original=r.getRenderTarget()
    const cameraLight=u.airClock.value.y
    u.airClock.value.y=1
    const read=(factor,band)=>{
      f.exchange.value=factor
      let plate
      if(band!==undefined){
        const bytes=new Uint8Array([0,0,0,255])
        if(band>=0)bytes[band]=255
        const Texture=f.motion.atlas.constructor
        plate=new Texture(bytes,1,1)
        plate.needsUpdate=true
        u.diffuseBuffer.value=plate
      }
      r.setRenderTarget(target)
      r.render(f.finish,c)
      const words=new Uint16Array(w*h*4)
      r.readRenderTargetPixels(target,0,0,w,h,words)
      u.diffuseBuffer.value=real
      plate?.dispose()
      return new Float16Array(words.buffer)
    }
    const a=read(0),b=read(1),repeat=read(0)
    const black=read(1,-1)
    let moved=0,repeatError=0,peak=0,valid=0,dark=0,lit=0
    for(let i=0;i<data.length;i+=4){
      if(data[i]+data[i+1]+data[i+2]>3){
        valid++
        if(data[i+3]<96)lit++
        if(data[i+3]>223)dark++
      }
      const d=Math.max(...[0,1,2].map(j=>Math.abs(a[i+j]-b[i+j])))
      if(d>.0005)moved++
      peak=Math.max(peak,d)
      for(let j=0;j<3;j++)if(repeat[i+j]!==a[i+j])repeatError++
    }
    const bands=[]
    for(let j=0;j<3;j++){
      const colour=read(1,j)
      let returned=0,leak=0,dimmer=0
      for(let i=0;i<colour.length;i+=4){
        for(let k=0;k<3;k++){
          const d=colour[i+k]-black[i+k]
          if(k!==j)leak=Math.max(leak,Math.abs(d))
          else if(d>.0005)returned++
          else if(d<-.0005)dimmer++
        }
      }
      bands.push({returned,leak,dimmer})
    }
    f.exchange.value=1
    u.airClock.value.y=cameraLight
    r.setRenderTarget(original)
    return {bands,moved,repeatError,peak,valid,dark,lit,error:r.getContext().getError()}
  })
  console.log(result)
  assert.ok(result.valid>10000&&result.lit>100&&result.dark>100)
  assert.ok(result.moved>1000&&Number.isFinite(result.peak))
  assert.ok(result.bands.every(b=>b.returned>100&&b.leak===0&&b.dimmer===0))
  assert.equal(result.repeatError,0)
  assert.equal(result.error,0)
},{width:960,height:540})
