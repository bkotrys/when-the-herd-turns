import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../src/sim/world.ts'
import {neutral} from '../src/sim/animal.ts'
import {tips} from '../src/sim/tails.ts'
import {tailSamples} from '../tools/tails.mjs'

test('both club lobes and four spike tips follow their skinned surfaces through the arc',async()=>{
  for(const kind of ['anky','stego']){
    const {a,pose}=await tailSamples(kind)
    let maximum=0,count=0
    for(let i=290;i<727;i+=2){
      const onMesh=pose(i/1000)
      const points=tips(a)
      if(!points.length)continue
      assert.equal(points.length,onMesh.length)
      for(const [j,p] of points.entries()){
        maximum=Math.max(maximum,onMesh[j].distanceTo(p))
        count++
      }
    }
    assert.ok(count>=295&&maximum<.022,JSON.stringify({kind,count,maximum}))
  }
})

function defend(kind:'anky'|'stego',strike:number,player=true){
  const w=new World()
  const animal=w.animals.find(b=>b.kind===kind)!
  if(player)w.select(kind)
  const attacker=w.animals.find(b=>b.kind==='rex'&&b.herd===animal.herd+2)!
  const club=kind==='anky'
  const blows:number[]=[]
  for(let i=0;i<536;i++){
    const c=neutral()
    if(player){
      c.primary=club?i>=147&&i<strike:i===strike
      c.pressed=i===(club?147:strike)
      c.release=i===(club?strike:strike+1)
    }
    w.tick(c)
    for(const e of w.consume())if(e.type==='hit'&&e.source===attacker.id)blows.push(i)
  }
  return {animal,attacker,blows}
}

test('absorb a bite behind armour and counter on the way back without a second hit',()=>{
  const {animal,attacker,blows}=defend('anky',321)
  assert.ok(animal.vitality>.94&&animal.vitality<1)
  assert.ok(blows.length===1&&blows[0]>321+1.89*60*.56)
  assert.ok(attacker.vitality<.74&&attacker.behavior==='evade')
})

test('the spike swing rewards timing and a miss leaves the animal exposed',()=>{
  const early=defend('stego',349)
  assert.equal(early.blows.length,0)
  assert.ok(early.animal.vitality<.7)
  const onTime=defend('stego',419)
  assert.equal(onTime.blows.length,1)
  assert.equal(onTime.animal.vitality,1)
  assert.equal(onTime.attacker.behavior,'evade')
  for(const kind of ['anky','stego'] as const){
    const autonomous=defend(kind,0,false)
    assert.equal(autonomous.blows.length,1)
    assert.ok(autonomous.animal.vitality>.91)
  }
})
