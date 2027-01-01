import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {World} from '../src/sim/world.ts'
import {Animal,neutral} from '../src/sim/animal.ts'
import {findBranch,findMeal} from '../src/sim/feeding.ts'
import {angle,clamp,distance} from '../src/math.ts'
import {quickControls} from '../src/controls/hints.ts'
import {make} from '../tools/gait.mjs'

test('focus rejects a depleted crown, an unreachable seedling or a bough hidden by a trunk',()=>{
  const w=new World(),a=w.animals[5]
  const tree=w.habitat.food[1]
  assert.equal(findBranch(w,a)?.point,tree)
  for(const other of w.habitat.food)if(other!==tree)other.amount=0
  tree.amount=0
  assert.equal(findBranch(w,a),undefined)
  tree.amount=1
  tree.y=a.y+1
  assert.equal(findBranch(w,a),undefined)
  tree.y=tree.homeY
  w.habitat.solid.add({...w.habitat.obstacles[0],x:14,z:-18.79,y:0})
  assert.equal(findBranch(w,a),undefined)
  assert.equal(findMeal(w,a),undefined)
})

test('focus alone cannot move a Brachiosaurus and a deliberate turn or switch overrides the approach',()=>{
  const w=new World()
  const a=new Animal(0,'brachio',13.66,-27.38,-2.53)
  w.animals=[a,new Animal(1,'trike',0,2,0)]
  const {x,z,yaw}=a
  for(let i=0;i<30;i++)w.tick({...neutral(),focus:true})
  assert.ok(a.branch)
  assert.ok(distance(a,{x,z})<.03&&Math.abs(angle(a.yaw-yaw))<.01)
  assert.deepEqual(quickControls(w,false)[0],['A','Turn left'])
  for(let i=0;i<16;i++)w.tick({...neutral(),focus:true,thrust:1,steer:-1})
  assert.ok(a.yawRate<-.18&&a.speed>.1)
  w.possess(1)
  assert.equal(a.branch,undefined)
  assert.equal(a.scentTarget,null)
})

test('follow the live cues around two saplings, plant, then strip one serving',async()=>{
  for(const [x,z,yaw] of [[13.66,-27.38,-2.53],[14.46,-26.75,-1.85],[14.45,-27.89,2.93]]){
    const w=new World(),a=new Animal(0,'brachio',x,z,yaw)
    w.animals=[a]
    const rig=await make(a.kind,a),p=new Vector3(),q=new Vector3(),point=new Vector3()
    const original=w.habitat.food[1].amount
    let peak=0,lateral=0,steps=0,ready=0
    for(let i=-90;i<620;i++){
      const c=neutral()
      if(i>=0&&!ready){
        c.focus=true
        const bindings=quickControls(w,false)
        const key=bindings[0][0]
        if(bindings.some(([k,v])=>k==='E'&&v==='Strip leaves')){
          assert.equal(findMeal(w,a)?.id,1)
          c.focus=false
          c.use=true
          ready=i
        }else if(key==='A')c.steer=1
        else if(key==='D')c.steer=-1
        else if(key==='W')c.thrust=1
        else if(key==='S')c.thrust=-1
      }
      w.tick(c)
      w.consume()
      rig.update(w.time,true,1)
      if(!a.travel)lateral=Math.max(lateral,Math.hypot(a.x-x,a.z-z))
      if(i<0)continue
      p.setFromMatrixPosition(rig.bones.get('Tail1')!.matrixWorld)
      for(let k=2;k<=6;k++){
        q.setFromMatrixPosition(rig.bones.get(k===6?'Tail_End':'Tail'+k)!.matrixWorld)
        w.habitat.solid.near(q.x,q.z,4,g=>{
          const u=q.x-p.x,v=q.z-p.z
          const t=clamp(((g.x-p.x)*u+(g.z-p.z)*v)/(u*u+v*v))
          point.lerpVectors(p,q,t)
          if(point.y>g.y+g.height)return
          const pad=a.radius*(.554-.095*(k-2+t))
          peak=Math.max(peak,g.r+pad-distance(g,point))
        })
        p.copy(q)
      }
      if(a.action==='eat')steps++
      if(steps>=111)break
    }
    const stats=JSON.stringify({x,z,ready,steps,peak,lateral})
    assert.ok(ready>0&&ready<480&&steps===111,stats)
    assert.ok(lateral<.51&&peak<.13,stats)
    assert.equal(w.habitat.food[1].amount,original-1)
  }
})
