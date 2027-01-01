import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {World} from '../src/sim/world.ts'
import {species} from '../src/sim/species.ts'
import {fatal} from '../src/sim/actions.ts'
import {separate} from '../src/sim/separation.ts'
import {startEating,feed,biteLocation} from '../src/sim/feeding.ts'
import {posedPoint} from '../src/render/impact.ts'
import {ground} from '../src/terrain.ts'
import {make,probes} from './gait.mjs'

const sweep=process.argv.includes('--sweep')
const sites=sweep?[[0,3,0],[30,-60,1.14],[-40,40,-.68]]:[[0,3,0]]
const positions=sweep?[-.56,-.4,-.2,0,.2,.4]:[-.56,0,.4]
const angles=sweep?16:8
const tip=new Vector3(),point=new Vector3()
const samples=[0,.12,.19,.25,.32,.383,.4,.42,.465,.52,.56,.61,.65,.71,.8,.89,.97,1]
const meals=[]
let tries=0,eaten=0,worstGap=0,between=false
for(const [x,z,bearing] of sites){
  const w=new World()
  for(const kind of species){
    const body=await make(kind),b=body.animal
    const loss=body.skin.impacts.pressure.loss
    Object.assign(b,{id:1,x,y:ground(x,z),z,yaw:bearing,prevX:x,prevY:ground(x,z),prevZ:z})
    fatal(w,b)
    const meat=w.habitat.food[b.carcass]
    b.elapsed=4
    b.landed=true
    body.feet.elevation=ground
    for(const eater of ['rex','raptor']){
      const rig=await make(eater),a=rig.animal
      const feet=probes(rig)
      rig.feet.elevation=ground
      w.animals=[a,b]
      const short=eater==='raptor'
      const reach=a.species.feedReach
      const near=short?Math.max(reach+b.radius*.84,.51+b.radius):reach+b.radius*.72
      let hits=0,gap=0,drift=0
      for(let i=0;i<angles;i++)for(const d of positions){
        const yaw=bearing+i*Math.PI*2/angles
        const range=near+d*(short?1:2.4)
        const X=x-range*Math.sin(yaw),Z=z-range*Math.cos(yaw)
        Object.assign(a,{id:0,x:X,y:ground(X,Z),z:Z,yaw,prevX:X,prevZ:Z,cooldown:0})
        rig.feet.reset()
        w.time=10
        b.portions.length=0
        b.scavenged=b.eaten=0
        loss.sites.length=loss.count.value=loss.taken=0
        for(const v of [...loss.pit,...loss.pull])v.setScalar(0)
        a.do('none',0)
        meat.amount=meat.initial
        tries++
        // Run the same contact solver and slope limit as a stationary
        // animal. A test inside the dead body can give a false positive.
        for(let j=0;j<24;j++)separate(w.animals,1/60)
        a.y=ground(a.x,a.z)
        const t=a.at(.8)
        a.pitch=Math.max(-.39,Math.min(.39,.67*Math.atan((ground(t.x,t.z)-a.y)/.8)))
        a.prevX=a.x
        a.prevY=a.y
        a.prevZ=a.z
        if(!biteLocation(w,a,meat))continue
        const label=[x,z,kind,eater,i,d].join(' ')
        assert.ok(startEating(w,a,'food'),label)
        assert.equal(a.foodId,meat.id,label)
        for(const foot of feet)foot.prev=null
        for(const phase of samples){
          a.elapsed=phase*a.duration
          w.time=10+a.elapsed
          feed(w,a)
          body.update(w.time)
          rig.update(w.time)
          rig.pinMeal(body)
          if(phase<.383||phase>.65)continue
          assert.ok(posedPoint(rig.mealAnchor,point),label)
          rig.bones.get('Jaw_End').getWorldPosition(tip)
          const distance=point.distanceTo(tip)
          assert.ok(distance<.108,label+' gap in metres '+distance)
          gap=Math.max(gap,distance)
          for(const foot of feet){
            const q=foot.point()
            if(!foot.prev)foot.prev=q.clone()
            drift=Math.max(drift,Math.hypot(q.x-foot.prev.x,q.z-foot.prev.z))
          }
        }
        assert.equal(b.portions.length,1,label)
        assert.equal(loss.taken,1,label)
        assert.ok(loss.pull[0].w>0,label)
        assert.equal(meat.amount,meat.initial-1,label)
        if(short&&kind==='anky'&&x===0&&i===angles*.75)between=true
        hits++
        eaten++
      }
      assert.ok(hits>0,kind+' '+eater+' could never eat at '+x+' '+z)
      worstGap=Math.max(worstGap,gap)
      assert.ok(drift<.003,kind+' sliding while eating '+drift)
      meals.push({x,kind,eater,hits,gapMm:Math.round(1000*gap),driftMm:Math.round(1000*drift)})
    }
    meat.amount=0
  }
}
console.table(meals)
assert.ok(between,'the small predator must be able to reach between the folded legs')
assert.ok(eaten>.62*tries,'too few reachable meals')
console.log({tries,eaten,worstGap})
