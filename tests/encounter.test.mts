import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World, step} from '../src/sim/world.ts'
import {neutral, type Control} from '../src/sim/animal.ts'
import {advanceAction, startAttack} from '../src/sim/actions.ts'
import {distance} from '../src/math.ts'
import {species} from '../src/sim/species.ts'

function hold(w:World,ticks:number,keys:Partial<Control>={}){
  const c={...neutral(),...keys}
  for(let f=0;f<ticks;f++)w.tick(c)
}

test('the first minute is live, not a forced attack',()=>{
  const w=new World()
  const [rex,adult,calf]=w.animals
  const p={x:rex.x,z:rex.z}
  const tree=w.habitat.food[1]
  hold(w,480)
  assert.equal(rex.vitality,1)
  assert.equal(adult.behavior,'watch')
  assert.ok(calf.z<-.6)
  assert.equal(tree.amount,tree.initial-1)
  hold(w,3120)
  assert.ok(adult.z<-9)
  assert.equal(rex.vitality,1)
  assert.ok(distance(rex,p)<.01)
  assert.ok(w.animals.every(a=>Number.isFinite(a.x+a.y+a.z+a.yaw)))
})

test('noise provokes the defender while a slow approach leaves the calf undisturbed',()=>{
  const quiet=new World(),rush=new World()
  hold(quiet,60)
  hold(rush,60)
  hold(quiet,87,{thrust:1,creep:true})
  hold(rush,87,{thrust:1,run:true})
  assert.equal(quiet.animals[1].behavior,'watch')
  assert.equal(quiet.animals[2].behavior,'watch')
  assert.equal(rush.animals[1].behavior,'defend')
  assert.equal(rush.animals[1].action,'brace')
  assert.equal(rush.animals[2].behavior,'evade')
})

test('identity, velocity and a past decision survive both changes of sides',()=>{
  const w=new World()
  const [rex,guardian]=w.animals
  hold(w,60)
  hold(w,87,{thrust:1,run:true})
  hold(w,6)
  const footprint=w.tracks.find(t=>t.source===rex.id)
  assert.ok(footprint)
  const state=[guardian.x,guardian.z,guardian.elapsed,guardian.alert,guardian.stride,guardian.hunger]
  const before=rex.z,velocity=rex.speed
  w.possess(guardian.id)
  assert.equal(w.playerAnimal,guardian)
  assert.deepEqual([guardian.x,guardian.z,guardian.elapsed,guardian.alert,guardian.stride,guardian.hunger],state)
  assert.equal(rex.speed,velocity)
  hold(w,58,{primary:true})
  assert.ok(rex.z<before-3)
  assert.equal(rex.interest,guardian.id)
  hold(w,1,{release:true})
  assert.equal(guardian.action,'charge')
  hold(w,89)
  assert.ok(rex.vitality<1)
  assert.equal(guardian.vitality,1)
  const health=rex.vitality
  const hits=w.consume().filter(e=>e.source===rex.id&&e.type==='hit')
  assert.equal(hits.length,1)
  const flyers=w.animals.filter(a=>a.alive&&a.kind==='ptera')
  const closest=flyers.sort((a,b)=>distance(a,guardian)-distance(b,guardian))[0]
  assert.ok(w.select('ptera'))
  assert.equal(w.playerAnimal,closest)
  assert.ok(distance(closest,guardian)<15)
  const then=w.time
  hold(w,69)
  assert.ok(w.select('rex'))
  assert.equal(w.playerAnimal,rex)
  assert.equal(rex.vitality,health)
  assert.ok(w.time>then+1)
  assert.ok(w.tracks.includes(footprint))
  assert.ok(rex.wounds.length>0)
})

test('a rush around the right flank can reach and consume prey',()=>{
  const w=new World()
  const [rex,,young]=w.animals
  const azimuth=rex.yaw-46*.00315
  hold(w,1)
  hold(w,160,{thrust:1,run:true,azimuth})
  hold(w,1,{pressed:true,thrust:1,azimuth})
  hold(w,24,{thrust:1,azimuth})
  hold(w,90)
  assert.equal(young.alive,false)
  assert.equal(w.possess(young.id),false)
  const reserve=rex.hunger,body=w.habitat.food[young.carcass]
  hold(w,88,{use:true})
  assert.equal(rex.action,'eat')
  assert.ok(rex.hunger<reserve)
  assert.equal(body.amount,body.initial-1)
  assert.ok(young.eaten>0&&young.eaten<1)
})

test('a single jaw closure can miss, graze or hit exactly once',()=>{
  function strike(dx:number){
    const w=new World()
    w.animals.length=2
    const [hunter,prey]=w.animals
    Object.assign(hunter,{x:0,z:13,y:1.04,yaw:Math.PI})
    Object.assign(prey,{x:dx,z:8.2,y:.98,yaw:Math.PI/2})
    startAttack(w,hunter)
    for(let i=0;i<80;i++)advanceAction(w,hunter,step)
    return {hits:w.events.filter(e=>e.type==='hit').length,damage:1-prey.vitality}
  }
  const clean=strike(0)
  const graze=strike(2.5)
  const miss=strike(3.2)
  assert.deepEqual(miss,{hits:0,damage:0})
  assert.equal(clean.hits,1)
  assert.equal(graze.hits,1)
  assert.ok(clean.damage>graze.damage&&graze.damage>0)
})

test('rapid changes, repeated numbers, observing and possession keep one identity',()=>{
  const w=new World()
  const count=w.animals.length
  w.select('trike')
  const id=w.player
  w.select('trike')
  assert.notEqual(w.player,id)
  for(let i=0;i<27;i++){
    const kind=species[i%species.length]
    w.select(kind)
    assert.equal(w.playerAnimal.kind,kind)
    w.tick()
    assert.equal(w.animals.length,count)
    assert.equal(w.observer,false)
  }
  const current=w.player
  w.observe()
  hold(w,30)
  assert.equal(w.observer,true)
  w.observe()
  assert.equal(w.player,current)
  w.observe()
  assert.equal(w.possess(0),true)
  assert.equal(w.observer,false)
  assert.equal(w.player,0)
})
