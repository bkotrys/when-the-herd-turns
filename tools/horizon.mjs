import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Sample the actual depth comparison texture. Read both pages together,
// including taps at the boundary, before and after each staggered refresh.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(async()=>{
    const {pass}=await import('/src/render/fullscreen.ts')
    const g=window.game,r=g.renderer,t=g.terrain,range=t.sky.range
    const u=range.uniforms,c=g.lens.camera,s=t.sky.params.sunDirection.value
    const {width:w,height:h}=range.atlas
    const target=t.sky.insolation.field.clone()
    const n=128
    target.setSize(n,n)
    const capture=pass(`
      uniform highp sampler2DShadow horizonDepth;
      float readDepth(vec2 uv){
        float depth=.0;
        for(int i=1;i<=13;i++){
          float stepSize=exp2(-float(i));
          float occupied=texture(horizonDepth,vec3(uv,depth+stepSize));
          depth+=step(.5,occupied)*stepSize;
        }
        return depth;
      }
      void main(){
        vec2 uv=vec2(.5*screen.x,screen.y);
        vec2 z=vec2(readDepth(uv),readDepth(uv+vec2(.5,.0)));
        gl_FragColor=vec4(floor(z*255.)/255.,fract(z*255.));
      }
    `,{horizonDepth:u.horizonDepth})
    function read(){
      const fields=[new Uint16Array(n*n),new Uint16Array(n*n)]
      const pixels=new Uint8Array(n*n*4)
      r.setRenderTarget(target)
      r.render(capture,c)
      r.readRenderTargetPixels(target,0,0,n,n,pixels)
      r.setRenderTarget(null)
      for(let i=0;i<n*n;i++)for(let page=0;page<2;page++){
        const index=i*4+page
        fields[page][i]=pixels[index]*256+pixels[index+2]
      }
      return fields
    }
    const rows=[]
    let time=0
    // Fill both halves before comparing, then recenter in opposite directions.
    range.refresh(r,c,s,time+=1.03)
    let before=read()
    for(const dx of [21,-27,4,0,89,-59]){
      c.position.x+=dx
      c.updateMatrixWorld(true)
      const page=range.next
      const matrix=u.secondHorizon.value.clone()
      range.refresh(r,c,s,time+=1.12)
      const after=read()
      const delta=i=>after[i].reduce((n,a,j)=>n+Number(a!==before[i][j]),0)
      const jump=Math.abs(dx)>86
      rows.push({page,jump,preserved:delta(1-page),updated:delta(page),
        old:u.horizonPages.value.x,next:u.horizonPages.value.y,
        match:u.firstHorizon.value.equals(jump?u.secondHorizon.value:matrix)})
      before=after
    }
    range.refresh(r,c,s,time+.455)
    target.dispose()
    capture.material.dispose()
    return {w,h,rows,blend:u.horizonBlend.value,gl:r.getContext().getError()}
  })
  console.log(result.w,result.h,result.blend,result.gl)
  console.table(result.rows)
  assert.equal(result.w,2*result.h)
  assert.equal(result.gl,0)
  assert.ok(Math.abs(result.blend-.5)<.0001)
  for(const sample of result.rows){
    assert.equal(sample.preserved,0)
    assert.equal(sample.next,sample.page)
    assert.equal(sample.old,sample.jump?sample.next:1-sample.next)
    assert.ok(sample.updated>260&&sample.match)
  }
},{width:960,height:540})
