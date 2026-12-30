import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// A plane 1 m per texture repeat with a known elevation, in a real
// fragment shader. At a fixed angle the parallax must have the right
// sign and magnitude, including the zero-thickness fallback.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(async()=>{
    const {barkTrace}=await import('/src/render/bark.ts')
    const {pass}=await import('/src/render/fullscreen.ts')
    const g=window.game,c=g.lens.camera,r=g.renderer,t=g.terrain.frame
    const resolution=97,half=(resolution-1)/2
    const block=t.temporal.frame.clone()
    block.setSize(resolution,2)
    const Texture=t.motion.atlas.constructor
    const profile=new Texture(new Uint8Array([128,128,100,166]),1,1)
    const sheet=pass(`
      const vec3 sunDirection=vec3(.6,.0,.8);
      uniform sampler2D profile;
    `+barkTrace+`
      void main(){
        float x=(gl_FragCoord.x-48.5)/48.;
        float strength=step(1.,gl_FragCoord.y);
        vec3 eye=normalize(vec3(x,.0,1.));
        float shade;
        vec2 uv=traceBark(profile,vec2(.5),vec2(.01,.0),vec2(.0,.01),
          eye,vec3(.0,.0,1.),vec3(.01,.0,.0),vec3(.0,.01,.0),strength,shade);
        gl_FragColor=vec4((uv-.5)*1000.,shade,1.);
      }
    `,{profile:{value:profile}})
    const words=new Uint16Array(resolution*2*4)
    const info=new Float16Array(words.buffer)
    let error=0,shift=0,axis=0,disabled=0,shadow=0
    for(const level of [59,121,147,166,198,231]){
      profile.image.data[3]=level
      profile.needsUpdate=true
      r.setRenderTarget(block)
      r.render(sheet,c)
      r.readRenderTargetPixels(block,0,0,resolution,2,words)
      const h=Math.min(.5,Math.max(-.5,(level/255-.65)*2.46))
      for(let i=0;i<resolution;i++){
        const expected=32*h*(i-half)/half
        const j=(i+resolution)*4
        shift=Math.max(shift,Math.abs(info[j]))
        axis=Math.max(axis,Math.abs(info[j+1]))
        error=Math.max(error,Math.abs(expected-info[j]))
        disabled=Math.max(disabled,Math.abs(info[i*4]))
        shadow=Math.max(shadow,Math.abs(1-info[j+2]))
      }
    }
    r.setRenderTarget(null)
    block.dispose()
    sheet.material.dispose()
    profile.dispose()
    return {checked:resolution*6*2,error,shift,axis,disabled,shadow,gl:r.getContext().getError()}
  })
  console.log(result)
  assert.equal(result.gl,0)
  assert.ok(result.error<.05&&result.shift>=15.98)
  assert.equal(result.axis,0)
  assert.equal(result.disabled,0)
  assert.equal(result.shadow,0)
},{width:960,height:540})
