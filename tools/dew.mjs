import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Turn off only the drops, retaining the same film of moisture and all
// other lighting. Verify the reflection buffers and the HDR colour at
// the same subpixel position across a wet/dry cycle and a quality change.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(()=>{
    const g=window.game,c=g.lens.camera,w=g.world,t=g.terrain,r=g.renderer
    const flag={value:0}
    for(const m of [t.leaves.fronds,t.leaves.needles,t.leaves.cuttings]){
      m.fragmentShader='uniform int omitDrops;\n'+m.fragmentShader
        .replace('if(dist<8.71','if(omitDrops==0&&dist<8.71')
      m.uniforms.omitDrops=flag
      m.needsUpdate=true
    }
    const rows=[]
    for(const level of [0,3]){
      g.budget.level=level
      g.quality(level)
      g.render(0)
      c.position.set(-16,1.49,-21)
      c.lookAt(-17,.651,-24)
      c.fov=63
      c.updateProjectionMatrix()
      c.updateMatrixWorld(true)
      for(let f=0;f<31;f++)t.update(w,c)
      const frame=t.frame.dry,{width,height}=frame
      function draw(skip){
        flag.value=skip
        t.frame.temporal.invalidate()
        g.compose()
        const count=width*height*4
        const packed=new Uint8Array(count),bits=new Uint16Array(count)
        r.readRenderTargetPixels(frame,0,0,width,height,bits)
        r.readRenderTargetPixels(frame,0,0,width,height,packed,undefined,2)
        return {packed,light:new Float16Array(bits.buffer)}
      }
      for(const wet of [0,.5,1]){
        t.sky.params.moisture.value.setX(wet)
        const a=draw(0),b=draw(1)
        let normal=0,rough=0,brighter=0,dimmer=0,nan=0
        for(let i=0;i<a.light.length;i+=4){
          const n=Math.abs(a.packed[i]-b.packed[i])+Math.abs(a.packed[i+1]-b.packed[i+1])
          const step=a.light[i+1]-b.light[i+1]
          if(!Number.isFinite(step))nan++
          if(n>2)normal++
          if(a.packed[i+2]!==b.packed[i+2])rough++
          if(step>.003)brighter++
          if(step<-.003)dimmer++
        }
        rows.push({level,width,height,wet,normal,rough,brighter,dimmer,nan})
      }
    }
    return {rows,gl:r.getContext().getError()}
  })
  console.table(result.rows)
  assert.equal(result.gl,0)
  for(const [i,row] of result.rows.entries()){
    assert.equal(row.nan,0)
    if(!row.wet)assert.equal(row.normal+row.rough+row.brighter+row.dimmer,0)
    else{
      assert.ok(row.normal>50&&row.rough>50)
      assert.ok(row.brighter>12&&row.dimmer>12)
      assert.ok(row.normal>result.rows[i-1].normal)
    }
  }
},{width:1152,height:648})
