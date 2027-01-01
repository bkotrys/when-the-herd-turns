import {desktop} from './browser.mjs'
import {FloatType} from 'three'
import assert from 'node:assert/strict'

// Sample the actual GPU function used by the river, rain and cliff spray.
// The numerical reference is the water the simulation uses to swim.
await desktop(async ({page})=>{
  const result=await page.evaluate(async floatType=>{
    const {flowSource}=await import('/src/render/river.ts')
    const {skyParams}=await import('/src/render/sky.ts')
    const {pass}=await import('/src/render/fullscreen.ts')
    const {surface,waterLevel}=await import('/src/terrain.ts')
    const {contactSource,shoalSource}=await import('/src/render/contact.ts')
    const {rockSites}=await import('/src/render/spindrift.ts')
    const {tideWidth,tideHeight}=await import('/src/render/tidelands.ts')
    const g=window.game,c=g.lens.camera,r=g.renderer,t=g.terrain
    const contacts=t.soil.contacts
    const arch=g.scene.getObjectByName('Sea arch')
    const impacts=rockSites(arch.geometry)
    const points=impacts.slice(0,512)
    const width=512,rows=24,block=t.frame.temporal.frame.clone()
    const access={value:points.map(p=>[p.x,p.z]).flat()}
    // Resolve steep derivatives before the half float colour conversion.
    block.texture.type=floatType
    block.setSize(width,rows)
    const test=pass(skyParams+flowSource+contactSource+shoalSource+`
      uniform vec2 sites[512];
      void main(){
        vec2 i=floor(gl_FragCoord.xy);
        vec2 p=vec2(163.+.5*i.x,-160.+20.875*i.y);
        if(i.y>=16.)p=vec2(-212.875+i.x*.03125,-5.75+(i.y-16.)*3.6875);
        vec3 wave=swellAt(p,airClock.x);
        gl_FragColor=vec4(wave,reefLine(sites[int(i.x)]));
      }
    `,{...t.sky.params,...contacts.uniforms,sites:access})
    const pixels=new Float32Array(width*rows*4)
    const coast=new Uint16Array(tideWidth*tideHeight*4)
    const read=data=>r.readRenderTargetPixels(contacts.atlas,1024,768,tideWidth,tideHeight,data)
    read(coast)
    const repeat=new Uint16Array(coast.length)
    let height=0,slope=0,invalid=0,seam=0,error=0,change=0,count=0
    for(const [clock,high] of [[0,0],[71.125,.125],[153.5,.75],[981.25,.25]]){
      const water=t.sky.params.moisture.value,day=t.sky.params.airClock.value
      water.z=high
      day.x=clock
      r.setRenderTarget(block)
      r.render(test,c)
      r.readRenderTargetPixels(block,0,0,width,rows,pixels)
      r.setRenderTarget(null)
      const sample=(x,z)=>surface(x,z,clock,high)-waterLevel(x,high)
      const step=.002
      for(let j=0,k=0;j<rows;j++)for(let i=0;i<width;i++,k+=4){
        const x=j<16?163+i*.5:-212.875+i*.03125,z=j<16?-160+j*20.875:-5.75+(j-16)*3.6875
        const base=sample(x,z)
        const dx=(sample(x+step,z)-sample(x-step,z))/(2*step)
        const dz=(sample(x,z+step)-sample(x,z-step))/(2*step)
        height=Math.max(height,Math.abs(base-pixels[k]))
        slope=Math.max(slope,Math.hypot(dx-pixels[k+1],dz-pixels[k+2]))
        error=Math.max(error,pixels[k+3])
        if(!Number.isFinite(pixels[k]+pixels[k+1]+pixels[k+2]+pixels[k+3]))invalid++
        count++
      }
    }
    t.update(g.world,c)
    g.compose()
    read(repeat)
    for(let i=0;i<coast.length;i++)if(coast[i]!==repeat[i])change++
    for(let j=0;j<tideHeight;j++)for(let i=0;i<tideWidth;i++){
      const x=1+(i+tideWidth-3)%(tideWidth-2),y=1+(j+tideHeight-3)%(tideHeight-2)
      if(coast[(i+j*tideWidth)*4+2]!==coast[(x+y*tideWidth)*4+2])seam++
    }
    block.dispose()
    test.material.dispose()
    return {count,height,slope,seam,error,change,invalid,samples:points.length,gl:r.getContext().getError()}
  },FloatType)
  console.log(result)
  assert.ok(result.count===49152&&result.height<.00061&&result.slope<.00043)
  assert.ok(result.samples===512&&result.error<.231&&result.error>.02)
  assert.equal(result.invalid+result.change+result.seam+result.gl,0)
},{width:960,height:540})
