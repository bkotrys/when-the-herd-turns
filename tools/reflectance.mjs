import {desktop} from './browser.mjs'
import {DataUtils} from 'three'
import assert from 'node:assert/strict'

// Integrate radiance from a unit hemisphere. A sample is a half-vector
// drawn from the projected GGX normal distribution. Reflect the eye about
// it, reject directions below the horizon, then apply the Jacobian 4 V·H.
function hemisphere(rough,nv){
  const n=384,m=192
  const mx=Math.sqrt(1-nv*nv),a2=rough**4
  const gv=Math.sqrt(nv*nv*(1-a2)+a2)
  let scale=0,bias=0
  for(let i=0;i<n;i++){
    const u=(i+.5)/n
    const nh=Math.sqrt((1-u)/(1+(a2-1)*u))
    const h=Math.sqrt(1-nh*nh)
    for(let j=0;j<m;j++){
      const vh=nv*nh+mx*h*Math.cos(Math.PI*(j+.5)/m)
      const nl=2*nh*vh-nv
      if(nl<=0)continue
      const gl=Math.sqrt(nl*nl*(1-a2)+a2)
      const value=2*nl*vh/((gv*nl+gl*nv)*nh)
      const grazing=(1-vh)**5
      scale+=value*(1-grazing)
      bias+=value*grazing
    }
  }
  return [scale/(m*n),bias/(m*n)]
}

await desktop(async ({page:p})=>{
  const result=await p.evaluate(async()=>{
    const {preintegrated}=await import('/src/render/radiance.ts')
    const {pass}=await import('/src/render/fullscreen.ts')
    const g=window.game,r=g.renderer,t=g.terrain,table=t.sky.radiance.params.dfgLUT
    const data=new Uint16Array(16*16*4)
    const sheet=pass(preintegrated+`
      void main(){
        gl_FragColor=vec4(specularWeight(screen.y,screen.x,.02037),
          specularWeight(screen.y,screen.x,.029),
          specularWeight(screen.y,screen.x,.04),1.);
      }
    `,{dfgLUT:table})
    const target=t.frame.temporal.frame.clone()
    target.setSize(16,16)
    r.setRenderTarget(target)
    r.render(sheet,g.lens.camera)
    r.readRenderTargetPixels(target,0,0,16,16,data)
    r.setRenderTarget(null)
    target.dispose()
    sheet.material.dispose()
    const frame=t.frame
    const sheets=[t.leaves.needles,t.leaves.fronds,t.leaves.cuttings,
      frame.finish.material,...t.rapids.group.children.map(o=>o.material).filter(m=>m.fragmentShader?.includes('specularWeight'))]
    return {data:Array.from(data),shared:sheets.filter(s=>s.uniforms.dfgLUT===table).length,
      table:table?.value?.name,gl:r.getContext().getError()}
  })
  const {gl,shared,table}=result
  assert.equal(gl,0)
  assert.ok(shared>=5)
  assert.ok(table)
  const data=result.data.map(x=>DataUtils.fromHalfFloat(x))
  let peak=0,sum=0,count=0,worst
  for(let y=0;y<16;y++)for(let x=0;x<16;x++){
    const rough=(x+.5)/16,nv=(y+.5)/16
    const [s,b]=hemisphere(rough,nv)
    for(const [lane,f] of [.02037,.029,.04].entries()){
      const sample=data[4*(y*16+x)+lane],reference=s*f+b
      assert.ok(sample>0&&sample<=1)
      const delta=Math.abs(sample-reference)
      if(delta>peak){peak=delta;worst={rough,nv,sample,reference}}
      sum+=delta
      count++
    }
  }
  console.log({count,peak,mean:sum/count,worst,table,shared,gl})
  assert.ok(peak<.002&&sum/count<.0002)
},{width:960,height:540})
