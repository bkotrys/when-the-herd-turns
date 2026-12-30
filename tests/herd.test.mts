import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../src/sim/world.ts'
import {neutral,type Control} from '../src/sim/animal.ts'
import {distance} from '../src/math.ts'
import {fatal} from '../src/sim/actions.ts'

function hold(w:World,ticks:number,keys:Partial<Control>={}){
  for(let i=0;i<ticks;i++)w.tick({...neutral(),...keys})
}

function separateBanks(){
  const w=new World()
  hold(w,60)
  hold(w,87,{thrust:1,run:true})
  hold(w,6)
  w.possess(1)
  hold(w,51)
  w.possess(4)
  hold(w,12)
  return {w,adult:w.animals[4],child:w.animals[2]}
}

test('a different adult can call a frightened calf back from the ford and lead it ashore',()=>{
  const {w,child,adult}=separateBanks()
  const silent=separateBanks()
  assert.ok(child.alert>.7&&distance(child,adult)>10)
  assert.equal(w.animals[3].behavior,'shield')
  assert.equal(child.parent,3)
  hold(w,1,{call:true})
  hold(w,30)
  assert.equal(child.follow,adult.id)
  assert.equal(child.behavior,'evade')
  hold(w,170)
  const cry=w.events.find(e=>e.source===child.id&&e.type==='alarm')
  assert.ok(cry&&cry.time>child.followAt)
  assert.equal(child.behavior,'return')
  hold(w,279,{thrust:1})
  hold(w,121)
  hold(silent.w,601)
  assert.ok(child.alive&&child.z< -11)
  assert.ok(distance(child,adult)<4.9)
  assert.ok(distance(silent.child,silent.adult)>9)
  assert.equal(child.parent,3)
})

test('alarm arrives with distance and the rear guard waits for the calf',()=>{
  const w=new World()
  const [rex,guard,calf,leader,other]=w.animals
  hold(w,60)
  let delayed=false
  for(let i=0;i<100;i++){
    hold(w,1,{thrust:1,run:true})
    if(guard.alert>.7&&other.alarmAt>w.time&&other.alert===0)delayed=true
  }
  assert.ok(delayed)
  assert.equal(guard.interest,rex.id)
  assert.equal(leader.parent,-1)
  assert.equal(calf.parent,leader.id)
  const quiet=new World()
  quiet.possess(2)
  quiet.peace()
  hold(quiet,60*14)
  assert.equal(quiet.animals[1].behavior,'watch')
  assert.ok(quiet.animals[1].z>1.8)
})

test('a separation call from a calf brings the correct parent',()=>{
  const w=new World()
  const calf=w.animals[2],adult=w.animals[calf.parent]
  w.peace()
  w.possess(calf.id)
  hold(w,60*13)
  const gap=distance(calf,adult)
  hold(w,1,{call:true})
  hold(w,60*9)
  assert.ok(gap>12)
  assert.equal(adult.follow,calf.id)
  assert.ok(distance(calf,adult)<gap*.56)
})

test('the founding population limits successive arrivals and dead identities stay dead',()=>{
  const w=new World()
  w.peaceful=false
  const pack=w.animals.filter(a=>a.kind==='rex')
  for(const a of pack.slice(1))fatal(w,a)
  w.time=180
  for(let i=18;i<=40;i++){
    w.ticks=i*600
    w.advanceLife(1/60)
  }
  const rexes=w.animals.filter(a=>a.kind==='rex')
  const arrivals=rexes.slice(pack.length)
  assert.equal(arrivals.length,Math.ceil(pack.length*.62)-1)
  assert.deepEqual(rexes.filter(a=>a.alive).map(a=>a.id),[0,...arrivals.map(a=>a.id)])
  for(const a of pack.slice(1))assert.equal(w.possess(a.id),false)
  for(const a of arrivals)assert.ok(a.alive&&distance(a,w.playerAnimal)>130)
})
