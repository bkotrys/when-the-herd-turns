import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fordBeds,margins,quillwort,type Fringe} from '../src/render/quillwort.ts'
import {ground,waterLevel} from '../src/terrain.ts'
import {trail} from '../src/render/landform.ts'
import {V} from '../src/render/botany.ts'

test('quillwort tips and fixed joints stay on the same axis as detail changes',()=>{
  const ends=new Set<string>()
  let count=Infinity
  for(const tier of [0,1,2] as const){
    const g=quillwort(tier)
    const {position,normal,bladeArm,flex}=g.attributes
    const tips=new Set<string>()
    const p=V(),arm=V(),n=V()
    let roots=0
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i)
      arm.fromBufferAttribute(bladeArm,i)
      assert.ok(Math.abs(n.fromBufferAttribute(normal,i).length()-1)<1e-5)
      const anchor=p.clone().sub(arm)
      assert.ok(Math.abs(anchor.y+.039)<1e-6&&anchor.length()<.1)
      if(!flex.getY(i))roots++
      if(flex.getY(i)>.0529){
        const id=anchor.toArray().map(x=>x.toFixed(5)).join(',')
        if(!tier)ends.add(id)
        else assert.ok(ends.has(id))
        tips.add(id)
      }
    }
    assert.ok(tips.size<count&&tips.size>=9)
    count=tips.size
    assert.ok(roots>=2*count)
    g.dispose()
  }
})

test('the origin of every young shoot follows ground, path wear and water depth',()=>{
  const collect=(tiles:number[])=>{
    const sites=new Map<number,Fringe[]>()
    for(const ix of tiles){
      const samples:Fringe[]=[]
      for(let j=-2;j<2;j++)margins(ix,j,13,samples)
      sites.set(ix,samples)
    }
    return sites
  }
  const bank=collect([-2,0,1,-1])
  assert.deepEqual(bank,collect([-1,1,-2,0]))
  const roots=[...bank.values()].flat()
  let reeds=0
  for(const o of roots){
    assert.equal(o.y,ground(o.x,o.z))
    assert.ok(trail(o.x,o.z)<=.931)
    assert.ok(o.y-waterLevel(o.x)>=-.119*o.height)
    if(o.plant==='quill'&&o.y-waterLevel(o.x)<.38)reeds++
  }
  assert.ok(reeds>100&&roots.length<4500)
  for(const o of fordBeds()){
    assert.equal(o.y,ground(o.x,o.z))
    const path=o.z>0?1.11-.193*(o.z-11):.484
    assert.ok(Math.abs(o.x-path)>1.34)
  }
})
