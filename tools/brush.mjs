import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Isolate the same cycad between frames, with stationary air and camera.
// Move the contact volume of an animal, hold it still, release it and
// stamp a footprint. Check motion at the vertices separately from TAA.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(()=>{
    const g=window.game,c=g.lens.camera,t=g.terrain,r=g.renderer,w=g.world
    const f=t.frame.dry,grass=t.leaves.fronds.uniforms
    const o=t.understorey.sets.cycad[0].mesh
    const m=o.instanceMatrix.array
    const x=m[12],y=m[13],z=m[14]
    o.count=1
    g.scene.traverse(obj=>{if(obj.isMesh&&obj!==o)obj.visible=false})
    c.position.set(x,y+.84,z+2.42)
    c.lookAt(x,y+.59,z)
    c.fov=52
    c.updateProjectionMatrix()
    c.updateMatrixWorld(true)
    grass.windFlux.value.z=0
    grass.eyeGuard.value.set(x+64,y,z,.1)
    grass.shoulderGuard.value.w=0
    for(const a of grass.movers.value)a.set(0,-100,0,0)
    const actor=grass.movers.value[0]
    const prints=t.soil.prints
    const space=prints.uniforms.footprintSpace.value
    space.set(x,z,1/28)
    prints.pending=true
    prints.mesh.geometry.instanceCount=0
    const data=new Uint16Array(f.width*f.height*4),values=new Float16Array(data.buffer)
    function sample(){
      w.time+=1/60
      t.sky.params.airClock.value.x=w.time
      g.compose()
      r.readRenderTargetPixels(f,0,0,f.width,f.height,data,undefined,1)
      let count=0,y=0,peak=0,moved=0
      for(let i=0;i<values.length;i+=4){
        if(values[i+3]!==.5)continue
        const norm=Math.hypot(values[i],values[i+1],values[i+2])
        peak=Math.max(peak,norm)
        if(norm>.01)moved++
        count++
        y+=values[i+1]
      }
      return {count,moved,peak:+peak.toFixed(5),meanY:+(y/count).toFixed(6)}
    }
    sample()
    const still=sample()
    actor.set(x+.29,y+.66,z,1.44)
    const push=sample()
    const held=sample()
    actor.y=-100
    const release=sample()
    prints.presses.setXYZW(0,x,z,0,1.9)
    prints.rules.setXYZW(0,6,1,1,0)
    prints.presses.needsUpdate=prints.rules.needsUpdate=true
    prints.pending=true
    prints.mesh.geometry.instanceCount=1
    const step=sample()
    const pressed=sample()
    return {measurements:{still,push,held,release,step,pressed},gl:r.getContext().getError()}
  })
  console.table(result.measurements)
  const {still,push,held,release,step,pressed}=result.measurements
  assert.equal(result.gl,0)
  assert.ok(still.count>500)
  assert.ok(push.moved>275&&push.meanY>.02)
  assert.ok(release.moved>275&&release.meanY<-.02)
  assert.ok(step.moved>275&&step.meanY>.02)
  for(const sample of [still,held,pressed])assert.equal(sample.peak,0)
},{width:768,height:512})
