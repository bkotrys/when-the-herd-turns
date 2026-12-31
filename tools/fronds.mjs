import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Observe the material on an actual clump. The low-frequency normal
// should keep the same angle to its triangle as the blade flexes, on
// either side. A backlit blade can transmit light but cannot reflect
// the sun through its back. Test before TAA and before display mapping.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(()=>{
    const g=window.game,c=g.lens.camera,t=g.terrain,r=g.renderer
    const f=t.frame.dry,mat=t.leaves.fronds,uniforms=mat.uniforms
    const o=t.understorey.sets.fern[0].mesh
    const m=o.instanceMatrix.array
    const x=m[12],y=m[13],z=m[14]
    o.count=1
    g.scene.traverse(obj=>{if(obj.isMesh&&obj!==o)obj.visible=false})
    mat.fragmentShader=mat.fragmentShader.replace('gl_FragColor=vec4(col,alpha);',`
      float tilt=1.-clamp(dot(plane,before),-1.,1.);
      float error=abs(dot(plane,tangentFrame[2])-dot(before,normalize(face)));
      if(dot(plane,sunDirection)<=.0)error+=lobe;
      gl_FragColor=vec4(gl_FrontFacing?-1.:-2.,error,tilt,alpha);
    `)
    mat.needsUpdate=true
    c.position.set(x,y+.67,z+1.86)
    c.lookAt(x,y+.41,z)
    c.fov=52
    c.updateProjectionMatrix()
    c.updateMatrixWorld(true)
    uniforms.windFlux.value.set(1,0,0,0)
    uniforms.eyeGuard.value.set(x+64,y,z,.1)
    uniforms.shoulderGuard.value.w=0
    for(const a of uniforms.movers.value)a.set(0,-100,0,0)
    const bits=new Uint16Array(f.width*f.height*4),values=new Float16Array(bits.buffer)
    function sample(){
      t.frame.temporal.invalidate()
      g.compose()
      r.readRenderTargetPixels(f,0,0,f.width,f.height,bits)
      let front=0,back=0,tilted=0,total=0,large=0,bad=0
      for(let i=0;i<values.length;i+=4){
        if(!Number.isFinite(values[i]+values[i+1]+values[i+2]))bad++
        if(values[i]!==-1&&values[i]!==-2)continue
        if(values[i]===-1)front++
        else back++
        total+=values[i+1]
        if(values[i+1]>.005)large++
        if(values[i+2]>.003)tilted++
      }
      return {front,back,tilted,large,error:total/(front+back),bad}
    }
    const calm=sample()
    uniforms.windFlux.value.z=2.1
    const gust=sample()
    uniforms.windFlux.value.z=0
    uniforms.movers.value[0].set(x+.21,y+.76,z,1.14)
    const pressed=sample()
    uniforms.movers.value[0].y=-100
    const released=sample()
    return {poses:{calm,gust,pressed,released},gl:r.getContext().getError()}
  })
  console.table(result.poses)
  const {calm,gust,pressed,released}=result.poses
  assert.equal(result.gl,0)
  assert.ok(calm.front>200&&calm.back>200)
  assert.equal(calm.tilted,0)
  assert.ok(gust.tilted>300&&pressed.tilted>300)
  for(const sample of Object.values(result.poses)){
    assert.equal(sample.bad,0)
    assert.ok(sample.error<.0002&&sample.large<.002*(sample.front+sample.back))
  }
  assert.deepEqual(calm,released)
},{width:768,height:512})
