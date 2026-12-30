import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Sample the actual resolved attachments through WebGL. This catches an
// incomplete MSAA target, a material missing its fragment output or a
// velocity write that overwrites roughness during a reflection.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(()=>{
    const g=window.game,r=g.renderer,t=g.terrain.frame.dry
    const gl=r.getContext(),w=t.width,h=t.height
    const probe=g.terrain.sky.radiance.params
    const support={
      timer:!!gl.getExtension('EXT_disjoint_timer_query_webgl2'),
      targets:gl.getParameter(gl.MAX_DRAW_BUFFERS),textureUnits:gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS),
      sampleCount:t.samples,environment:g.scene.environment.image.height,
      sharedProbe:g.scene.environment===probe.canopyLightMap.value,rotation:probe.canopySpace.value.determinant()
    }
    const measure=wet=>{
      const v=g.world.weather
      v.wet=wet
      g.terrain.sky.update(g.world,g.lens.camera)
      g.compose()
      const surface=new Uint8Array(w*h*4)
      const motion=new Uint16Array(w*h*4)
      r.readRenderTargetPixels(t,0,0,w,h,surface,undefined,2)
      r.readRenderTargetPixels(t,0,0,w,h,motion,undefined,1)
      const rows=[[0,0,0],[0,0,0],[0,0,0]]
      let sky=0,gloss=0
      const hist=Array.from({length:10},()=>0)
      for(let i=0;i<surface.length;i+=4){
        if(!surface[i+3]){sky++;continue}
        if(surface[i+3]<140||surface[i+3]>185)continue
        const tag=motion[i+3]
        const row=rows[tag===0?0:tag===0x3c00?1:2]
        row[0]++
        const rough=surface[i+2]/255
        row[1]+=rough
        row[2]+=Math.abs(surface[i]-128)+Math.abs(surface[i+1]-128)
        if(rough<.47)gloss++
        hist[Math.min(9,Math.floor(10*rough))]++
      }
      return {wet,hist,gloss,sky,errors:gl.getError(),rows:rows.map(([count,val,n])=>({count,roughness:val/count,variation:n/count}))}
    }
    return {support,wet:measure(1),dry:measure(0)}
  })
  console.log(result.support)
  for(const sample of [result.wet,result.dry]){
    console.log(sample.wet?'wet':'dry',sample.hist.join(','),sample.gloss,sample.sky)
    console.table(sample.rows)
    assert.equal(sample.errors,0)
    assert.ok(sample.sky>1000)
    for(const row of sample.rows)assert.ok(row.count>750&&row.variation>9&&row.roughness>.06&&row.roughness<1)
  }
  assert.ok(result.wet.gloss>900&&result.wet.gloss>result.dry.gloss*1.5)
  assert.ok(result.dry.rows[2].roughness>result.wet.rows[2].roughness+.012)
  assert.ok(result.dry.rows[0].roughness>result.wet.rows[0].roughness+.012)
  assert.ok(result.support.sharedProbe&&Math.abs(result.support.rotation-1)<.00001)
},{width:1152,height:648})
