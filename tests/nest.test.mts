import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../src/sim/world.ts'
import {neutral} from '../src/sim/animal.ts'
import {compatible} from '../src/sim/feeding.ts'
import {ground} from '../src/terrain.ts'
import {distance} from '../src/math.ts'
import {Rig} from '../src/render/pose.ts'
import {Vector3} from 'three'
import {readRig} from '../tools/measure-rigs.mjs'

test('the same egg can be turned by AI and player, opens once and produces an inhabitable chick',async()=>{
  const w=new World()
  const n=w.broods.list[0],parent=w.animals[n.guardian]
  const before=w.animals.length
  const count=n.eggs
  const m=await readRig('velociraptor')
  const rig=new Rig({scene:m.scene,clips:new Map(m.animations.map(c=>[c.name,c])),speeds:new Map()},parent)
  const tip=new Vector3()
  let turns=0
  for(let i=0;i<1012;i++){
    if(i===183){
      assert.ok(turns>0)
      w.select('raptor')
      w.select('raptor')
      assert.equal(w.player,n.guardian)
    }
    const last=n.lastTurn,eggs=n.eggs
    w.tick({...neutral(),use:i>183})
    rig.update(w.time)
    if(last!==n.lastTurn){
      assert.ok(parent.goal)
      assert.equal(parent.action,'tend')
      rig.bones.get('Jaw_End')!.getWorldPosition(tip)
      assert.ok(tip.distanceTo(parent.goal)<.05)
      turns++
    }
    if(eggs!==n.eggs){
      assert.equal(n.eggs,count-1)
      assert.ok(n.crack>0&&n.chick<0)
    }
  }
  assert.ok(turns>=6)
  assert.equal(w.animals.length,before+1)
  assert.equal(n.eggs,count-1)
  const egg=w.habitat.food[n.opened]
  const chick=w.animals[n.chick]
  assert.equal(chick.kind,parent.kind)
  assert.equal(chick.parent,parent.id)
  assert.ok(distance(chick,egg)<.04&&chick.y>ground(chick.x,chick.z)+.018)
  assert.ok(w.possess(chick.id))
  const size=chick.size
  for(let i=0;i<160;i++)w.tick({...neutral(),thrust:1})
  assert.ok(chick.size>size)
  assert.ok(distance(chick,egg)>.64)
  assert.ok(parent.alive)
  assert.equal(w.animals.length,before+1)
  w.time+=60
  for(let i=0;i<24;i++)w.tick()
  assert.equal(egg.amount,0)
})

function raid(){
  const w=new World()
  const n=w.broods.list[1],a=w.animals[6],p=w.animals[n.guardian]
  const egg=n.eggshells[0]
  a.x=egg.x
  a.z=egg.z-a.species.feedReach
  a.y=ground(a.x,a.z)
  a.yaw=0
  p.x=egg.x-.1
  p.z=egg.z+5
  p.y=ground(p.x,p.z)
  p.yaw=Math.PI
  p.crossing=null
  w.possess(a.id)
  a.hunger=.93
  return {w,n,a,p,egg}
}

test('a different species can raid the nest, alert its parent and actually consume one egg',()=>{
  const {w,n,a,p,egg}=raid()
  assert.equal(compatible(a,w.broods.list[0].eggshells[0]),false)
  assert.equal(compatible(w.animals[0],egg),false)
  assert.equal(compatible(a,egg),true)
  const count=n.eggs
  for(let i=0;i<68;i++)w.tick({...neutral(),use:i===0})
  assert.equal(egg.amount,0)
  assert.equal(n.eggs,count-1)
  assert.ok(a.hunger<.59)
  assert.equal(p.interest,a.id)
  assert.equal(p.behavior,'defend')
  assert.ok(w.events.some(e=>e.source===p.id&&e.type==='alarm'))
})

test('peaceful observation interrupts a nest raid and prevents another one',()=>{
  const {w,n,a,egg}=raid()
  const eggs=n.eggs
  w.tick({...neutral(),use:true})
  assert.equal(a.action,'eat')
  w.peace()
  for(let i=0;i<130;i++)w.tick({...neutral(),use:true})
  assert.equal(egg.amount,1)
  assert.equal(n.eggs,eggs)
  assert.equal(a.hunger,.93)
  assert.equal(a.action,'none')
})
