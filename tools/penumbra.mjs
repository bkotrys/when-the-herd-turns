import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// A 25 cm occluder gap should cast a tighter edge than a high crown.
// The first pass independently checks the packed values against hardware
// depth comparisons on the actual animals and forest before testing a plane.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(async()=>{
    const {footprint}=await import('/src/render/penumbra.ts')
    const {pass}=await import('/src/render/fullscreen.ts')
    const g=window.game,c=g.lens.camera,r=g.renderer,{sky,frame}=g.terrain
    const light=sky.sun.shadow.map
    const params=sky.penumbra.params
    const tuning=params.lightFootprint.value
    const width=320,height=96
    const target=frame.temporal.frame.clone()
    target.setSize(width,height)
    const words=new Uint16Array(width*height*4)
    function sample(quad){
      r.setRenderTarget(target)
      r.render(quad,c)
      r.readRenderTargetPixels(target,0,0,width,height,words)
      return new Float16Array(words.buffer)
    }
    const field={value:light.depthTexture}
    const packed=pass(footprint+`
      uniform highp sampler2DShadow field;
      #include <packing>
      void main(){
        vec2 uv=(floor(screen/lightFootprint.x)+.5)*lightFootprint.x;
        float z=unpackRGBAToDepth(textureLod(casterDistance,uv,.0));
        float a=texture(field,vec3(uv,z-.00003));
        float b=texture(field,vec3(uv,z+.00003));
        gl_FragColor=vec4(a,b,z,1.);
      }
    `,{...params,field})
    const first=sample(packed)
    let covered=0,misses=0
    for(let i=0;i<first.length;i+=4){
      if(first[i+2]>=.9999)continue
      covered++
      if(first[i]<.995||first[i+1]>.005)misses++
    }
    const distance={value:0}
    const wall=pass(`
      #include <packing>
      uniform float distanceToWall;
      void main(){
        float z=screen.x<.5?.6-distanceToWall:.891;
        gl_FragDepth=z;
        gl_FragColor=packDepthToRGBA(z);
      }
    `,{distanceToWall:distance},true)
    const edge=pass(footprint+`
      uniform highp sampler2DShadow field;
      uniform float span;
      void main(){
        vec3 q=vec3(.5+(screen.x-.5)*.8/span,.2+.6*screen.y,.6);
        float radius=penumbra(q,vec2(.0));
        float intensity=sunFilter(field,q,vec2(.0),radius);
        gl_FragColor=vec4(intensity,radius*span,separation(q),1.);
      }
    `,{...params,field,span:{value:sky.extent*2}})
    const readings=[]
    for(const z of [.25,3,9,18,30]){
      distance.value=z/tuning.y
      r.setRenderTarget(light)
      r.render(wall,c)
      const image=sample(edge)
      let partial=0,p50=0
      for(let x=0;x<width;x++){
        let intensity=0
        for(let y=0;y<height;y++)intensity+=image[4*(y*width+x)]/height
        if(intensity>.1&&intensity<.9)partial++
        if(intensity<.5)p50++
      }
      readings.push({z,measured:image[2],radius:image[1],width:partial*.8/width,shift:(p50-width*.5)*.8/width})
    }
    r.setRenderTarget(null)
    for(const o of [edge,packed,wall])o.material.dispose()
    target.dispose()
    g.compose()
    return {readings,covered,misses,error:r.getContext().getError()}
  })
  console.log(JSON.stringify(result))
  assert.equal(result.error,0)
  assert.ok(result.covered>400&&result.misses<result.covered*.002)
  const a=result.readings
  assert.ok(a.every(v=>Number.isFinite(v.width)&&Math.abs(v.z-v.measured)<.028))
  assert.ok(a.every(v=>Math.abs(v.shift)<.014))
  assert.ok(a[0].width<.06&&a[3].width>a[0].width*1.89&&a[4].width>a[3].width)
},{width:960,height:540})
