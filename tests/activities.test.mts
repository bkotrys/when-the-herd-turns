import {test} from 'node:test'
import assert from 'node:assert/strict'
import {distance} from '../src/math.ts'
import {World} from '../src/sim/world.ts'
import {neutral,type Signal} from '../src/sim/animal.ts'
import {quickControls} from '../src/controls/hints.ts'

function callHint(w:World){
  return quickControls(w,false).find(([key])=>key==='R')?.[1]
}

test('raptors answer from both flanks, then drive a live quarry on a second call',()=>{
  const w=new World()
  w.select('raptor')
  const leader=w.playerAnimal
  assert.equal(callHint(w),'Call pack')
  const voices:Signal[]=[]
  const start=w.animals.map(a=>distance(a,leader))
  for(let i=0;i<252;i++){
    w.tick({...neutral(),call:i===3})
    for(const e of w.consume())if(e.type==='call'&&e.replyTo===leader.id)voices.push(e)
  }
  assert.equal(voices.length,2)
  assert.notEqual(voices[0].source,voices[1].source)
  assert.ok(voices[1].time>voices[0].time&&voices[0].time>.4)
  const partners=voices.map(e=>w.animals[e.source])
  assert.deepEqual(partners.map(b=>b.pack!.side).sort(),[-1,1])
  assert.ok(partners.every(b=>distance(b,leader)<start[b.id]&&b.pack!.quarry===-1))
  assert.equal(callHint(w),'Flush prey')
  for(let i=252;i<360;i++)w.tick({...neutral(),call:i===254})
  const quarry=partners[0].pack!.quarry
  assert.ok(quarry>=0&&partners.every(b=>b.pack?.quarry===quarry))
  assert.equal(w.burrows.animals[quarry].lost,-1)
  assert.ok(partners.some(b=>b.behavior==='pursue'))
  w.peace()
  assert.ok(partners.every(b=>!b.pack))
  assert.notEqual(callHint(w),'Flush prey')
})

test('a rex roar scatters nearby raptors without awarding a hit',()=>{
  const w=new World()
  const rex=w.playerAnimal
  const nearby=w.animals.filter(b=>b.kind==='raptor'&&distance(b,rex)<17)
  const before=nearby.map(b=>b.vitality)
  assert.ok(nearby.length>=2)
  for(let i=0;i<86;i++)w.tick({...neutral(),call:i===3})
  assert.ok(nearby.some(b=>b.avoidUntil>w.time&&b.behavior==='evade'))
  assert.deepEqual(nearby.map(b=>b.vitality),before)
  assert.ok(!w.consume().some(e=>e.type==='hit'&&e.attacker===rex.id))
})

test('a fishing call startles the shoal in a wave and leaves the catch to the player',()=>{
  const w=new World()
  w.select('spino')
  const a=w.playerAnimal
  const hunger=a.hunger
  assert.equal(callHint(w),'Flush fish')
  for(let i=0;i<42;i++)w.tick({...neutral(),call:i===3})
  const fish=w.shoals.fish.filter(f=>f.pulse)
  assert.ok(fish.length>=3&&fish.every(f=>distance(f,a)<14))
  assert.ok(new Set(fish.map(f=>f.pulse!.time)).size>=3)
  assert.notEqual(callHint(w),'Flush fish')
  let breach=false
  for(let i=0;i<161;i++){
    w.tick(neutral())
    breach ||=fish.some(f=>f.y>.05)
  }
  assert.ok(breach)
  assert.equal(a.catchId,-1)
  assert.equal(a.hunger,hunger)
  assert.ok(fish.every(f=>!f.pulse&&f.amount===1))
  assert.ok(!w.consume().some(e=>e.source===a.id&&e.type==='fish'))
})
