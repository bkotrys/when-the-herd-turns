import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// A 25 cm occluder gap should cast a tighter edge than a high crown.
// The first pass independently checks the packed values against hardware
// depth comparisons on the actual animals and forest before testing a plane.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(async()=>{
    const {footprint}=await import('/src/render/penumbra.ts')
    const {sunSource}=await import('/src/render/lighting.ts')
    const {rangeShader}=await import('/src/render/range.ts')
    const {pass}=await import('/src/render/fullscreen.ts')
    const g=window.game,c=g.lens.camera,r=g.renderer,{sky,frame}=g.terrain
    const light=sky.sun.shadow.map
    const params=sky.penumbra.params
    const tuning=params.lightFootprint.value
    const width=800,height=96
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
    const strip={value:0}
    const wall=pass(`
      #include <packing>
      uniform float distanceToWall;
      uniform float strip;
      void main(){
        bool solid=strip>0.?abs(screen.x-.5)<strip*.5:screen.x<.5;
        float z=solid?.6-distanceToWall:.891;
        gl_FragDepth=z;
        gl_FragColor=packDepthToRGBA(z);
      }
    `,{distanceToWall:distance,strip},true)
    const edge=pass(rangeShader+sunSource+`
      uniform highp sampler2DShadow field;
      uniform float span;
      void main(){
        vec3 q=vec3(.5+(screen.x-.5)*1.72/span,.2+.6*screen.y,.6);
        float radius=penumbra(q,vec2(.0));
        float intensity=sunFilter(field,q,vec2(.0),radius);
        // Evaluate both dry ground and the water surface. Set depth and
        // distance to the eye to zero to isolate the solar disc.
        float surface=softShadow(q,.0,.0);
        gl_FragColor=vec4(intensity,radius*span,separation(q),surface);
      }
    `,{...params,...sky.range.uniforms,field,canopyShadow:field,span:{value:sky.extent*2},
      sunCamera:{value:sky.sun.shadow.matrix.clone().identity()}})
    const render=(z,taps=0)=>{
      distance.value=z/tuning.y
      strip.value=taps/light.width
      r.setRenderTarget(light)
      r.render(wall,c)
      return sample(edge)
    }
    const step=1.72/width
    function trace(image,channel){
      let partial=0,p50=0,area=0,noise=0
      for(let x=0;x<width;x++){
        let intensity=0,moment=0
        for(let y=0;y<height;y++){
          const v=image[4*(y*width+x)+channel]
          intensity+=v/height
          moment+=v*v/height
        }
        area+=step*(1-intensity)
        noise=Math.max(noise,Math.sqrt(Math.max(0,moment-intensity*intensity)))
        if(intensity>.1&&intensity<.9)partial++
        if(intensity<.5)p50++
      }
      return {area,noise,extent:partial*step,shift:(p50-width*.5)*step}
    }
    const readings=[]
    for(const z of [.25,3,9,18,30,50,73,93,123]){
      const image=render(z)
      // A circular source projects 80% of its area between the
      // parallel cuts at +/- 0.687 of its radius.
      const expected=1.374*Math.hypot(z*.00465,tuning.x*sky.extent*2*.874)
      readings.push({z,expected,measured:image[2],radius:image[1],dry:trace(image,0),wet:trace(image,3)})
    }
    // A soft shadow gets wider as its peak darkening decreases.
    // Integrate the missing light across the entire projected strip.
    const strips=[]
    for(const [z,taps] of [[3,2],[9,2],[18,2],[30,2],[50,6],[73,6],[93,6],[123,14]]){
      const image=render(z,taps)
      const want=2*sky.extent*strip.value
      strips.push({z,want,dry:trace(image,0).area,wet:trace(image,3).area})
    }
    r.setRenderTarget(null)
    for(const o of [edge,packed,wall])o.material.dispose()
    target.dispose()
    g.compose()
    return {readings,strips,covered,misses,error:r.getContext().getError()}
  })
  console.log(JSON.stringify(result))
  assert.equal(result.error,0)
  assert.ok(result.covered>400&&result.misses<result.covered*.002)
  for(const sample of result.readings){
    assert.ok(Math.abs(sample.z-sample.measured)<.09)
    for(const plane of [sample.dry,sample.wet]){
      assert.ok(Math.abs(plane.extent-sample.expected)<.026)
      assert.ok(Math.abs(plane.shift)<.014&&plane.noise<.11)
    }
  }
  for(const sample of result.strips){
    assert.ok(Math.abs(sample.dry-sample.want)<sample.want*.15)
    assert.ok(Math.abs(sample.wet-sample.dry)<.004)
  }
},{width:960,height:540})
