import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Use the game's GLSL on both the decoded arrays and a synthetic bank.
// A seven-step trace should hit flat planes exactly. A low sun from
// behind a raised bank should shadow the depression but not the rim.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(async()=>{
    const {earthRelief,printRelief}=await import('/src/render/earth-relief.ts')
    const {pass}=await import('/src/render/fullscreen.ts')
    const {terrainMaps}=await import('/src/render/soil.ts')
    const [earth,facets]=await terrainMaps()
    const g=window.game,c=g.lens.camera,r=g.renderer,t=g.terrain.frame
    const width=97,half=(width-1)/2,rows=9
    const block=t.temporal.frame.clone()
    block.setSize(width,rows)
    const heights=[11,39,62,107,128,157,192,226,250]
    const layers=new facets.constructor(new Uint8Array(heights.flatMap(v=>[128,128,100,v])),1,1,rows)
    layers.needsUpdate=true
    const bed=new t.motion.atlas.constructor(new Uint8Array(128*4),128,1)
    for(let i=0;i<128;i++)bed.image.data[i*4+(i>=64?1:0)]=i>=64?160:201
    bed.needsUpdate=true
    const params={
      footprintMap:{value:bed},relief:{value:facets},earth:{value:earth},mode:{value:0}
    }
    const sheet=pass(`
      uniform sampler2D footprintMap;
      uniform highp sampler2DArray relief;
      uniform highp sampler2DArray earth;
      uniform int mode;
    `+earthRelief+printRelief+`
      void main(){
        float x=(gl_FragCoord.x-48.5)/48.;
        int i=int(gl_FragCoord.x),id=int(gl_FragCoord.y);
        if(mode==0){
          ivec2 texel=ivec2((i*457+137)%1024,(i*391+17)%1024);
          gl_FragColor=texelFetch(relief,ivec3(texel,id),0);
        }else if(mode==1){
          vec3 ray=lateral(vec3(.0,1.,.0),normalize(vec3(x,1.,-.7*x)));
          vec2 uv=traceSoil(relief,vec2(.5),float(id),ray.xz*.038,vec2(.01,0.),vec2(0.,.01));
          vec2 disabled=traceSoil(relief,vec2(.5),float(id),vec2(.0),vec2(.01,0.),vec2(0.,.01));
          gl_FragColor=vec4((uv-.5)*1000.,(disabled-.5)*1000.);
        }else{
          vec2 middle=vec2(.457,.5);
          float press=trackHeight(middle,vec2(.031*x,0.));
          float edge=trackHeight(vec2(.72,.5),vec2(.031*x,0.));
          vec2 sun=vec2(.33,0.);
          gl_FragColor=vec4(press,edge,stepShadow(middle,sun,press),stepShadow(middle,-sun,press));
        }
      }
    `,params)
    const words=new Uint16Array(width*rows*4)
    const info=new Float16Array(words.buffer)
    function draw(mode){
      params.mode.value=mode
      r.setRenderTarget(block)
      r.render(sheet,c)
      r.readRenderTargetPixels(block,0,0,width,rows,words)
    }
    draw(0)
    let bytes=0
    const ranges=[]
    for(let j=0;j<rows;j++){
      let lo=256,hi=0
      for(let i=0;i<width;i++){
        const k=((j*1024+(i*391+17)%1024)*1024+(i*457+137)%1024)*4
        for(let l=0;l<4;l++){
          const v=Math.round(255*info[(j*width+i)*4+l])
          bytes=Math.max(bytes,Math.abs(v-facets.image.data[k+l]))
          if(l===3){lo=Math.min(lo,v);hi=Math.max(hi,v)}
        }
      }
      ranges.push([lo,hi])
    }
    params.relief.value=layers
    draw(1)
    let error=0,shift=0,disabled=0,bank=0,sunlit=1,shadow=0
    for(let j=0;j<rows;j++)for(let i=0;i<width;i++){
      const expected=38*(heights[j]/255-.5)*(i-half)/half
      const k=(i+j*width)*4
      shift=Math.max(shift,Math.abs(info[k]))
      error=Math.max(error,Math.abs(expected-info[k]),Math.abs(-.7*expected-info[k+1]))
      disabled=Math.max(disabled,Math.abs(info[k+2]),Math.abs(info[k+3]))
    }
    draw(2)
    for(let i=0;i<width*4;i+=4){
      bank=Math.max(bank,Math.abs(info[i]+201/255),Math.abs(info[i+1]-.291*160/255))
      shadow=Math.max(shadow,info[i+2])
      sunlit=Math.min(sunlit,info[i+3])
    }
    r.setRenderTarget(null)
    for(const item of [bed,layers,block,sheet.material])item.dispose()
    return {checked:width*rows,ranges,bytes,error,shift,disabled,bank,sunlit,shadow,gl:r.getContext().getError()}
  })
  console.log(result)
  assert.equal(result.gl,0)
  assert.equal(result.bytes,0)
  assert.ok(result.ranges.every(([lo,hi])=>lo<115&&hi>141))
  assert.ok(result.error<.05&&result.shift>=18)
  assert.equal(result.disabled,0)
  assert.ok(result.bank<.001)
  assert.equal(result.sunlit,1)
  assert.ok(result.shadow<.34)
},{width:960,height:540})
