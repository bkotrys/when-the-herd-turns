import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../src/sim/world.ts'
import {neutral} from '../src/sim/animal.ts'
import {controls, fatal, guardPower} from '../src/sim/actions.ts'
import {species} from '../src/sim/species.ts'
import {actionHint,guidance,quickControls,useHint} from '../src/controls/hints.ts'

test('species, altitude, observer and peaceful modes show only relevant controls',()=>{
  const w=new World()
  const labels=new Set<string>()
  for(const kind of species){
    w.select(kind)
    assert.equal(w.playerAnimal.kind,kind)
    const keys=quickControls(w,false).map(([k])=>k)
    assert.ok(keys.includes('WASD')&&keys.includes('Q'))
    assert.equal(keys.includes('Space'),kind==='ptera')
    assert.equal(keys.includes('C'),kind==='ptera')
    assert.equal(keys.length,new Set(keys).size)
    labels.add(guidance(w,false))
  }
  assert.equal(labels.size,species.length)
  w.peace()
  for(const kind of species){
    w.select(kind)
    assert.equal(actionHint(w)[0]==='B',kind==='para')
  }
  w.observe()
  assert.equal(useHint(w),undefined)
  assert.ok(quickControls(w,false).some(([k])=>k==='Space'))
  assert.ok(!quickControls(w,true).some(([k])=>k==='WASD'))
  assert.ok(quickControls(w,true).some(([k])=>k==='O'))
  w.observe()
  w.peace()
  fatal(w,w.playerAnimal)
  assert.deepEqual(quickControls(w,false),[['1–9','Choose animal']])
})

test('meal hints are read-only and agree with the exact next E action',()=>{
  const w=new World()
  assert.equal(useHint(w),undefined)
  for(const [kind,text,action] of [
    ['trike','Drink','drink'],['brachio','Strip leaves','eat'],['anky','Eat','eat']
  ] as const){
    w.select(kind)
    const a=w.playerAnimal
    const before=w.habitat.food.map(f=>f.amount)
    assert.equal(useHint(w),text)
    assert.deepEqual(w.habitat.food.map(f=>f.amount),before)
    assert.equal(a.action,'none')
    a.speed=2*a.species.walk
    assert.equal(useHint(w),undefined)
    a.speed=0
    controls(w,a,{...neutral(),use:true})
    assert.equal(a.action,action)
    assert.equal(useHint(w),undefined)
    assert.ok(quickControls(w,false).some(([k])=>k==='E'))
  }
})

test('inherited guard is distinct from a held key, and the meter measures actual strike strength',()=>{
  const w=new World()
  for(const kind of ['trike','anky'] as const){
    w.select(kind)
    const a=w.playerAnimal
    a.do('brace',5)
    assert.ok(!actionHint(w)[1].includes('Release'))
    controls(w,a,{...neutral(),primary:true,pressed:true})
    assert.match(actionHint(w)[1],/^Release/)
    a.elapsed=.008
    assert.equal(guardPower(a),0)
    a.elapsed=.55
    const power=guardPower(a)
    assert.ok(power>0&&power<1)
    controls(w,a,{...neutral(),release:true})
    assert.equal(a.action,kind==='trike'?'charge':'sweep')
    assert.equal(a.strength,power)
    assert.equal(guardPower(a),0)
  }
})

test('pressing B on the approach cue can catch either a crossing calf or the upstream shoulder',()=>{
  for(const adult of [false,true])for(const reaction of [0,8]){
    const w=new World(),a=w.playerAnimal
    const azimuth=a.yaw+(adult?74:-46)*.00315
    let at=Infinity
    let target=-1
    for(let i=0;i<270;i++){
      const label=quickControls(w,false).find(([key])=>key==='B')?.[1]
      if(at===Infinity&&(label==='Bite now'||label==='Hold to grip')){
        assert.equal(label,adult?'Hold to grip':'Bite now')
        assert.ok(a.watchPitch>.065)
        assert.ok(a.watchPrey>.47)
        at=i+reaction
      }
      w.tick({...neutral(),thrust:1,run:true,azimuth,pressed:i===at,primary:i>=at})
      for(const e of w.consume())if(e.type==='hit'&&e.source>=2&&e.source<=4)target=e.source
      if(i-at>45)break
    }
    assert.ok(at<221)
    assert.equal(target,adult?4:2)
    if(adult)assert.ok(a.grip)
  }
})
