import {desktop,step} from './browser.mjs'
import assert from 'node:assert/strict'

// Diagnostic readback from the multisample-resolved displacement buffer.
// Distances are world metres per frame. A camera move cannot displace the ground.
await desktop(async ({page:p})=>{
  const k=p.keyboard
  const probe=async label=>{
    const report=await p.evaluate(()=>{
      const g=window.game,r=g.renderer,t=g.terrain.frame.dry
      const w=t.width,h=t.height
      const buf=new Uint16Array(w*h*4)
      r.readRenderTargetPixels(t,0,0,w,h,buf,undefined,1)
      const data=new Float16Array(buf.buffer)
      let n=0,s=0,peak=0,stationary=0,fixed=0,moved=0,bending=0
      for(let j=0;j<h;j+=2)for(let i=0;i<w;i+=2){
        const id=(j*w+i)*4
        const speed=Math.hypot(data[id],data[id+1],data[id+2])
        peak=Math.max(peak,speed)
        if(data[id+3]>.95){
          n++
          s+=speed
          if(speed>.001)moved++
        }else if(data[id+3]===0){
          fixed++
          if(speed<.0001)stationary++
        }else if(data[id+3]===.5&&speed>.0001)bending++
      }
      return {animated:n,mean:Math.round(s/Math.max(1,n)*1e5)/1e5,peak,
        moved,bending,still:stationary/Math.max(1,fixed),gl:r.getContext().getError()}
    })
    console.log(label,JSON.stringify(report))
    assert.equal(report.gl,0)
    assert.ok(report.animated>15&&Number.isFinite(report.peak))
    return report
  }
  await p.evaluate(()=>window.game.compose())
  const rest=await probe('rest')
  assert.ok(rest.mean<.00015)
  // Change only a corrective shape. The rig, camera, wind and clock stand
  // still, so an implementation which only tracks bones will fail here.
  await p.evaluate(()=>{
    const g=window.game
    const skin=g.rigs[0].meshes.get('Body')
    const weights=skin.morphTargetInfluences
    const keep=weights[0]
    weights[0]=keep+.72
    g.compose()
    weights[0]=keep
  })
  const muscle=await probe('breath')
  assert.ok(muscle.moved>50&&muscle.peak>.001)
  await p.evaluate(()=>window.game.compose())
  await k.down('w')
  await k.down('Shift')
  await step(p,50)
  const stride=await probe('stride')
  assert.ok(stride.moved>1000&&stride.mean>.004&&stride.still>.99)
  assert.ok(stride.bending>100)
  await k.up('w')
  await k.up('Shift')
  await k.press('5')
  await step(p,90)
  const wing=await probe('flight')
  assert.ok(wing.moved>80&&wing.peak>.011)
  await p.evaluate(()=>window.game.compose())
  const paused=await probe('repeat')
  assert.ok(paused.mean<.00015&&paused.peak<.0002)
},{width:960,height:540})
