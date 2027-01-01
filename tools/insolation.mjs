import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Field readbacks and checks of the solar plane, independent of the player.
// Includes noon, a storm, night, and the low-elevation limit of the sky.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(()=>{
    const g=window.game,r=g.renderer,c=g.lens.camera,w=g.world,s=g.terrain.sky
    const light=s.insolation,u=light.params,rt=light.field
    const pixels=new Uint8Array(rt.width*rt.height*4)
    function read(t){
      w.time=t
      w.weather.update(t,1/60)
      s.update(w,c)
      const n=s.params.sunDirection.value
      light.update(r,c,n,s.params.airClock.value)
      r.readRenderTargetPixels(rt,0,0,rt.width,rt.height,pixels)
      const x=u.beamEast.value,y=u.beamUp.value
      const shear=Math.max(Math.abs(n.dot(x)),Math.abs(n.dot(y)),Math.abs(x.dot(y)))
      let sum=0,lo=255,hi=0,center=0
      for(let j=0;j<rt.height;j++)for(let i=0;i<rt.width;i++){
        const f=pixels[4*(i+j*rt.width)]
        sum+=f
        lo=Math.min(lo,f)
        hi=Math.max(hi,f)
        if(Math.abs(i+.5-rt.width/2)<4&&Math.abs(j+.5-rt.height/2)<4)center+=f
      }
      return {t,y:+n.y.toFixed(2),shear,lo,hi,mean:Math.round(sum/(rt.width*rt.height)),ford:Math.round(center/64)}
    }
    const before=read(0)
    const startup=Array.from(pixels)
    c.position.set(-113,53,-245)
    c.lookAt(113,0,41)
    c.updateMatrixWorld(true)
    read(57)
    read(0)
    const diff=pixels.reduce((m,p,i)=>Math.max(m,Math.abs(p-startup[i])),0)
    const day=[before,...[1,2,3,5,8,12,15,20,30,45,66,79,97,125,155,227,261,288,337,371,404,438,452,481,503,530,613,726,881,913,979].map(read)]
    const gl=r.getContext()
    const programs=r.info.programs.map(t=>{
      const program=t.program
      let total=0
      const count=gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS)
      for(let i=0;i<count;i++){
        const a=gl.getActiveUniform(program,i)
        if([gl.SAMPLER_2D,gl.SAMPLER_3D,gl.SAMPLER_CUBE,gl.SAMPLER_2D_SHADOW,gl.SAMPLER_2D_ARRAY].includes(a.type))total+=a.size
      }
      return total
    })
    return {start:g.firstDraw,day,diff,samplers:Math.max(...programs),err:gl.getError()}
  })
  const {start,day,diff,samplers,err}=result
  console.log({start,diff,samplers,err})
  console.log('seconds    y    darkest  brightest mean ford')
  for(const d of day)console.log(d.t,d.y,d.lo,d.hi,d.mean,d.ford)
  assert.equal(err,0)
  assert.equal(diff,0)
  assert.ok(day.every(d=>d.shear<1.e-6))
  assert.ok(day.some(d=>d.hi-d.lo>162))
  // At first light the gap between towers should still light the ford
  // as the player comes down the bank. The storm closes the gap.
  assert.ok(day.slice(0,6).every(d=>d.ford>153))
  assert.ok(day[0].mean>day[15].mean&&day[15].ford<64)
  assert.ok(new Set(day.map(d=>d.ford)).size>=10)
},{width:960,height:540})
