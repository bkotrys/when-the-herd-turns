import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readRig} from '../tools/measure-rigs.mjs'
import {Rig} from '../src/render/pose.ts'
import {World} from '../src/sim/world.ts'
import {neutral} from '../src/sim/animal.ts'
import {clamp,distance} from '../src/math.ts'
import {Vector3} from 'three'

test('after gathering, six articulated tails pass between cypresses without winding around a trunk',async()=>{
  const w=new World()
  w.select('para')
  const m=await readRig('parasaurolophus')
  const model={scene:m.scene,clips:new Map(m.animations.map(c=>[c.name,c])),speeds:new Map()}
  const rigs=w.animals.filter(a=>a.kind==='para').map(a=>new Rig(model,a))
  const previous=new Map<number,Vector3>()
  const p=new Vector3(),q=new Vector3(),point=new Vector3()
  let overlaps=0,worst=0,peakMotion=0
  for(let i=0;i<1640;i++){
    if(i===1470)w.observe()
    w.tick({...neutral(),pressed:i===70,focus:i>=204&&i<430,thrust:i>=886&&i<1470?1:0})
    for(const rig of rigs){
      rig.update(w.time)
      const a=rig.animal
      p.setFromMatrixPosition(rig.bones.get('Tail1')!.matrixWorld)
      for(let j=2;j<=6;j++){
        q.setFromMatrixPosition(rig.bones.get(j===6?'Tail_End':'Tail'+j)!.matrixWorld)
        const u=q.x-p.x,v=q.z-p.z
        w.habitat.solid.near(q.x,q.z,5,g=>{
          const t=clamp(((g.x-p.x)*u+(g.z-p.z)*v)/(u*u+v*v))
          point.lerpVectors(p,q,t)
          if(point.y>g.y+g.height)return
          const pad=.9*a.radius*(.66-.114*(j-2+t))
          const gap=distance(g,point)-g.r-pad
          if(gap<0)overlaps++
          worst=Math.max(worst,-gap)
        })
        p.copy(q)
      }
      const last=previous.get(a.id)
      if(!last)previous.set(a.id,p.clone())
      else{
        peakMotion=Math.max(peakMotion,distance(last,p))
        last.copy(p)
      }
    }
  }
  // The collision envelope includes a margin around the tapered tip.
  const stats=JSON.stringify({overlaps,worst,peakMotion})
  assert.ok(overlaps<28&&worst<.16,stats)
  assert.ok(peakMotion<.4,stats)
})
