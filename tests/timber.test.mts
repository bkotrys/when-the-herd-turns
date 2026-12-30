import test from 'node:test'
import assert from 'node:assert/strict'
import {tree,type Form} from '../src/render/trees.ts'
import {Branches,pigment,V} from '../src/render/botany.ts'

test('tapered wood normals follow the slope of the surface at the seam',()=>{
  const b=new Branches()
  b.limb([V(),V(0,1,0)],[1,.5],8,pigment(1),0,0,0)
  const n=b.build().getAttribute('normal')
  const cosine=.5/Math.hypot(1,.5)
  for(let i=0;i<n.count;i++)assert.ok(Math.abs(n.getY(i)-cosine)<1.e-6)
  assert.ok(Math.abs(n.getX(0)-n.getX(8))<1.e-6)
  assert.ok(Math.abs(n.getZ(0)-n.getZ(8))<1.e-6)
})

test('the torn faces meet the bark exactly and sway with it, even on dry snags',()=>{
  let cuts=0
  for(const form of ['snag','spire','fork','umbrella'] as Form[]){
    for(const level of [0,1,2] as const){
      const {wood}=tree(form,1473,level)
      const {position:p,normal:n,uv,flex}=wood.attributes
      const skin=new Set<string>()
      for(let i=0;i<p.count;i++){
        const key=[p.getX(i),p.getY(i),p.getZ(i),flex.getX(i)].join(',')
        if(flex.getY(i)>=0)skin.add(key)
        else{
          const length=Math.hypot(n.getX(i),n.getY(i),n.getZ(i))
          assert.ok(Math.abs(length-1)<.00001)
          if(Math.hypot(uv.getX(i)-.5,uv.getY(i)-.5)>.45){
            assert.ok(skin.has(key),'an exposed point moved away from its bark')
            cuts++
          }
        }
      }
      const elements=wood.index!
      for(let i=0;i<elements.count;i+=3){
        const cut=flex.getY(elements.getX(i))<0
        assert.equal(flex.getY(elements.getX(i+1))<0,cut)
        assert.equal(flex.getY(elements.getX(i+2))<0,cut)
      }
    }
  }
  assert.ok(cuts>400)
})
