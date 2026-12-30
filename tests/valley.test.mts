import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../src/sim/world.ts'
import {Animal,neutral} from '../src/sim/animal.ts'
import {ground,surface} from '../src/terrain.ts'

test('a fresh terrain cell and a revisited cell give identical contact heights',()=>{
  for(let z=-204;z<=202;z+=13.125)for(let x=-270;x<=278;x+=11.75){
    const height=ground(x,z)
    assert.equal(height,ground(x,z))
    assert.equal(ground(x+.21,z-.37),ground(x+.21,z-.37))
  }
})

test('the spillway conserves the approach, falls under gravity and rejoins the current',()=>{
  for(const peaceful of [true,false]){
    const w=new World()
    const a=new Animal(0,'raptor',-216,8,Math.PI*.5)
    w.animals=[a]
    w.peaceful=peaceful
    w.survival=true
    a.y=surface(a.x,a.z,0,0)-a.species.wade
    a.swim=1
    let drop=0,low=0,entered=false
    for(let i=0;i<433;i++){
      const before=a.y
      w.tick({...neutral(),thrust:1,run:true})
      if(a.falling){
        entered=true
        drop++
        low=Math.min(low,a.vertical)
        assert.ok(a.y<before&&before-a.y<.441)
      }
      assert.ok(a.y>=ground(a.x,a.z)-.39)
    }
    assert.ok(entered&&drop>134&&drop<151&&low< -22)
    assert.equal(w.events.filter(e=>e.type==='splash').length,1)
    assert.ok(a.alive&&a.x> -201&&a.swim<.1)
    assert.equal(a.vitality===1,peaceful)
    assert.ok(a.vitality>0)
  }
})
