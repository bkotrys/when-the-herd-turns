import assert from 'node:assert/strict'
import {desktop} from './browser.mjs'

// Compare both views of the signed atlas with independently rendered
// targets. Exercise the small wavelets, deep contacts and overlapping legs.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(()=>{
    const g=window.game,r=g.renderer,t=g.terrain,w=g.world,c=g.lens.camera
    const contacts=t.soil.contacts,atlas=contacts.atlas,wakes=t.frame.water.wakes
    const check=(mesh,x,n)=>{
      const single=atlas.clone()
      single.setSize(n,n)
      single.viewport.set(0,0,n,n)
      single.scissorTest=false
      const a=new Uint16Array(n*n*4),b=new Uint16Array(n*n*4)
      r.setRenderTarget(single)
      const start=mesh.material.uniforms.tileStart
      if(start)start.value=0
      r.render(mesh,c)
      if(start)start.value=x
      r.readRenderTargetPixels(single,0,0,n,n,a)
      r.readRenderTargetPixels(atlas,x,0,n,n,b)
      r.setRenderTarget(null)
      single.dispose()
      let changed=0,negative=0,squared=0,peak=0,where=[]
      const before=new Float16Array(a.buffer),after=new Float16Array(b.buffer)
      const occupied=[0,0,0,0]
      for(let i=0;i<a.length;i++){
        if(a[i]!==b[i]){
          changed++
          const delta=Math.abs(before[i]-after[i])
          squared+=delta*delta
          if(delta>peak){
            where=[(i>>2)%n,Math.floor((i>>2)/n),i%4,before[i],after[i]]
            peak=delta
          }
        }
        if((b[i]&32767)>0){
          occupied[i%4]++
          negative+=b[i]>>15
        }
      }
      return {x,n,changed,negative,occupied,rms:Math.sqrt(squared/b.length),peak,where}
    }
    const rows=[]
    for(const pos of [[-1.6,5.1,18.3],[6.71,1.08,-1.7],[-11.3,.57,-2.14]]){
      c.position.fromArray(pos)
      c.lookAt(1,1.5,2)
      c.updateMatrixWorld(true)
      wakes.disturb(w,2.1,1.93,.61,1.49,.64,w.time-.71)
      wakes.update(w,c,[])
      contacts.render(r,c,g.bodies,w)
      contacts.drawWakes(r,c,wakes.quads)
      rows.push(check(contacts.mesh,0,1024))
      contacts.render(r,c,g.bodies,w)
      rows.push(check(wakes.quads,1024,768))
    }
    return {rows,gl:r.getContext().getError()}
  })
  console.log(result.gl,JSON.stringify(result.rows))
  assert.equal(result.gl,0)
  for(const row of result.rows){
    assert.equal(row.changed,0)
    assert.ok(row.occupied.every(n=>n>20))
    if(row.x===0)assert.equal(row.negative,0)
    else assert.ok(row.negative>100)
  }
},{width:960,height:540})
