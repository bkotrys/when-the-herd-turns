import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {World} from '../src/sim/world.ts'
import {neutral,type Signal} from '../src/sim/animal.ts'
import {surface,ground} from '../src/terrain.ts'
import {Wakes} from '../src/render/wakes.ts'
import {Shallows,type Crossing} from '../src/render/wading.ts'
import {make} from '../tools/gait.mjs'

test('the current wraps still legs and the wake follows the shank in swing',async()=>{
  const w=new World(),a=w.animals[3],rig=await make(a.kind,a)
  const water=new Shallows(),pt=new Vector3()
  let jets=0,peak=0,cross=0
  for(let i=0;i<438;i++){
    const c=neutral()
    if(i>=60&&i<147){c.thrust=1;c.run=true}
    if(i===153)w.possess(1)
    if(i>=164){c.primary=true;c.pressed=i===164;c.call=i===179}
    w.tick(c)
    w.consume()
    rig.update(w.time,true,1)
    const wet:Crossing[]=[],events:Signal[]=[]
    water.update(w,a,rig.feet,events,wet)
    if(i===0){
      assert.equal(wet.length,4)
      assert.ok(wet.every(r=>Math.abs(r.yaw-Math.PI/2)<.001&&r.speed<.5))
      assert.equal(events.length,0)
    }
    const replay:Crossing[]=[],extra:Signal[]=[]
    water.update(w,a,rig.feet,extra,replay)
    assert.equal(extra.length,0)
    assert.deepEqual(replay,wet)
    for(const e of events){
      if(e.type!=='stroke')continue
      const leg=rig.feet.legs[e.foot!]
      pt.setFromMatrixPosition(leg.foot.matrixWorld)
      assert.ok(Math.abs(e.y-surface(pt.x,pt.z,w.time,w.weather.flood))<.001)
      assert.ok(e.y>ground(e.x,e.z))
      assert.ok(wet.some(r=>r.x===e.x&&r.z===e.z&&Math.cos(r.yaw-e.yaw!)<-.99))
      if(Math.abs(Math.cos(e.yaw!))>.35)cross++
      peak=Math.max(peak,e.strength)
      jets++
    }
  }
  assert.ok(cross>=3&&peak>.5&&jets>=15,[cross,peak,jets].join(', '))
  // Returning from culling must not invent a sweep between poses.
  w.time+=1
  a.x+=2
  rig.update(w.time,true,1)
  const extra:Signal[]=[]
  water.update(w,a,rig.feet,extra)
  assert.equal(extra.length,0)
})

function field(){
  const w=new World(),c=new PerspectiveCamera()
  const wakes=new Wakes({params:{worldNoise:{value:null}}})
  w.animals.length=0
  return {w,c,wakes}
}

test('the delayed crests of a rolling fall enter the wake field in order',()=>{
  const {w,c,wakes}=field()
  const fall:Signal={x:0,y:0,z:0,time:w.time,type:'collapse',source:0,strength:.8,length:1.6,material:'water'}
  function count(){
    let n=0
    for(let i=0;i<wakes.quads.geometry.instanceCount;i++)if(wakes.impulses.getY(i)===0)n++
    return n
  }
  wakes.update(w,c,[fall])
  assert.equal(wakes.waves.length,5)
  assert.equal(count(),1)
  w.time+=.033
  wakes.update(w,c,[])
  assert.equal(count(),3)
  w.time+=.034
  wakes.update(w,c,[])
  assert.equal(count(),5)
  w.time+=6.2
  wakes.update(w,c,[])
  assert.equal(wakes.waves.length,0)
})

test('old spray cannot hide a new impact, and fades before the landing wave',()=>{
  const {w,c,wakes}=field()
  const n=wakes.origins.count
  const spray:Signal={x:1,y:0,z:0,time:w.time,type:'stroke',source:0,strength:.8,foot:1}
  wakes.update(w,c,Array(n+7).fill(spray))
  w.time+=.09
  const step:Signal={...spray,type:'step',material:'water',time:w.time,x:4,z:1}
  wakes.update(w,c,[step])
  assert.equal(wakes.quads.geometry.instanceCount,n)
  assert.ok(Array.from({length:n},(_,i)=>wakes.origins.getX(i)).includes(step.x))
  w.time+=1.55
  wakes.update(w,c,[])
  assert.equal(wakes.waves.length,1)
  assert.equal(wakes.waves[0].x,step.x)
})
