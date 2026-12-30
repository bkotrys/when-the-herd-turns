import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { readRig } from '../tools/measure-rigs.mjs'
import { Rig } from '../src/render/pose.ts'
import { World } from '../src/sim/world.ts'
import { neutral, type Control } from '../src/sim/animal.ts'
import { compatible } from '../src/sim/feeding.ts'
import { distance } from '../src/math.ts'

function waitByCone(){
  const w=new World()
  w.select('raptor')
  const a=w.playerAnimal,m=w.burrows.animals[0]
  const advance=(n:number,c:Partial<Control>={})=>{
    for(let i=0;i<n;i++)w.tick({...neutral(),...c})
  }
  advance(61)
  advance(92,{focus:true})
  assert.equal(a.scentTarget,m)
  assert.ok(a.focus>.99&&m.lost<0)
  return {w,a,m,advance}
}

test('a stalking raptor pins a burrower under its talons, then takes a single bite',async()=>{
  const {w,a,m,advance}=waitByCone()
  const asset=await readRig('velociraptor')
  const rig=new Rig({scene:asset.scene,clips:new Map(asset.animations.map(c=>[c.name,c])),speeds:new Map()},a)
  const hunger=a.hunger
  let talon=Infinity,jaw=Infinity,meals=0,hits=0
  for(let i=0;i<225;i++){
    advance(1,{pressed:i===0,use:i>=70})
    rig.update(w.time)
    for(const e of w.consume()){
      if(e.source!==a.id)continue
      if(e.type==='hit'){
        hits++
        assert.equal(m.lost,w.time)
        assert.ok(m.meal&&compatible(a,m.meal)&&!compatible(w.animals[0],m.meal))
        for(const leg of ['Left','Right']){
          const toe=rig.bones.get(leg+'Foot_End')!.getWorldPosition(new Vector3())
          talon=Math.min(talon,toe.distanceTo(m.meal))
        }
      }else if(e.type==='eat'){
        meals++
        jaw=rig.bones.get('Jaw_End')!.getWorldPosition(new Vector3()).distanceTo(m.meal!)
      }
    }
  }
  assert.ok(talon<.187&&jaw<.023,JSON.stringify({talon,jaw}))
  assert.equal(hits,1)
  assert.equal(meals,1)
  assert.equal(m.meal?.amount,0)
  assert.ok(hunger>a.hunger&&!compatible(a,m.meal!))
})

test('running in on the same line gives the animal time to dive into cover',()=>{
  const {m,a,advance}=waitByCone()
  advance(70,{thrust:1,run:true})
  advance(96)
  assert.ok(m.lost<0&&m.burrow===1&&distance(m,m.den)<.25)
  assert.ok(!m.meal&&a.hunger>.3)
})

test('peace during a leap prevents a kill',()=>{
  const {m,a,w,advance}=waitByCone()
  advance(1,{pressed:true})
  advance(36)
  assert.equal(a.action,'pounce')
  w.peace()
  advance(90)
  assert.ok(!m.meal&&m.lost<0)
})
