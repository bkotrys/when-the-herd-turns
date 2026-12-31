import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Use the rain front's strike, falloff and colour. Compare the mean
// green channel over the entire view before and after the resolve.
// Working in bounded radiance keeps the actual lightning channel from
// flooding the measurement with a handful of very bright fragments.
const label=process.argv[2]||'afterlight'
await desktop(async ({page:p,shot})=>{
  await p.keyboard.press('i')
  await p.evaluate(()=>{
    const g=window.game,c=g.lens.camera,w=g.world,t=g.terrain.frame.temporal,r=g.renderer
    const {width:W,height:H}=r.domElement,N=W*H
    const data=new Uint16Array(N*4)
    const value=new Float16Array(data.buffer)
    function green(target,raw){
      r.readRenderTargetPixels(target,0,0,W,H,data)
      let s=0
      for(let j=1;j<N*4;j+=4){
        if(!Number.isFinite(value[j]))throw Error('Non-finite light at '+j+' and tick '+tick)
        const y=Math.min(127,Math.max(0,value[j]))
        s+=raw?Math.sqrt(y/(1+y)):y
      }
      return 255*s/N
    }
    const end=t.end.bind(t)
    let now=0
    t.end=(r,c)=>{
      now=green(t.frame,true)
      end(r,c)
    }
    w.weather.alarmAt=153-.5/60
    t.invalidate()
    let tick=-24
    window.framesTo=stop=>{
      const rows=[]
      for(;tick<=stop;tick++){
        w.time=153+tick/60
        w.weather.update(w.time,1/60)
        g.terrain.update(w,c)
        g.compose()
        const got=green(t.a,false)
        if(tick>=-3)rows.push({tick,flash:w.weather.flash,now,got,error:got-now})
      }
      return {rows,gl:r.getContext().getError()}
    }
  })
  const results=[]
  for(const frame of [-1,0,6,13,22]){
    const {rows,gl}=await p.evaluate(frame=>window.framesTo(frame),frame)
    assert.equal(gl,0)
    results.push(...rows)
    await shot(label+'-storm-'+frame)
  }
  console.table(results.map(o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,+v.toFixed(3)]))))
  assert.equal(results[3].flash,1)
  assert.ok(results[3].now-results[2].now>4)
  assert.equal(results[3].got,Math.max(...results.map(row=>row.got)))
  assert.ok(results.every(row=>Math.abs(row.error)<1.17))
  assert.ok(Math.abs(results.at(-1).error)<.41)
},{width:960,height:540})
