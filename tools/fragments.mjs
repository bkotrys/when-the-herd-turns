import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Use the real mesh, renderer and material hooks. Isolate small movements
// which would be overwhelmed by skeletal motion in a whole-valley sample.
await desktop(async ({page:p,shot})=>{
  const label=process.argv[2]
  const probe=async name=>{
    const report=await p.evaluate(name=>{
      const g=window.game,c=g.lens.camera,w=g.world,t=g.terrain,r=g.renderer
      const {site,pieces}=t.nursery.nests[0]
      const egg=pieces[0].egg
      const [first,second]=t.crops.grazers
      const fronds=t.crops.fronds
      const look=(x,y,z,range)=>{
        c.position.set(x,y+.31*range,z+range)
        c.lookAt(x,y,z)
        c.fov=49
        c.updateProjectionMatrix()
        c.updateMatrixWorld(true)
      }
      const draw=()=>{
        w.time+=1/60
        t.update(w,c)
        // The distant canopy and the still tumbling cap can otherwise
        // exceed a centimetre/frame on this view. Only inspect the
        // reappearing frond on the final pass.
        if(name==='return')g.scene.traverse(o=>{
          if(o.isMesh&&o!==fronds.mesh)o.visible=false
        })
        g.compose()
      }
      const sample=()=>{
        const f=t.frame.dry
        const data=new Uint16Array(f.width*f.height*4)
        r.readRenderTargetPixels(f,0,0,f.width,f.height,data,undefined,1)
        const flow=new Float16Array(data.buffer)
        let samples=0,fragments=0,carried=0,peak=0
        for(let i=0;i<flow.length;i+=4){
          if(flow[i+3]!==.5)continue
          samples++
          const speed=Math.hypot(flow[i],flow[i+1],flow[i+2])
          if(speed>.005)fragments++
          if(Math.abs(flow[i]+.079)<.004)carried++
          peak=Math.max(peak,speed)
        }
        return {samples,fragments,carried,peak,gl:r.getContext().getError()}
      }
      if(name==='hatch'){
        look(egg.x,egg.y,egg.z,.82)
        site.opened=egg.id
        egg.lastBite=w.time-.147
        egg.amount=0
        draw()
        draw()
      }else if(name==='carry'){
        // Force two greens into the same stream, then remove the first.
        // The surviving frond should move by 79 mm, not the distance
        // between the two grazers. Both faces of each leaflet participate.
        const fern=w.habitat.food.find(f=>f.type==='fern'&&f.amount>0)
        look(egg.x,egg.y+1.93,egg.z,1.36)
        for(const rig of [first,second]){
          const a=rig.animal
          a.do('eat',1)
          a.elapsed=.413
          a.foodId=fern.id
          a.hit=false
          a.goal={x:egg.x+(rig===first?-5:0),y:egg.y+1.93,z:egg.z}
        }
        draw()
        if(fronds.mesh.count!==2)throw Error('Missing first plant')
        first.animal.action='none'
        second.animal.goal.x+=.079
        draw()
        if(fronds.mesh.count!==1)throw Error('Invalid slot count')
      }else if(name==='return'){
        second.animal.action='none'
        draw()
        second.animal.action='eat'
        second.animal.goal.x-=.357
        draw()
      }else g.compose()
      return sample()
    },name)
    console.log(name,JSON.stringify(report))
    if(label)await shot(label+'-'+name)
    assert.equal(report.gl,0)
    assert.ok(Number.isFinite(report.peak))
    return report
  }
  const hatch=await probe('hatch')
  assert.ok(hatch.fragments>150&&hatch.peak<.13)
  assert.ok((await probe('settle')).peak<.0002)
  const carry=await probe('carry')
  assert.ok(carry.carried>250&&carry.peak<.18)
  assert.ok((await probe('hold')).peak<.0002)
  const visible=await probe('return')
  assert.ok(visible.samples>250&&visible.peak<.001)
},{width:960,height:540})
