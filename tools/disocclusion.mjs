import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// A dark edge moves off a bright background, and a bright edge off a
// dark one. Measure how much of the previous foreground appears behind
// the moving edge after the real temporal resolve, before the shutter.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(async()=>{
    const {pass}=await import('/src/render/fullscreen.ts')
    const g=window.game,r=g.renderer,c=g.lens.camera
    const {wet,temporal:t}=g.terrain.frame,{width:w,height:h}=wet
    const sheet={value:g.terrain.sky.params.airClock.value.clone()}
    const e=c.projectionMatrix.elements
    const depth=d=>.5+.5*(e[14]/d-e[10])
    const buffer=pass(`
      layout(location=1) out vec4 testMotion;
      uniform vec4 edge;
      void main(){
        float x=gl_FragCoord.x+edge.z;
        bool front=x>=edge.x;
        vec2 speed=front?vec2(-edge.y/${w}.,.0):vec2(.0);
        gl_FragDepth=front?${depth(2)}:${depth(39)};
        float light=front?edge.w:1.-edge.w;
        gl_FragColor=vec4(vec3(light),1.);
        testMotion=vec4(speed,1.,1.);
      }
    `,{edge:sheet},true)
    const input=t.resolve.material.uniforms.present
    const saved=input.value
    input.value=wet.texture
    const bits=new Uint16Array(w*4)
    const pixels=new Float16Array(bits.buffer)
    const encode=x=>Math.sqrt(x/(1+x))
    const rows=[]
    for(const light of [.037,.963])for(const speed of [.25,.5,1,1.25,3,7]){
      t.invalidate()
      let near=0,far=0,peak=0,total=0
      const old=encode(light),background=encode(1-light)
      for(let i=-16;i<=24;i++){
        const edge=64+Math.max(0,i)*speed
        t.begin(c,w,h,4+i/60)
        sheet.value.set(edge,i<1?0:speed,t.shift.x,light)
        r.setRenderTarget(wet)
        r.render(buffer,c)
        t.end(r,c)
        if(i<1||!Number.isInteger(edge))continue
        r.readRenderTargetPixels(t.a,0,h>>1,w,1,bits)
        const ghost=x=>Math.abs((pixels[(edge-x)*4]-background)/(old-background))
        near+=ghost(1)
        far+=ghost(2)
        peak=Math.max(peak,ghost(1))
        total++
      }
      rows.push({light,speed,near:near/total,peak,far:far/total})
    }
    input.value=saved
    buffer.material.dispose()
    r.setRenderTarget(null)
    return {rows,gl:r.getContext().getError()}
  })
  console.table(result.rows.map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,+v.toFixed(5)]))))
  assert.equal(result.gl,0)
  for(const row of result.rows){
    assert.ok(row.peak<.025&&row.far<.01,JSON.stringify(row))
  }
})
