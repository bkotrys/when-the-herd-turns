import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../src/sim/world.ts'
import {neutral} from '../src/sim/animal.ts'
import {distance} from '../src/math.ts'

function across(mode:'trumpet'|'contact'|'quiet',lead=false){
  const w=new World()
  w.select('para')
  const a=w.playerAnimal
  const group=w.animals.filter(b=>b.kind==='para'&&b!==a)
  const replies:number[]=[]
  const times:number[]=[]
  let far=0
  for(let i=0;i<(lead?1810:960);i++){
    w.tick({...neutral(),pressed:mode==='trumpet'&&i===72,call:mode==='contact'&&i===72,
      thrust:lead&&i>=886&&i<1481?1:0})
    for(const e of w.consume()){
      if(e.type==='call'&&group.some(b=>b.id===e.source)&&e.strength<1){
        replies.push(e.source)
        times.push(i)
      }
    }
    if(i===168)far=group.filter(b=>b.follow===a.id).length
  }
  return {a,group,replies,times,far}
}

test('the long call carries across the channel and draws the family with staggered replies',()=>{
  const {a,group,replies,times,far}=across('trumpet')
  assert.equal(far,group.length)
  assert.ok(group.every(b=>distance(a,b)<12))
  assert.equal(new Set(replies).size,replies.length)
  assert.equal(replies.length,3)
  assert.ok(times[0]>125&&times[1]-times[0]>26&&times[2]-times[1]>26)
  const walk=across('trumpet',true)
  assert.ok(distance(a,walk.a)>14)
  assert.ok(walk.group.every(b=>b.follow===walk.a.id&&distance(walk.a,b)<17))
})

test('an ordinary contact call reaches a youngster without summoning all adults',()=>{
  const {a,group,far}=across('contact')
  assert.equal(far,1)
  assert.ok(distance(a,group.find(b=>b.calf)!)<13)
  assert.ok(group.filter(b=>!b.calf).every(b=>distance(a,b)>19))
  const quiet=across('quiet')
  assert.ok(quiet.group.every(b=>distance(quiet.a,b)>19))
})
