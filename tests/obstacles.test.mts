import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../src/sim/world.ts'
import {Animal,neutral} from '../src/sim/animal.ts'
import {move,finishMotion} from '../src/sim/motion.ts'
import {sidestep} from '../src/sim/sidestep.ts'
import {quickControls} from '../src/controls/hints.ts'
import {ground} from '../src/terrain.ts'
import {angle} from '../src/math.ts'

const forward={...neutral(),thrust:1}

test('holding forward clears an off-centre trunk or the full span of driftwood and recovers the bearing',()=>{
  const w=new World()
  for(const [kind,index] of [['rex',0],['trike',0],['raptor',3],['ptera',3]] as const){
    const ob=w.habitat.obstacles[index]
    for(const offset of [-.45,.41]){
      const yaw=ob.yaw+.66,dx=Math.sin(yaw),dz=Math.cos(yaw)
      const a=new Animal(0,kind,0,0,yaw)
      const distance=a.species.skull+2.7
      a.x=ob.x-dx*distance+offset*dz*a.radius
      a.z=ob.z-dz*distance-offset*dx*a.radius
      a.y=ground(a.x,a.z)
      w.animals=[a]
      const along=()=>(a.x-ob.x)*dx+(a.z-ob.z)*dz
      let turned=false
      // A grounded pterosaur walks only about 60 cm per second.
      for(let i=0;i<720&&along()<3;i++){
        a.age=w.time=i/60
        a.collision=Math.max(0,a.collision-1/60)
        const x=a.x,z=a.z
        move(w,a,forward,1/60)
        finishMotion(w,a,1/60)
        assert.ok(Math.hypot(a.x-x,a.z-z)<.26,'no sideways teleport')
        turned ||=!!a.bypass
      }
      assert.ok(turned&&along()>=3,kind+' did not pass '+ob.type)
      assert.ok(Math.abs(angle(a.yaw-yaw))<.15,kind+' did not return to course')
    }
  }
})

test('manual steering, stalking, reversing and attacking each release automatic steering immediately',()=>{
  const w=new World()
  const a=w.playerAnimal,o=w.habitat.obstacles[0]
  Object.assign(a,{x:o.x+.41,z:o.z-6,y:o.y,yaw:0})
  for(const control of [{steer:1},{creep:true},{thrust:-1},{focus:true},{pressed:true},{orbit:true}]){
    sidestep(w,a,forward,0)
    assert.ok(a.bypass)
    assert.equal(sidestep(w,a,{...forward,...control},.17),.17)
    assert.equal(a.bypass,undefined)
  }
})

test('a square approach to driftwood keeps a raptor lined up for a deliberate vault',()=>{
  const w=new World()
  const a=new Animal(0,'raptor',-7.5,4.52,Math.PI)
  w.animals=[a]
  for(let i=0;i<153;i++)w.tick(forward)
  assert.ok(a.stuck>.27)
  assert.equal(a.facingObstacle?.type,'log')
  assert.ok(quickControls(w,false).some(([k,label])=>k==='B'&&label==='Vault log'))
  w.tick({...forward,pressed:true,primary:true})
  assert.equal(a.action,'pounce')
})
