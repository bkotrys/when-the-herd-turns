import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {readRig} from '../tools/measure-rigs.mjs'
import {Rig} from '../src/render/pose.ts'
import {Runoff} from '../src/render/runoff.ts'
import {strikePoint} from '../src/sim/anatomy.ts'
import {Animal,neutral,type Signal,type Control} from '../src/sim/animal.ts'
import {World} from '../src/sim/world.ts'
import {distance} from '../src/math.ts'

const model=await readRig('spinosaurus')
const animate=(a:Animal)=>new Rig({
  scene:model.scene,clips:new Map(model.animations.map(c=>[c.name,c])),speeds:new Map()
},a)

function advance(w:World,ticks:number,keys:Partial<Control>={}){
  for(let n=0;n<ticks;n++)w.tick({...neutral(),...keys})
}

test('the same moving flank is taken in the jaws and swallowed after leaving the fisher',()=>{
  const w=new World()
  assert.ok(w.select('spino'))
  const a=w.playerAnimal
  const rig=animate(a)
  const hunger=a.hunger
  const runoff=new Runoff(),visual:Signal[]=[]
  let grip=0
  for(let i=0;i<164;i++){
    w.tick({...neutral(),pressed:i===79,focus:i>54})
    rig.update(w.time)
    runoff.update(w,rig,visual)
    if(a.catchId>=0){
      const high=rig.bones.get('Head_End')!.getWorldPosition(new Vector3())
      const low=rig.bones.get('Jaw_End')!.getWorldPosition(new Vector3())
      assert.ok(a.goal)
      assert.ok(low.lerp(high,.47).distanceTo(a.goal)<.023)
      grip++
    }
  }
  assert.ok(grip>11)
  const f=w.shoals.byId.get(a.catchId)!
  assert.ok(f&&f.amount===0&&f.lastBite>w.time-.52)
  assert.equal(a.hunger,hunger)
  w.select('spino')
  assert.notEqual(w.player,a.id)
  for(let i=0;i<132;i++){
    w.tick()
    rig.update(w.time)
    runoff.update(w,rig,visual)
  }
  assert.ok(visual.some(e=>e.type==='drip'))
  assert.ok(a.hunger<hunger-.36&&a.catchId===-1)
  assert.deepEqual(w.events.filter(e=>e.source===a.id&&e.type!=='breath').map(e=>e.type),
    ['splash','fish','eat'])
})

test('noisy approach, drinking and a peaceful switch cannot consume a swimming fish',()=>{
  for(const action of ['rush','drink','peace']){
    const w=new World()
    w.select('spino')
    const a=w.playerAnimal
    const hunger=a.hunger,thirst=a.thirst
    advance(w,79,action==='rush'?{run:true,thrust:1}:{})
    advance(w,1,action==='drink'?{use:true}:{pressed:true})
    advance(w,38)
    assert.equal(a.action,action==='drink'?'drink':'fish')
    if(action==='peace')w.peace()
    advance(w,198)
    const events=w.events.filter(e=>e.source===a.id)
    assert.equal(a.hunger,hunger)
    assert.equal(a.catchId,-1)
    assert.ok(!events.some(e=>e.type==='fish'))
    assert.equal(events.some(e=>e.type==='splash'),action==='rush')
    assert.equal(a.thirst<thirst,action==='drink')
    assert.ok(w.shoals.fish.filter(f=>distance(f,a)<14).every(f=>f.amount===1))
  }
})

test('paddling a lagoon uses the tail, does not plant feet and leaves a wake',()=>{
  const w=new World()
  w.select('spino')
  w.select('spino')
  const a=w.playerAnimal
  const rig=animate(a),runoff=new Runoff(),events:Signal[]=[]
  const origin={x:a.x,z:a.z}
  for(let i=0;i<285;i++){
    advance(w,1,{thrust:1,run:true})
    rig.update(w.time)
    runoff.update(w,rig,events)
  }
  assert.ok(a.swim>.964&&distance(a,origin)>15&&a.speed<4.8)
  assert.ok(Math.abs((a.waterLine-a.y)/a.size-a.species.wade)<.081)
  assert.ok(!w.events.some(e=>e.source===a.id&&e.type==='step'))
  assert.ok(events.filter(e=>e.type==='stroke').length>=6)
})

test('both forelimbs follow the hand sockets, with one contact or a clean miss on shore',()=>{
  const hand=new Animal(49,'spino',0,0,0)
  const rig=animate(hand)
  hand.do('slash',1.936)
  hand.y=0
  for(let n=262;n<=590;n++){
    if(n>354&&n<496)continue
    hand.elapsed=.001*n*hand.duration
    rig.update(hand.elapsed)
    const point=rig.bones.get((n<400?'Left':'Right')+'Hand_End')!.getWorldPosition(new Vector3())
    assert.ok(point.distanceTo(strikePoint(hand))<.072)
  }
  for(const side of [.1,-1.19,2.4]){
    const w=new World()
    const a=new Animal(0,'spino',-1.6,18.3,0)
    const b=new Animal(1,'trike',a.x+side,a.z+4,Math.PI)
    w.animals=[a,b]
    b.thinkAt=10
    advance(w,7)
    advance(w,1,{pressed:true})
    assert.equal(a.action,'slash')
    advance(w,133)
    const hits=w.events.filter(e=>e.type==='hit')
    assert.equal(hits.length,side>2?0:1)
    assert.equal(b.vitality<1,side<2)
    if(hits.length)assert.equal(hits[0].time>1,side<0)
  }
})
