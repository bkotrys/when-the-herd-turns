import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Run the actual GLSL boundary function over incidence cosines 0..1 in
// both directions. Compare against Snell's law, the analytic F0 and TIR.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(async()=>{
    const {snell}=await import('/src/render/interface.ts')
    const {pass}=await import('/src/render/fullscreen.ts')
    const g=window.game,c=g.lens.camera,r=g.renderer,scene=g.terrain.frame
    const target=scene.temporal.frame.clone()
    target.setSize(257,2)
    const sheet=pass(snell+`
      void main(){
        float c=(gl_FragCoord.x-.5)/256.;
        vec3 ray=vec3(sqrt(1.-c*c),-c,.0);
        vec3 t;
        float f=waterBoundary(ray,vec3(0.,1.,0.),gl_FragCoord.y>1.,t);
        gl_FragColor=vec4(f,t);
      }
    `,{})
    const words=new Uint16Array(257*2*4)
    r.setRenderTarget(target)
    r.render(sheet,c)
    r.readRenderTargetPixels(target,0,0,257,2,words)
    r.setRenderTarget(null)
    target.dispose()
    sheet.material.dispose()
    const out=new Float16Array(words.buffer)
    let transmitted=0,internal=0,invalid=0,law=0,norm=0,power=0
    const index=1.333
    for(let i=0;i<514;i++){
      const c=(i%257)/256,s=Math.sqrt(1-c*c)
      const n=i>=257?index:1/index
      const k=n*s
      const f=out[i*4],x=out[i*4+1],y=out[i*4+2],z=out[i*4+3]
      if(k>=1){
        if(f!==1||x||y||z)invalid++
        internal++
      }else{
        const t=Math.sqrt(1-k*k)
        const rp=(c-n*t)/(c+n*t),rs=(n*c-t)/(n*c+t)
        power=Math.max(power,Math.abs(.5*(rp*rp+rs*rs)-f))
        norm=Math.max(norm,Math.abs(1-Math.hypot(x,y,z)))
        law=Math.max(law,Math.abs(x-k))
        transmitted++
      }
    }
    const checks=[]
    for(const [x,y,z,at,up,to] of [[-5,1.17,4.7,1,.29,1],[199,-1.35,7.91,201,-.42,6.69],[-12,-.33,1,-5,.2,0],[1.4,.53,5,0,1.37,0]]){
      c.position.set(x,y,z)
      c.lookAt(at,up,to)
      c.updateMatrixWorld(true)
      g.terrain.update(g.world,c)
      g.compose()
      const mirror=scene.water,u=mirror.uniforms
      const inv=u.mirrorWorld.value.clone().multiply(u.mirrorClip.value)
      const err=inv.elements.reduce((a,b,i)=>Math.max(a,Math.abs(b-(i%5===0?1:0))),0)
      checks.push({side:u.diving.value,weight:u.mirrorWeight.value,error:err,height:y,
        eye:mirror.mirror.position.y+y-2*u.mirrorHeight.value,
        disk:g.terrain.sky.params.sunDisk.value,shadows:r.shadowMap.autoUpdate})
    }
    return {f0:out[1024],grazing:out[0],transmitted,internal,law,norm,invalid,power,checks,error:r.getContext().getError()}
  })
  console.log(result)
  assert.ok(result.law<.001&&result.norm<.001&&result.power<.001)
  assert.ok(result.grazing===1&&Math.abs(result.f0-.02037)<.0001)
  assert.ok(result.internal>=169&&result.internal<172&&result.invalid===0)
  assert.ok(result.checks.every(q=>q.weight>.8&&q.error<1e-5&&Math.abs(q.eye)<.00001&&q.disk===1&&q.shadows))
  assert.deepEqual(result.checks.map(q=>q.side),[0,1,1,0])
  assert.equal(result.error,0)
},{width:960,height:540})
