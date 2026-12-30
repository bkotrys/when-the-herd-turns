import {desktop,step} from './browser.mjs'
import assert from 'node:assert/strict'

// This controls a development camera and reads the real resolved targets.
// For the comparison only, open and close the shutter on the same history,
// holding the scene, exposure, focus, aperture and output transform fixed.
const tag=process.argv[2]
await desktop(async ({page:p,shot})=>{
  const sample=async name=>{
    const report=await p.evaluate(()=>{
      const g=window.game,r=g.renderer,{wet,water,temporal}=g.terrain.frame
      function read(target,idx){
        const {width:w,height:h}=target,a=new Uint16Array(w*h*4)
        r.readRenderTargetPixels(target,0,0,w,h,a,undefined,idx)
        return new Float16Array(a.buffer)
      }
      const {width:w,height:h}=wet
      const mask=read(wet,0),flow=read(wet,1),mirror=read(water.reflection,1)
      let total=0,moved=0,fluid=0,peak=0,cross=0,still=0,ghost=0,invalid=0
      for(let i=0;i<flow.length;i+=4){
        const dx=flow[i]*w,dy=flow[i+1]*h
        const speed=Math.hypot(dx,dy)
        if(!Number.isFinite(speed+flow[i+2]))invalid++
        total+=speed
        peak=Math.max(peak,speed)
        if(speed<.016)still++
        if(Math.abs(dx-14)<.02&&Math.abs(dy)<.023)cross++
        if(mask[i+3]<.002){
          fluid++
          if(speed>.019)moved++
        }
      }
      for(let i=0;i<mirror.length;i+=4){
        const length=Math.hypot(mirror[i],mirror[i+1],mirror[i+2])
        if(mirror[i+3]>.95&&length>.002)ghost++
      }
      return {peak,total:total/w/h,water:fluid,drifting:moved,mirror:ghost,still:still/w/h,cross:cross/w/h,
        invalid,exposure:temporal.exposure.value,cut:temporal.cut,gl:r.getContext().getError()}
    })
    console.log(name,report)
    assert.equal(report.invalid,0)
    assert.equal(report.gl,0)
    return report
  }
  await p.evaluate(()=>window.game.compose())
  const rest=await sample('rest')
  assert.ok(rest.still>.995&&rest.exposure===0)
  await p.keyboard.down('w')
  await p.keyboard.down('Shift')
  await step(p,65)
  const stride=await sample('stride')
  assert.ok(stride.exposure>.18&&stride.exposure<.72&&stride.mirror>8)
  await p.keyboard.up('Shift')
  await p.keyboard.up('w')
  await p.evaluate(()=>{
    const g=window.game,w=g.world,c=g.lens.camera
    c.position.set(-5,1.17,4.7)
    c.lookAt(1,.29,1)
    c.updateMatrixWorld(true)
    g.terrain.update(w,c)
    g.compose()
  })
  const cut=await sample('cut')
  assert.ok(cut.cut&&cut.exposure===0&&cut.peak<.0001)
  await p.evaluate(()=>{
    const g=window.game,w=g.world,c=g.lens.camera
    w.time+=1/60
    g.terrain.update(w,c)
    g.compose()
  })
  const drift=await sample('fixed above river')
  assert.ok(drift.drifting>500&&drift.still>.08)
  await p.evaluate(()=>window.game.compose())
  const freeze=await sample('freeze')
  assert.ok(freeze.still>.995&&freeze.exposure===0)
  const pan=async reduced=>p.evaluate(slow=>{
    const g=window.game,c=g.lens.camera,w=g.world
    c.projectionMatrix.elements[8]+=28/g.renderer.domElement.width
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
    g.lens.reduced=slow
    w.time+=1/60
    g.terrain.update(w,c)
    g.compose()
  },reduced)
  await pan(false)
  const across=await sample('14 px horizontal')
  assert.ok(across.cross>.32&&across.exposure>.16)
  const profile=async on=>p.evaluate(open=>{
    const g=window.game,c=g.lens.camera,r=g.renderer,f=g.terrain.frame,t=f.temporal
    const saved=t.exposure.value
    if(!open)t.exposure.value=0
    r.setRenderTarget(t.frame)
    r.render(t.lens,c)
    r.setRenderTarget(null)
    r.render(f.display,c)
    t.exposure.value=saved
    const {width:w,height:h}=r.domElement,b=new Uint8Array(4*w*h)
    const gl=r.getContext()
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,b)
    let x=0,y=0,mean=0
    for(let i=0;i<b.length-4*w;i+=4){
      x+=(b[i+1]-b[i+5])**2
      y+=(b[i+1]-b[i+1+4*w])**2
      mean+=b[i+1]
    }
    return {x:Math.sqrt(x/w/h),y:Math.sqrt(y/w/h),mean:mean/w/h}
  },on)
  const blurred=await profile(true)
  if(tag)await shot(tag+'-moving')
  const sharp=await profile(false)
  if(tag)await shot(tag+'-still')
  console.log({sharp,blurred})
  assert.ok(blurred.x<sharp.x*.87&&blurred.x/sharp.x<blurred.y/sharp.y)
  assert.ok(Math.abs(blurred.mean-sharp.mean)<2)
  await pan(true)
  const accessible=await sample('reduced')
  assert.ok(accessible.cross>.32&&accessible.exposure===0)
},{width:1152,height:648})
