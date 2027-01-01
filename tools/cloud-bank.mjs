import assert from 'node:assert/strict'
import {desktop} from './browser.mjs'

// A row is a fixed ray, from the ford or from the air above it. Sample
// the actual GPU extinction at successive depths along the sightline.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(async()=>{
    const {pass}=await import('/src/render/fullscreen.ts')
    const {skyParams,veil}=await import('/src/render/sky.ts')
    const {mountainCloud}=await import('/src/render/cloud-bank.ts')
    const g=window.game,r=g.renderer,t=g.terrain
    const width=512,height=160
    const target=t.frame.temporal.frame.clone()
    target.setSize(width,height)
    const wind={value:t.sky.params.windTravel.value.clone()}
    const sample=pass(skyParams+mountainCloud+`
      void main(){
        float angle=screen.y*23.19;
        vec3 eye=vec3(-12.,5.+71.*screen.y,29.);
        vec3 ray=normalize(vec3(cos(angle),.173+.152*cos(6.76*angle),sin(angle)));
        bankLight=vec4(.0);
        gl_FragColor=bankAlong(eye,ray,2.*gl_FragCoord.x-1.);
      }
    `,{...t.sky.params,windTravel:wind,mountainMap:t.soil.mountainMap})
    const data=new Uint16Array(width*height*4)
    function capture(x){
      wind.value.x=x
      r.setRenderTarget(target)
      r.render(sample,g.lens.camera)
      r.readRenderTargetPixels(target,0,0,width,height,data)
      return new Float16Array(data.slice().buffer)
    }
    const a=capture(0),b=capture(1/30),c=capture(19)
    let near=0,peak=0,step=0,reversal=0,shift=0,moved=0,rows=0
    for(let j=0;j<height;j++){
      let last=0
      for(let i=0;i<width;i++){
        const k=4*(i+j*width)+3,v=a[k]
        if(i<48)near=Math.max(near,v)
        peak=Math.max(peak,v)
        step=Math.max(step,v-last)
        reversal=Math.max(reversal,last-v)
        shift=Math.max(shift,Math.abs(b[k]-v))
        if(Math.abs(c[k]-v)>.031)moved++
        last=v
      }
      if(last>.04)rows++
    }
    // Repeat the depth sweep in a storm. A rain shaft cannot appear
    // between a nearby dinosaur and the player. The amount of light it
    // removes must be monotone with distance, also on the water plane.
    const sky=t.sky.params
    const downpour=pass(skyParams+veil+`
      void main(){
        float angle=screen.y*25.133;
        vec3 eye=vec3(-12.,screen.y>.5?0.:27.,29.);
        vec3 ray=normalize(vec3(cos(angle),.19+.166*cos(3.43*angle),sin(angle)));
        float distanceHere=2.*gl_FragCoord.x-1.;
        vec3 dark=shower(vec3(.0),eye,ray,distanceHere);
        vec3 light=shower(vec3(1.),eye,ray,distanceHere);
        gl_FragColor=vec4(1.-(light-dark),1.);
      }
    `,sky)
    function showers(storm){
      sky.airClock.value.set(167,1,storm,0)
      r.setRenderTarget(target)
      r.render(downpour,g.lens.camera)
      r.readRenderTargetPixels(target,0,0,width,height,data)
      let close=0,maximum=0,rise=0,fall=0,active=0
      const samples=new Float16Array(data.buffer)
      for(let j=0;j<height;j++){
        let last=0
        for(let i=0;i<width;i++){
          const v=samples[4*(i+j*width)]
          if(i<48)close=Math.max(close,v)
          rise=Math.max(rise,v-last)
          fall=Math.max(fall,last-v)
          maximum=Math.max(maximum,v)
          last=v
        }
        active+=Number(last>.035)
      }
      return {close,maximum,rise,fall,active}
    }
    const dry=showers(0),storm=showers(1)
    r.setRenderTarget(null)
    downpour.material.dispose()
    sample.material.dispose()
    target.dispose()
    return {near,peak,step,reversal,shift,moved,rows,dry,storm,gl:r.getContext().getError()}
  })
  console.log(result)
  assert.equal(result.gl,0)
  assert.equal(result.near,0)
  assert.ok(result.peak>.16&&result.peak<.94&&result.rows>=20)
  assert.ok(result.step<.019&&result.reversal<.001)
  assert.ok(result.shift<.008&&result.moved>1000)
  assert.equal(result.dry.maximum,0)
  const {storm}=result
  assert.equal(storm.close,0)
  assert.ok(storm.maximum>.08&&storm.maximum<.65)
  assert.ok(storm.active>=32&&storm.rise<.004&&storm.fall<.0005)
},{width:960,height:540})
