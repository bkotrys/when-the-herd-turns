import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Compare the actual HDR image of the river, before temporal history,
// with and without terrain occlusion of the planar view. Include banked
// perspectives from the flight and both sides of the waterfall lip.
const sweep=process.argv.includes('--sweep')
await desktop(async ({page:p})=>{
  const result=await p.evaluate(async sweep=>{
    const {random}=await import('/src/math.ts')
    const {ground}=await import('/src/terrain.ts')
    const g=window.game,c=g.lens.camera,w=g.world,t=g.terrain,r=g.renderer
    const f=t.frame,shore=t.soil.shoreline,generate=random(8152)
    const original=c.clone(),wet=f.water,needed=shore.needed.bind(shore)
    const {width,height}=f.wet
    const a=new Uint16Array(width*height*4),b=new Uint16Array(a.length)
    const lens=c.position.clone()
    const rows=[]
    for(const flood of [0,.45,.75]){
      w.time=flood?190:0
      w.weather.update(w.time,1/60)
      w.weather.flood=flood
      let drawn=0,skipped=0,examined=0,removed=0,different=0,active=0,checks=0
      const compare=reference=>{
        if(reference)shore.needed=()=>true
        else delete shore.needed
        wet.invalidate()
        t.update(w,c)
        f.temporal.invalidate()
        g.compose()
        r.readRenderTargetPixels(f.wet,0,0,width,height,reference?b:a)
        return r.info.render.triangles
      }
      function check(control=false){
        c.updateProjectionMatrix()
        c.updateMatrixWorld(true)
        t.soil.update(c.position)
        while(t.soil.pending.length)t.soil.update(c.position)
        wet.update(w,c,[])
        if(wet.uniforms.mirrorWeight.value<=.004)return
        examined++
        const use=needed(c,flood,wet.wakes.peakLift,height)
        if(use&&!control)return
        const work=compare(false)
        if(wet.uniforms.mirrorWeight.value>.004)drawn++
        const full=compare(true)
        if(wet.uniforms.mirrorWeight.value>.004&&full>work){
          skipped++
          removed+=full-work
        }
        let visible=0
        for(let i=0;i<a.length;i+=4){
          if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])different++
          if(b[i+3]===0)visible++
        }
        if(visible)active++
        checks++
      }
      c.copy(original)
      check(true)
      for(const row of [
        [53.494,18.05,-18.54,-.2082,.0692,.0151,.9755,51.01],
        [51.196,12.92,-42.82,-.2083,.0691,.0148,.9755,51.05],
        [49.83,9.42,-52.57,-.4831,.0531,.0294,.8734,54.1],
        [29.23,2.895,28.42,-.3453,.6395,.3909,.5649,60.21],
        [-67.24,8.99,-48.53,-.0901,.4098,.0407,.9068,51.01]
      ]){
        c.position.fromArray(row)
        c.quaternion.fromArray(row,3).normalize()
        c.fov=row[7]
        check(true)
      }
      for(const x of [-219,-208]){
        c.position.set(x,x< -213?31:11,12)
        c.lookAt(-214,27,6)
        check(true)
      }
      for(let j=0;j<(sweep?530:74)&&checks<(sweep?68:13);j++){
        const x=generate()*490-206,z=(generate()-.5)*208
        const y=ground(x,z)+1.2+generate()**2*37
        const a=generate()*Math.PI*2
        c.position.set(x,y,z)
        lens.set(x+Math.sin(a),y-1.6*generate()**1.7,z+Math.cos(a))
        c.lookAt(lens)
        c.rotateZ((generate()-.5)*1.13)
        c.fov=38+generate()*41
        check()
      }
      rows.push({flood,examined,checks,active,drawn,skipped,removed,different})
    }
    return {rows,gl:r.getContext().getError()}
  },sweep)
  console.table(result.rows)
  assert.equal(result.gl,0)
  for(const sample of result.rows){
    assert.equal(sample.different,0)
    assert.ok(sample.active&&sample.drawn&&sample.skipped&&sample.removed>50000)
  }
},sweep?{width:1280,height:720}:{width:960,height:540})
