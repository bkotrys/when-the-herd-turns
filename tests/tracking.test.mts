import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../src/sim/world.ts'
import {dangerAhead,freshness,investigate,spoor,woundedTrail} from '../src/sim/tracking.ts'
import {quickControls} from '../src/controls/hints.ts'
import {distance} from '../src/math.ts'
import {surface} from '../src/terrain.ts'
import {neutral,type Signal} from '../src/sim/animal.ts'

test('the defender reads an actual footprint from the pursuit, independent of the current rex position',()=>{
  const w=new World()
  const [hunter,adult]=w.animals
  for(let i=0;i<431;i++){
    if(i===202)w.possess(adult.id)
    const rush=i>=108&&i<195
    w.tick({...neutral(),thrust:rush?1:0,run:rush,primary:i>=224&&i<261,release:i===261,focus:i>=349})
  }
  const mark=adult.reading
  assert.ok(mark&&w.tracks.includes(mark))
  assert.equal(mark.source,hunter.id)
  assert.ok(mark.time<w.time&&mark.time>202/60)
  w.tracks=[mark]
  hunter.x+=103
  assert.equal(spoor(w,adult),mark)
  adult.yaw+=Math.PI
  assert.equal(spoor(w,adult),undefined)
  adult.yaw-=Math.PI
  w.erosion+=43
  assert.equal(spoor(w,adult),undefined)
  w.tick()
  assert.equal(adult.reading,undefined)
})

test('tracks can extend the line of search without renewing memory or revealing the quarry',()=>{
  const w=new World()
  const [hunter,adult]=w.animals
  hunter.interest=adult.id
  hunter.seenAt=.8
  hunter.memory={x:-1,z:15}
  w.time=1.5
  w.erosion=1.5
  const mark:Signal={x:-1,y:1,z:14,strength:.8,type:'step',source:adult.id,
    time:1,printedAt:1,material:'mud'}
  w.tracks=[{...mark,time:.71}]
  assert.equal(investigate(w,hunter),undefined)
  w.tracks.push(mark,{...mark,source:2,time:1.13})
  assert.equal(investigate(w,hunter),mark)
  w.peaceful=true
  assert.equal(investigate(w,hunter),undefined)
  w.peaceful=false
  w.erosion+=43
  assert.equal(investigate(w,hunter),undefined)
  w.erosion=7.21
  w.time=7.21
  assert.equal(investigate(w,hunter),undefined)
  assert.equal(hunter.seenAt,.8)
})

function encounter(){
  const w=new World(),[rex,,,,adult]=w.animals
  const heading=rex.yaw+.00315*74
  for(let i=0;i<722;i++){
    w.tick({...neutral(),thrust:i<237?1:i<352?-1:0,run:i<237,azimuth:i<237?heading:undefined,
      pressed:i===189,primary:i>=189&&i<370,release:i===370})
  }
  return {w,rex,adult}
}

test('following a wounded animal crosses the river on real marks and looks up at the next threat',()=>{
  const {w,rex,adult}=encounter()
  assert.ok(quickControls(w,false).some(([k])=>k==='F'))
  const first=woundedTrail(w,rex)!
  assert.ok(first&&first.stain&&first.source===adult.id)
  let offered=false,raised=false
  const found=new Set<Signal>()
  for(let i=722;i<1860;i++){
    w.tick({...neutral(),focus:true,thrust:i>=759?1:0})
    if(rex.reading?.stain){
      assert.equal(rex.scentTarget,rex.reading.stain)
      assert.equal(rex.reading.source,adult.id)
      found.add(rex.reading)
      if(i%30===0&&quickControls(w,false).some(([k])=>k==='FW'))offered=true
    }else if(dangerAhead(w,rex)&&distance(adult,rex)<10&&i>1300)raised=true
  }
  assert.ok(offered&&raised)
  assert.ok(found.size>=6)
  assert.ok(rex.z<-25)
  for(const trace of found){
    assert.ok(w.tracks.includes(trace))
    assert.equal(trace.side,adult.woundSide)
    const p=trace.stain!
    assert.ok(p.y>surface(p.x,p.z,trace.time,0))
    assert.notEqual(trace.material,'water')
    assert.notEqual(trace.material,'wood')
  }
  w.tick()
  assert.equal(rex.reading,undefined)
})

test('a scent mark stays on the bank through a switch, and a downpour erases it',()=>{
  const {w,rex,adult}=encounter()
  const t=woundedTrail(w,rex)!
  const copy={...t.stain!}
  assert.ok(freshness(w,t)>.26)
  w.tick({...neutral(),focus:true})
  assert.equal(rex.followed?.id,adult.id)
  w.possess(adult.id)
  assert.equal(rex.followed,undefined)
  assert.equal(rex.reading,undefined)
  adult.x+=93
  w.possess(rex.id)
  assert.deepEqual(t.stain,copy)
  assert.equal(woundedTrail(w,rex),t)
  w.tick({...neutral(),focus:true})
  assert.equal(rex.followed?.id,adult.id)
  w.peace()
  assert.equal(rex.followed,undefined)
  assert.equal(rex.scentTarget,null)
  assert.equal(woundedTrail(w,rex),undefined)
  w.peace()
  w.weather.override=1
  for(let i=0;i<410;i++)w.tick()
  assert.equal(freshness(w,t),0)
  assert.equal(woundedTrail(w,rex),undefined)
})

test('a footprint is still legible after its scent fades and in peaceful mode',()=>{
  const w=new World(),[rex,adult]=w.animals
  const p=rex.at(rex.species.skull+3.16,0)
  const t:Signal={...p,source:adult.id,type:'step',strength:1,time:w.time,
    printedAt:w.erosion,material:'mud',stain:{...p,strength:.51,turn:0}}
  w.tracks=[t]
  assert.equal(spoor(w,rex),t)
  w.peace()
  const mark=spoor(w,rex)
  assert.equal(mark?.source,adult.id)
  assert.equal(mark?.stain,undefined)
  w.peace()
  w.erosion+=39
  assert.ok(freshness(w,t)<.086)
  assert.equal(spoor(w,rex)?.source,adult.id)
  assert.equal(spoor(w,rex)?.stain,undefined)
  assert.equal(t.stain?.strength,.51)
})
