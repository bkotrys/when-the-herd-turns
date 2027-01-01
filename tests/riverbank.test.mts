import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Branches,V,pigment} from '../src/render/botany.ts'
import {shingle} from '../src/render/deposits.ts'
import {ground,waterLevel} from '../src/terrain.ts'

test('both edges of a frond bend around the same fixed attachment',()=>{
  const shoot=new Branches()
  const root=V(-.7,1.26,.89)
  shoot.frond(1,root,V(.16,1.41,2.1),.43,.2,.11,pigment(1),5)
  const g=shoot.build(),p=g.getAttribute('position'),arm=g.getAttribute('bladeArm'),flex=g.getAttribute('flex')
  assert.equal(arm.count,p.count)
  for(let i=0;i<p.count;i++){
    const anchor=V().fromBufferAttribute(p,i).sub(V().fromBufferAttribute(arm,i))
    assert.ok(anchor.distanceTo(root)<1e-6)
    assert.equal(flex.getX(i),flex.getX(0))
    assert.equal(flex.getY(i),flex.getY(i-i%3))
    if(i<3)assert.equal(flex.getY(i),0)
    else assert.ok(flex.getY(i)>flex.getY(i-3))
  }
  g.dispose()
})

test('shingle stays on the river bed and regenerates independently of patch order',()=>{
  function stones(order:number[]){
    const data=new Map<number,number[][]>()
    for(const i of order){
      const samples:number[][]=[]
      for(let z=-2;z<3;z++)shingle(i,z,21,(...p)=>samples.push(p))
      data.set(i,samples)
    }
    return data
  }
  const bank=stones([-1,0,1])
  assert.deepEqual(bank,stones([1,0,-1]))
  const rocks=[...bank.values()].flat()
  assert.ok(rocks.length>50)
  let wet=0
  for(const [x,y,z,r,heading,stripe,id] of rocks){
    assert.equal(y,ground(x,z))
    const depth=waterLevel(x)-y
    assert.ok(depth>=-1.36&&depth<=.92)
    if(depth>0)wet++
    assert.ok(r>=.017&&r<.26&&Number.isFinite(heading))
    assert.ok(stripe>=0&&stripe<=1&&Number.isInteger(id)&&id>=0&&id<6)
  }
  assert.ok(wet>0&&wet<rocks.length)
})
