import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../src/sim/world.ts'
import {neutral, type Control} from '../src/sim/animal.ts'
import {fatal} from '../src/sim/actions.ts'
import {ground, surface} from '../src/terrain.ts'
import {heating,vents} from '../src/sim/air.ts'
import {distance} from '../src/math.ts'

const fly=(w:World,ticks:number,change:Partial<Control>={})=>{
  const c={...neutral(),...change}
  for(let i=0;i<ticks;i++)w.tick(c)
}

function enter(wait:number,steer=0){
  const w=new World()
  fly(w,wait)
  assert.ok(w.select('ptera'))
  assert.equal(w.player,7)
  fly(w,61,{climb:-1,steer})
  fly(w,1,{pressed:true})
  return w
}

test('fish scatter on bill contact and the same flyer completes a swallow after a transfer',()=>{
  const w=enter(15)
  const a=w.playerAnimal
  const hunger=a.hunger,thirst=a.thirst
  fly(w,56)
  const f=w.shoals.byId.get(a.catchId)
  assert.ok(f)
  assert.equal(f.amount,0)
  assert.ok(w.shoals.pools[f.shoal].school.some(n=>n!==f&&n.startle>.25))
  assert.equal(a.hunger,hunger)
  assert.ok(w.select('rex'))
  fly(w,149)
  const events=w.events.filter(e=>e.source===7).map(e=>e.type)
  assert.deepEqual(events.filter(e=>e!=='wing'),['lunge','splash','fish','eat'])
  assert.ok(a.hunger<hunger-.23&&a.thirst<thirst-.18)
  assert.equal(a.catchId,-1)
  assert.ok(a.air&&a.y>a.waterLine+.9)
  assert.equal(f.amount,0)
})

test('off course or switching to peaceful in mid-dive leaves the school intact',()=>{
  const off=enter(15,.19)
  fly(off,117)
  assert.ok(off.events.some(e=>e.source===7&&e.type==='splash'))
  assert.equal(off.playerAnimal.catchId,-1)
  // A spinosaur can be fishing independently in the far lagoon.
  function intact(w:World){
    const nearby=w.shoals.fish.filter(f=>distance(f,w.playerAnimal)<65)
    assert.ok(nearby.length>12)
    assert.ok(nearby.every(f=>f.amount===1))
    assert.ok(!w.events.some(e=>e.source===7&&e.type==='fish'))
  }
  intact(off)
  const on=enter(15)
  fly(on,36)
  assert.equal(on.playerAnimal.action,'fish')
  on.peace()
  fly(on,132,{pressed:true})
  assert.equal(on.playerAnimal.catchId,-1)
  intact(on)
})

test('a fallen pterosaur cannot carry a live catch into its death pose',()=>{
  const w=enter(15)
  fly(w,56)
  const a=w.playerAnimal
  assert.ok(a.catchId>=0)
  fatal(w,a)
  fly(w,145)
  assert.equal(a.catchId,-1)
  assert.equal(w.observer,true)
  assert.equal(w.playerAnimal.alive,true)
  assert.ok(!w.events.some(e=>e.source===7&&e.type==='eat'))
})

test('moving schools keep a single spatial index, remain off the bottom and break the surface',()=>{
  const w=new World()
  const beginning=w.shoals.fish.map(f=>({x:f.x,z:f.z}))
  let highest=0
  for(let n=0;n<21;n++){
    fly(w,25)
    for(const f of w.shoals.fish){
      assert.ok(f.y>ground(f.x,f.z))
      assert.equal(w.habitat.food[f.id],f)
      let count=0
      w.habitat.forage.near(f.x,f.z,.01,o=>{if(o===f)count++})
      assert.equal(count,1)
      highest=Math.max(highest,f.y-surface(f.x,f.z,w.time,w.weather.flood))
    }
  }
  assert.ok(highest>.042)
  assert.ok(w.shoals.fish.filter((f,i)=>distance(f,beginning[i])>1).length>100)
})

test('unpowered flight gains height over sunny sand and sinks over the cold channel',()=>{
  function cross(shift:number){
    const w=new World()
    w.time=58
    const v=w.weather
    v.update(w.time,w.time)
    const vent=vents[8]
    const b=w.animals[7]
    w.possess(b.id)
    const h=11
    b.x=vent.x+.276*v.wind*v.windX*h-6
    b.z=vent.z+.276*v.wind*v.windZ*h+shift
    b.y=vent.y+h
    b.speed=9.5
    b.yaw=Math.PI*.5
    const y=b.y
    fly(w,75)
    return {gain:b.y-y,lift:b.lift,flap:b.flap}
  }
  const warm=cross(0),cool=cross(16)
  assert.ok(warm.gain>1.4&&warm.lift>2.9&&warm.flap<.15)
  assert.ok(cool.gain<-.46&&cool.lift<.8)
  const v=new World().weather
  v.update(58,58)
  const sun=heating(v)
  v.override=1
  v.update(59,1)
  assert.ok(heating(v)<sun*.05)
})
