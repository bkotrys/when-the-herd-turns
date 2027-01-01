import {test} from 'node:test'
import assert from 'node:assert/strict'
import {turns} from '../tools/pivots.mjs'
import {World} from '../src/sim/world.ts'
import {neutral} from '../src/sim/animal.ts'

test('tight turns keep weight on the ground and put each print under the leg that made it',async()=>{
  for(const kind of ['rex','trike','raptor','brachio']){
    const s=await turns(kind)
    const result=JSON.stringify(s)
    assert.ok(s.loaded>0&&s.steps>0,result)
    assert.ok(s.driftPct<5,result)
    assert.equal(s.air,0,result)
    assert.ok(s.printErrorMm<5,result)
  }
})

test('the last turn step lands once and holding still makes no extra steps',()=>{
  const w=new World(),a=w.playerAnimal
  let plants=0
  for(let i=0;i<330;i++){
    w.tick({...neutral(),steer:i<100?1:i<180?-1:0})
    const stamps=w.consume().filter(e=>e.source===a.id&&e.type==='step')
    if(i>243)assert.equal(stamps.length,0)
    if(i<180&&a.pivot){
      assert.ok(a.pivot.feet.some(f=>f.progress===1))
      for(const event of stamps){
        const pad=a.pivot.feet[event.foot!]
        assert.ok(pad.landed)
        assert.equal(event.x,pad.x)
        assert.equal(event.z,pad.z)
        plants++
      }
    }
  }
  assert.ok(plants>=4)
  assert.equal(a.pivot,undefined)
})
