import {test} from 'node:test'
import assert from 'node:assert/strict'
import {assess} from '../tools/gait.mjs'
import {species} from '../src/sim/species.ts'
import {World} from '../src/sim/world.ts'
import {neutral} from '../src/sim/animal.ts'

test('stance drift of a skinned pad is below 5% of foot length on the level',async()=>{
  for(const kind of species){
    for(const mode of ['walk','run','reverse']){
      const rows=await assess(kind,mode==='run',mode==='reverse')
      for(const row of rows){
        assert.ok(row.contacts>=2&&row.frames>=7,JSON.stringify(row))
        assert.ok(Number.isFinite(row.length)&&row.length>.08)
        assert.ok(row.driftPct<5,JSON.stringify(row))
        assert.ok(row.verticalMm<14,JSON.stringify(row))
      }
    }
  }
})

test('no footstep loop when holding forward into a solid trunk',()=>{
  const w=new World()
  const a=w.playerAnimal
  const tree=w.habitat.obstacles[0]
  Object.assign(a,{x:tree.x,z:tree.z-8,yaw:0,y:tree.y})
  const c={...neutral(),thrust:1,run:true}
  for(let i=0;i<180;i++)w.tick(c)
  w.consume()
  const z=a.z
  for(let i=0;i<260;i++)w.tick(c)
  assert.ok(a.z<tree.z-3&&Math.abs(z-a.z)<.03)
  assert.equal(w.consume().filter(e=>e.source===a.id&&e.type==='step').length,0)
})
