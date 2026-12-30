import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../src/sim/world.ts'
import {investigate,spoor} from '../src/sim/tracking.ts'
import {neutral,type Signal} from '../src/sim/animal.ts'

test('the defender reads an actual footprint from the pursuit, independent of the current rex position',()=>{
  const w=new World()
  const [hunter,adult]=w.animals
  for(let i=0;i<431;i++){
    if(i===202)w.possess(adult.id)
    const rush=i>=108&&i<195
    w.tick({...neutral(),thrust:rush?1:0,run:rush,primary:i>=224&&i<261,release:i===261,focus:i>=349})
  }
  const mark=adult.reading
  assert.ok(mark&&w.tracks.includes(mark))
  assert.equal(mark.source,hunter.id)
  assert.ok(mark.time<w.time&&mark.time>202/60)
  w.tracks=[mark]
  hunter.x+=103
  assert.equal(spoor(w,adult),mark)
  adult.yaw+=Math.PI
  assert.equal(spoor(w,adult),undefined)
  adult.yaw-=Math.PI
  w.erosion+=43
  assert.equal(spoor(w,adult),undefined)
  w.tick()
  assert.equal(adult.reading,undefined)
})

test('tracks can extend the line of search without renewing memory or revealing the quarry',()=>{
  const w=new World()
  const [hunter,adult]=w.animals
  hunter.interest=adult.id
  hunter.seenAt=.8
  hunter.memory={x:-1,z:15}
  w.time=1.5
  w.erosion=1.5
  const mark:Signal={x:-1,y:1,z:14,strength:.8,type:'step',source:adult.id,
    time:1,printedAt:1,material:'mud'}
  w.tracks=[{...mark,time:.71}]
  assert.equal(investigate(w,hunter),undefined)
  w.tracks.push(mark,{...mark,source:2,time:1.13})
  assert.equal(investigate(w,hunter),mark)
  w.peaceful=true
  assert.equal(investigate(w,hunter),undefined)
  w.peaceful=false
  w.erosion+=43
  assert.equal(investigate(w,hunter),undefined)
  w.erosion=7.21
  w.time=7.21
  assert.equal(investigate(w,hunter),undefined)
  assert.equal(hunter.seenAt,.8)
})
