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
  assert.deepEqual(quickControls(w,false),[['1–9','Wybierz zwierzę']])
})

test('meal hints are read-only and agree with the exact next E action',()=>{
  const w=new World()
  assert.equal(useHint(w),undefined)
  for(const [kind,text,action] of [
    ['trike','Napij się','drink'],['brachio','Zerwij liście','eat'],['anky','Jedz','eat']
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
    assert.ok(!actionHint(w)[1].includes('Puść'))
    controls(w,a,{...neutral(),primary:true,pressed:true})
    assert.match(actionHint(w)[1],/^Puść/)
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
