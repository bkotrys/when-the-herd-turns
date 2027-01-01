import {test} from 'node:test'
import assert from 'node:assert/strict'
import {distance} from '../src/math.ts'
import {Animal,neutral} from '../src/sim/animal.ts'
import {species} from '../src/sim/species.ts'
import {separate} from '../src/sim/separation.ts'
import {World,step} from '../src/sim/world.ts'

function settle(pack:Animal[],limit:number){
  for(let i=0;i<limit;i++){
    for(const a of pack){a.prevX=a.x;a.prevZ=a.z}
    separate(pack,step)
    let moved=false
    for(const a of pack){
      const delta=Math.hypot(a.x-a.prevX,a.z-a.prevZ)
      assert.ok(delta<=12*step+1e-8,'one positional budget per animal')
      moved ||= a.displaced
    }
    if(!moved)return true
  }
  return false
}

test('overlapping pairs clear the shoulder and leg pockets in every body and facing',()=>{
  let cases=0
  for(const first of species)for(const second of species)for(let l=0;l<=10;l++){
    for(const d of [0,.37,1,2.4,4.2]){
      const a=new Animal(7,first,-2,10,0)
      const b=new Animal(72,second,-2+d*.41,10+d*.3,l*Math.PI*.1)
      assert.ok(settle([a,b],75),[first,second,l,d].join(' '))
      cases++
    }
  }
  assert.equal(cases,4455)
})

test('interlocked herds settle without a jump or persistent oscillation',()=>{
  for(const kind of ['trike','brachio','rex','mix'] as const){
    const pack=Array.from({length:13},(_,i)=>
      new Animal(34+i*2,kind==='mix'?species[i%species.length]:kind,0,9,i*2.7))
    assert.ok(settle(pack,165),kind)
    for(const a of pack)for(const b of pack){
      if(a!==b&&a.kind===b.kind)assert.ok(distance(a,b)>1.3*a.radius)
    }
  }
})

test('a flyer above the herd and an inactive animal without a death pose do not displace it',()=>{
  const a=new Animal(9,'trike',0,10,0),b=new Animal(12,'ptera',0,10,0)
  b.air=true;b.y=a.eye+8
  separate([a,b],step)
  assert.equal(distance(a,b),0)
  b.y=a.y;b.air=false;a.deadSince=0
  separate([a,b],step)
  assert.equal(distance(a,b),0)
})

test('a sustained sprint can break past the ford guard with or without repeated bites',()=>{
  for(const attack of [false,true]){
    const w=new World()
    const [hunter,guard]=w.animals
    let blocked=0,maximum=0,touched=false
    for(let i=0;i<500;i++){
      const press=attack&&i>=108&&(i-108)%110===0
      w.tick({...neutral(),run:true,thrust:1,pressed:press,primary:press})
      if(hunter.displaced)touched=true
      if(distance(hunter,guard)<7&&hunter.motion<.3)maximum=Math.max(maximum,++blocked)
      else blocked=0
      if(attack&&i===144){
        assert.ok(guard.vitality<1,'frill takes a grazing bite')
        assert.equal(hunter.vitality,1,'no damage just for biting a frill')
      }
    }
    assert.ok(touched)
    assert.ok(hunter.vitality<1&&hunter.alive)
    assert.ok(maximum<30,'seconds stalled against the defender '+maximum*step)
    assert.ok(hunter.z<guard.z,'actually passed the defender')
  }
})

test('all nine resting poses are stationary, can be passed and stop obstructing after removal',()=>{
  for(const kind of species)for(const yaw of [0,.83,Math.PI]){
    const a=new Animal(7,kind,0,9,yaw)
    const b=new Animal(9,'rex',0,9,0)
    a.deadSince=0
    a.do('die',2)
    a.elapsed=2
    a.landed=true
    const x=a.x,z=a.z
    assert.ok(settle([b,a],90),kind)
    assert.equal(a.x,x)
    assert.equal(a.z,z)
    if(kind!=='ptera'&&kind!=='raptor')assert.ok(distance(a,b)>.6*a.radius,kind)
    b.x=x;b.z=z;b.y=a.eye+5;b.air=true
    separate([a,b],step)
    assert.equal(distance(a,b),0)
    b.y=a.y;b.air=false;a.retired=true
    separate([a,b],step)
    assert.equal(distance(a,b),0)
  }
})
