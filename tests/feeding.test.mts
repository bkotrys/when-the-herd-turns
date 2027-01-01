import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ground} from '../src/terrain.ts'
import {World} from '../src/sim/world.ts'
import {Animal, neutral} from '../src/sim/animal.ts'
import {compatible, findMeal, sipAt, startEating} from '../src/sim/feeding.ts'
import {fatal} from '../src/sim/actions.ts'
import {species} from '../src/sim/species.ts'

test('each diet excludes the other three and an exhausted source',()=>{
  const w=new World()
  const items=[...(['fern','crown','fish'] as const).map(type=>w.habitat.food.find(f=>f.type===type)!),
    w.habitat.place('carrion',1,21,1,1)]
  const foods={rex:'carrion',trike:'fern',ptera:'fish',raptor:'carrion',brachio:'crown',
    anky:'fern',para:'fern',stego:'fern',spino:'fish'}
  for(const kind of species){
    const a=w.animals.find(b=>b.kind===kind)!
    for(const f of items){
      assert.equal(compatible(a,f),foods[kind]===f.type)
      assert.equal(compatible(a,{...f,amount:0}),false)
      assert.equal(compatible(a,{...f,amount:.5}),false)
    }
  }
})

test('crop until only a stem remains, let fresh growth return',()=>{
  const w=new World()
  const a=new Animal(0,'trike',-5.8,13.04,Math.PI)
  w.animals=[a]
  const fern=findMeal(w,a)!
  assert.equal(fern.type,'fern')
  a.hunger=.93
  const eat={...neutral(),use:true}
  let eaten=0
  for(let i=0;i<719;i++){
    w.tick(eat)
    eaten+=w.consume().filter(e=>e.type==='eat').length
  }
  assert.equal(eaten,3)
  assert.equal(a.hunger,0)
  assert.equal(fern.amount,0)
  assert.equal(findMeal(w,a),undefined)
  assert.equal(a.action,'none')
  for(let i=0;i<4050;i++)w.tick()
  assert.ok(fern.amount>=1&&fern.amount<fern.initial)
  assert.equal(findMeal(w,a),fern)
})

test('an unsuitable canopy and food behind a trunk do not trigger eating',()=>{
  const w=new World()
  const a=w.animals[5]
  const bough=w.habitat.food[1]
  assert.equal(findMeal(w,a),bough)
  const y=bough.y
  bough.y+=5
  assert.equal(findMeal(w,a),undefined)
  bough.y=y
  w.habitat.solid.add({...w.habitat.obstacles[0],x:14,z:-18.79,y:0})
  assert.equal(findMeal(w,a),undefined)
})

test('feet in the water alone cannot satisfy thirst. A drink can be interrupted',()=>{
  const w=new World()
  const a=new Animal(0,'rex',0,6.6,0)
  w.animals=[a]
  assert.ok(ground(a.x,a.z)<0)
  assert.equal(sipAt(w,a),undefined)
  a.yaw=Math.PI
  assert.ok(sipAt(w,a))
  assert.equal(startEating(w,a,'food'),false)
  assert.equal(startEating(w,a,'water'),true)
  a.z=12.7
  a.y=ground(a.x,a.z)
  const before=a.thirst
  a.residue=1
  for(let i=0;i<268;i++)w.tick()
  assert.equal(a.thirst,before)
  assert.ok(a.residue>.8)
  a.z=7.44
  a.y=ground(a.x,a.z)
  assert.equal(startEating(w,a),true)
  for(let i=0;i<268;i++)w.tick()
  assert.equal(a.thirst,0)
  assert.ok(a.residue<.13)
  assert.equal(w.consume().filter(e=>e.type==='drink').length,1)
})

test('a scavenger can eat at a rib but never from the other bank',()=>{
  const w=new World()
  const a=new Animal(0,'raptor',0,15,Math.PI)
  const b=new Animal(1,'trike',0,13.96,Math.PI,.56)
  w.animals=[a,b]
  fatal(w,b)
  for(let i=0;i<170;i++)w.tick()
  const rib=w.habitat.food[b.carcass]
  assert.equal(findMeal(w,a),rib)
  assert.ok(startEating(w,a,'food'))
  for(let i=0;i<120;i++)w.tick()
  assert.ok(a.hunger<.1&&b.eaten>0&&b.scavenged>0)
  assert.equal(rib.amount,rib.initial-1)
  a.z=-15
  assert.equal(startEating(w,a,'food'),false)
})
