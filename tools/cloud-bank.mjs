import assert from 'node:assert/strict'
import {desktop} from './browser.mjs'

// A row is a fixed ray, from the ford or from the air above it. Sample
// the actual GPU extinction at successive depths along the sightline.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(async()=>{
    const {pass}=await import('/src/render/fullscreen.ts')
    const {skyParams}=await import('/src/render/sky.ts')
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
    r.setRenderTarget(null)
    sample.material.dispose()
    target.dispose()
    return {near,peak,step,reversal,shift,moved,rows,gl:r.getContext().getError()}
  })
  console.log(result)
  assert.equal(result.gl,0)
  assert.equal(result.near,0)
  assert.ok(result.peak>.16&&result.peak<.94&&result.rows>=20)
  assert.ok(result.step<.019&&result.reversal<.001)
  assert.ok(result.shift<.008&&result.moved>1000)
},{width:960,height:540})
