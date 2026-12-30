import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../src/sim/world.ts'
import {neutral} from '../src/sim/animal.ts'
import {favor} from '../src/sim/condition.ts'

test('free exploration suspends need loss, survival permits death, observation returns to the same living animal',()=>{
  const w=new World()
  const a=w.playerAnimal
  a.vitality=.068
  a.thirst=1
  for(let i=0;i<60;i++)w.tick()
  assert.equal(a.vitality,.068)
  w.survival=true
  w.peace()
  for(let i=0;i<60;i++)w.tick()
  assert.ok(w.peaceful&&a.alive&&a.vitality===.068)
  w.peace()
  for(let i=0;i<182;i++)w.tick()
  assert.ok(!a.alive)
  assert.equal(w.events.filter(e=>e.source===a.id&&e.type==='death').length,1)
  assert.equal(w.player,a.id)
  for(let i=0;i<140;i++)w.tick()
  assert.ok(w.observer)
  const next=w.playerAnimal
  assert.ok(next.alive&&next!==a)
  const t=w.time
  const body=w.habitat.food[a.carcass]
  w.peace()
  assert.equal(w.possess(a.id),false)
  w.observe()
  assert.equal(w.playerAnimal,next)
  assert.equal(w.observer,false)
  assert.equal(w.time,t)
  assert.equal(body.type,'carrion')
  assert.equal(body.source,a.id)
})

test('in a real rush peace interrupts an active bite before contact',()=>{
  const w=new World(),a=w.playerAnimal
  w.survival=true
  const azimuth=a.yaw-46*.00315
  const run={...neutral(),thrust:1,azimuth}
  w.tick()
  for(let i=0;i<160;i++)w.tick({...run,run:true})
  w.tick({...run,pressed:true})
  for(let i=0;i<21;i++)w.tick(run)
  assert.equal(a.action,'bite')
  const calf=w.animals[2]
  w.possess(calf.id)
  // Two wild raptors may already have pinned prey elsewhere in the valley.
  assert.ok(!w.consume().some(e=>e.type==='hit'&&e.source===calf.id))
  w.peace()
  for(let i=0;i<120;i++)w.tick()
  assert.ok(calf.alive&&calf.vitality===1)
  assert.equal(w.events.filter(e=>e.type==='hit').length,0)
  assert.equal(a.fighting,false)
  assert.ok(w.peaceful&&w.survival&&a.travel>14)
})

test('the sprint runs down, recovers at walking speed, and breathing gradually eases at rest',()=>{
  const w=new World()
  w.animals.length=1
  w.habitat.solid.buckets.clear()
  const a=w.playerAnimal
  const times:number[]=[],transitions:number[]=[]
  for(let i=0;i<35*60;i++){
    const run=i<1320
    const before=a.exhausted,phase=a.respiration
    w.tick({...neutral(),run,thrust:run?1:0,steer:.773})
    for(const e of w.consume())if(e.source===a.id&&e.type==='breath'){
      times.push(e.time)
      assert.ok(phase<1.261&&a.respiration>=1.261)
    }
    if(a.exhausted!==before)transitions.push(w.time)
    if(i===660)assert.ok(a.speed>8&&a.pant>.78)
    if(i===1220)assert.ok(a.speed<3.1&&a.pant>.74&&a.exhausted)
  }
  assert.equal(transitions.length,2)
  assert.ok(transitions[1]-transitions[0]>3)
  assert.ok(a.pant<.27&&a.stamina>.42)
  assert.ok(times.length>10)
  assert.ok(times[9]-times[8]<times.at(-1)!-times.at(-2)!-.39)
})

test('injury lightens alternate footfalls and can heal with food and rest',()=>{
  const w=new World(),a=w.playerAnimal
  a.wound=.54
  a.woundSide=1
  a.vitality=.62
  const strength=[0,0]
  let high=0,low=1
  for(let i=0;i<4*60;i++){
    w.tick({...neutral(),thrust:1})
    high=Math.max(high,favor(a))
    low=Math.min(low,favor(a))
    for(const s of w.consume()){
      if(s.type==='step'&&s.source===0)strength[s.side===1?1:0]=Math.max(s.strength,strength[s.side===1?1:0])
    }
  }
  assert.ok(high>.78&&low===0)
  assert.ok(strength[1]>0&&strength[1]<strength[0]*.85)
  w.survival=true
  w.animals.length=1
  for(let i=0;i<1100;i++)w.tick()
  assert.ok(a.vitality>.63&&a.wound<.51)
})
