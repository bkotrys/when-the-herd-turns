import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Override only the volume decisions. Compare the pre-temporal camera,
// planar mirror and packed shadow renderings against a draw of every
// eligible instance, including objects behind us and below the water.
const positions={
  opening:null,
  current:[-5,1.17,4.7,1,.29,1,45],
  submerged:[-12,-.33,1,-5,.2,0,73],
  portrait:[-1.42,2,7.99,-.48,2.33,4.774,44],
  canopy:[9,2,-14,12,7,-19,62],
  spruce:[-17,2.77,-26,-9,.5,-18,53],
  // Pteranodon, both brachiosaur views and the raptor in the lower
  // ferns at 8.5, 23.92, 26 and 34 seconds of the performance route.
  banked:[26.046,18.542,3.474,30.406,16.5,4.823,54.182],
  whorl:[47.39,12.943,-35.297,52.355,12.355,-35.328,67.989],
  browsing:[34.402,11.56,-36.205,37.535,10.201,-32.552,51.069],
  stalking:[31.169,2.296,28.351,26.284,1.244,28.154,54.48],
  east:[-31,9,-16,10,2,6,62],
  lip:[-218,31.12,4,-211,28.5,10,57],
  falls:[-189,18,12,-210,13,6,78],
  wetland:[70,24,66,136,1,48,63],
  lagoon:[150,33,-40,216,8,2,62],
  coast:[254,17,-26,203,8,-35,66],
  flight:[-48,62,99,31,9,10,64]
}
await desktop(async ({page:p})=>{
  const result=await p.evaluate(({poses,sweep})=>{
    const g=window.game,c=g.lens.camera,w=g.world,t=g.terrain,views=t.views
    const f=t.frame,gl=g.renderer.getContext(),r=g.renderer
    const reference=c.clone()
    const result=[]
    const all=()=>true
    const capture=full=>{
      if(full){
        views.main.intersectsBox=views.sun.intersectsBox=views.mirror.intersectsBox=all
        views.reflection=all
        t.understorey.cuts.narrow=mask=>mask
      }
      views.generation++
      for(let i=0;i<2;i++)t.update(w,c)
      f.temporal.index=0
      g.compose()
      const work=r.info.render.triangles
      const rgba=(target,precision=Uint16Array)=>{
        const {width,height}=target
        const data=new precision(width*height*4)
        r.readRenderTargetPixels(target,0,0,width,height,data)
        return data
      }
      const main=rgba(f.dry)
      const reflection=f.water.uniforms.mirrorWeight.value>.004?rgba(f.water.reflection):new Uint16Array()
      const sun=rgba(t.sky.sun.shadow.map,Uint8Array)
      if(full){
        delete views.main.intersectsBox
        delete views.sun.intersectsBox
        delete views.mirror.intersectsBox
        delete views.reflection
        delete t.understorey.cuts.narrow
      }
      return {main,reflection,sun,work}
    }
    function invalid(a){
      let n=0
      // Exponent 31 in a half float denotes an infinity or a NaN.
      for(let i=0;i<a.length;i++)if((a[i]&0x7c00)===0x7c00)n++
      return n
    }
    function difference(a,b){
      let n=0
      for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++
      return n
    }
    for(const time of (sweep?[0,153,190,371,726]:[0,371])){
      w.time=time
      w.weather.update(time,1/60)
      if(sweep)w.weather.flood=time===190?.74:time===153?.416:0
      for(const [name,pose] of Object.entries(poses)){
        c.copy(reference)
        if(pose){
          c.position.fromArray(pose)
          c.lookAt(...pose.slice(3,6))
          c.fov=pose[6]
          c.updateProjectionMatrix()
          c.updateMatrixWorld(true)
        }
        t.update(w,c)
        // A teleport can queue a large number of ground subdivisions.
        while(t.soil.pending.length)t.soil.update(c.position)
        f.temporal.index=0
        g.compose()
        const a=capture(false),b=capture(true)
        const main=difference(a.main,b.main),reflection=difference(a.reflection,b.reflection),sun=difference(a.sun,b.sun)
        const errors=invalid(a.main)+invalid(a.reflection)
        result.push({time,name,main,reflection,sun,errors,work:a.work,full:b.work,mirrored:!!b.reflection.length})
      }
    }
    return {result,gl:gl.getError()}
  },{poses:positions,sweep:process.argv.includes('--sweep')})
  const rows=result.result
  console.table(rows)
  console.log({gl:result.gl,main:rows.reduce((s,q)=>s+q.main,0),reflection:rows.reduce((s,q)=>s+q.reflection,0),
    sun:rows.reduce((s,q)=>s+q.sun,0),mean:Math.round(rows.reduce((s,q)=>s+q.work,0)/rows.length)})
  assert.equal(result.gl,0)
  assert.ok(rows.some(q=>q.mirrored&&q.name==='submerged'))
  assert.ok(rows.every(q=>q.main+q.reflection+q.sun===0))
  assert.ok(rows.every(q=>!q.errors))
},{width:960,height:540})
