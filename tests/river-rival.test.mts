import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../src/sim/world.ts'
import {neutral} from '../src/sim/animal.ts'
import {angle,bearing,distance} from '../src/math.ts'
import {listenOnBank,riverDanger,shoalBelow} from '../src/sim/shore.ts'
import {actionHint,guidance,quickControls} from '../src/controls/hints.ts'

function ambush(){
  const w=new World()
  for(let i=0;i<2040;i++)w.tick()
  w.consume()
  const a=w.animals[49],b=w.animals[39]
  assert.equal(a.kind,'spino')
  assert.equal(b.kind,'rex')
  w.possess(a.id)
  for(let i=0;i<240&&!riverDanger(w,a);i++)w.tick({...neutral(),focus:i>=28})
  assert.equal(a.interest,b.id)
  assert.ok(shoreClear(w))
  assert.ok(Math.abs(angle(bearing(a,b)-a.yaw))>2.42)
  assert.match(guidance(w,false),/rex/i)
  assert.ok(quickControls(w,false).some(([key,label])=>key==='B'&&label==='Hold to counter'))
  return {w,a,b}
}

function shoreClear(w:World){
  const a=w.playerAnimal
  return a.vitality===1&&shoalBelow(w,a)&&a.action==='none'
}

test('holding the fishing button turns into one physical counter and stops a second bite',()=>{
  const {w,a,b}=ambush()
  const events=w.consume()
  let turned=false,interrupted=false
  for(let i=0;i<389;i++){
    w.tick({...neutral(),focus:i<162,pressed:i===7,primary:i>=7})
    events.push(...w.consume())
    if(a.counter)turned=true
    if(b.wounds.at(-1)?.type==='rake'&&b.action==='bite'&&b.hit&&!b.goal)interrupted=true
  }
  assert.ok(turned&&interrupted)
  assert.ok(a.alive&&b.alive&&b.behavior==='evade')
  assert.equal(events.filter(e=>e.source===a.id&&e.type==='lunge').length,1)
  assert.equal(events.filter(e=>e.attacker===a.id&&e.type==='hit').length,1)
  assert.equal(events.filter(e=>e.source===a.id&&e.type==='hit').length,1)
  assert.ok(!events.some(e=>e.source===a.id&&e.type==='fish'))
})

test('the bank warning leaves steering to the player and a sprint can escape with focus held',()=>{
  const {w,a,b}=ambush()
  const heading=a.yaw
  for(let i=0;i<307;i++){
    w.tick({...neutral(),focus:i<200,run:i>=32,thrust:i>=32?1:0})
    assert.ok(Math.abs(angle(heading-a.yaw))<.035)
  }
  assert.equal(a.vitality,1)
  assert.ok(distance(a,b)>12)
  assert.equal(a.action,'none')
})

test('a quiet approach stays hidden, a noisy rush is remembered briefly and peace clears the warning',()=>{
  const w=new World()
  w.select('spino')
  const a=w.playerAnimal,b=w.animals[39]
  Object.assign(b,a.at(-15),{yaw:a.yaw,speed:3.71,noise:0})
  w.weather.windX=-Math.sin(a.yaw)
  w.weather.windZ=-Math.cos(a.yaw)
  listenOnBank(w,a)
  assert.equal(riverDanger(w,a),undefined)
  b.noise=.92
  listenOnBank(w,a)
  assert.ok(riverDanger(w,a))
  const known={...a.memory}
  b.noise=0
  b.x+=.356
  listenOnBank(w,a)
  assert.deepEqual(riverDanger(w,a),known)
  w.time+=2.6
  assert.equal(riverDanger(w,a),undefined)
  b.noise=.86
  listenOnBank(w,a)
  assert.ok(riverDanger(w,a))
  w.peace()
  assert.equal(riverDanger(w,a),undefined)
  assert.notEqual(actionHint(w)[0],'B')
})

test('breaking off a catch before swallowing releases the same fish without free food',()=>{
  const w=new World()
  w.select('spino')
  const a=w.playerAnimal
  const hunger=a.hunger
  for(let i=0;i<161;i++)w.tick({...neutral(),pressed:i===79,focus:i>54})
  const fish=w.shoals.byId.get(a.catchId)!
  assert.ok(fish&&fish.amount===0)
  w.tick({...neutral(),thrust:-1})
  assert.equal(a.catchId,-1)
  assert.equal(a.action,'none')
  assert.equal(fish.amount,1)
  for(let i=0;i<125;i++)w.tick()
  assert.equal(a.hunger,hunger)
  assert.ok(!w.events.some(e=>e.source===a.id&&e.type==='eat'))
})
