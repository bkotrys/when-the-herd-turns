import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Sample real transformed vertices, including the last simplified mesh.
// A bounding-box test misses any ledge with a rounded bottom corner.
await desktop(async ({page})=>{
  const result=await page.evaluate(async ()=>{
    const {ground}=await import('/src/terrain.ts')
    const {crags}=await import('/src/render/scree.ts')
    const g=window.game,base=g.terrain.debris
    const probe=g.lens.camera.position.clone()
    const tiers=[0,1,2].map(tier=>({tier,count:0,highest:-Infinity,invalid:0}))
    for(const entries of base.props.buckets.values())for(const item of entries){
      if(item.form!=='stone'&&item.form!=='scarp')continue
      for(const [tier,batch] of item.group.entries()){
        const {position:p}=batch.mesh.geometry.attributes
        let min=Infinity
        for(let i=0;i<p.count;i++){
          probe.fromBufferAttribute(p,i).applyMatrix4(item.matrix)
          min=Math.min(min,probe.y-ground(probe.x,probe.z))
        }
        const check=tiers[tier]
        check.count++
        check.highest=Math.max(check.highest,min)
        if(!(min<0))check.invalid++
      }
    }
    const plants=[...crags(base.props).buckets.values()].flat()
    const count=plants.length
    const invalid=plants.filter(p=>!(p.height>0&&p.y>ground(p.x,p.z)&&
      (!p.incline||p.incline.y>0&&Math.abs(1-p.incline.length())<.00001))).length
    return {tiers,count,invalid,gl:g.renderer.getContext().getError()}
  })
  console.log(result)
  assert.equal(result.gl,0)
  assert.ok(result.count>1000&&result.invalid===0)
  assert.ok(result.tiers.every(q=>q.count>9000&&q.highest<0&&!q.invalid))
})
