import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../src/sim/world.ts'
import {protection} from '../src/sim/seasons.ts'
import {distance} from '../src/math.ts'
import {ground,waterLevel} from '../src/terrain.ts'

test('rain sends animals under reachable cover, swells the water and shortens the life of a track',()=>{
  const dry=new World(),wet=new World()
  dry.weather.override=0
  wet.weather.override=1
  for(const w of [dry,wet]){
    w.peace()
    w.tracks.push({type:'step',source:0,x:0,y:.19,z:7,material:'mud',time:0,strength:.66,printedAt:0})
  }
  for(let i=0;i<60*20;i++){
    dry.tick()
    wet.tick()
  }
  const settlers=wet.animals.filter(a=>a.behavior==='shelter'&&wet.seasons.refuges.get(a)?.arrived)
  const protectedOnes=settlers.filter(a=>protection(wet,{x:a.x,y:a.eye,z:a.z})>.3)
  assert.ok(protectedOnes.length>4)
  assert.ok(settlers.some(a=>a.headDown>.46))
  for(const a of protectedOnes){
    const c=wet.seasons.refuges.get(a)!
    assert.ok(distance(a,c.tree)>c.tree.r)
    assert.ok(a.y>waterLevel(a.x,wet.weather.flood))
  }
  assert.ok(wet.weather.flood>.2&&dry.weather.flood===0)
  assert.ok(wet.storms>0)
  assert.ok(dry.tracks.some(e=>e.time===0))
  assert.ok(!wet.tracks.some(e=>e.time===0))
  assert.ok(!dry.animals.some(a=>a.behavior==='shelter'))
})

test('the western herd uses shallow gravel when ash reaches the valley',()=>{
  const w=new World()
  w.peace()
  w.time=448
  const group=w.animals.filter(a=>a.herd===5&&a.kind==='trike')
  const history=new Set<number>()
  let deepest=0
  for(let i=0;i<60*85;i++){
    w.tick()
    w.consume()
    for(const a of group){
      if(a.behavior!=='migrate')continue
      const d=waterLevel(a.x,w.weather.flood)-ground(a.x,a.z)
      deepest=Math.max(deepest,d)
      if(a.z> -33&&a.z< -29&&Math.abs(a.x+74)<9)history.add(a.id)
    }
  }
  assert.equal(history.size,group.length)
  assert.ok(group.every(a=>a.z>0&&w.seasons.journeys.get(a)?.arrived))
  assert.ok(deepest<1.6,'maximum depth '+deepest)
})
