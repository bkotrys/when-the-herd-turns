import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {coverAnimals} from '../src/render/body-shadow.ts'
import {World} from '../src/sim/world.ts'
import {neutral} from '../src/sim/animal.ts'
import {species} from '../src/sim/species.ts'
import {make} from '../tools/gait.mjs'

test('both rendered surfaces track the other skeleton through a loaded bite',async()=>{
  const w=new World(),a=w.animals[0],b=w.animals[4]
  const [hunter,prey]=await Promise.all([make('rex',a),make('trike',b)])
  const rigs=[hunter,prey],azimuth=a.yaw+74*.00315
  const mark=new Vector3(),p=new Vector3()
  let samples=0
  for(let i=0;i<330;i++){
    const pull=i>=237
    w.tick({...neutral(),thrust:pull?-1:1,azimuth:pull?undefined:azimuth,run:!pull,pressed:i===189,primary:i>=189})
    hunter.update(w.time)
    prey.update(w.time)
    hunter.pinBite(prey,w.time)
    coverAnimals(rigs,hunter.root.position)
    if(i===0)for(const rig of rigs)assert.equal(rig.skin.cover.count.value,0)
    if(!a.grip)continue
    assert.ok(prey.skin.impacts.posedPoint(a.biteContact!,mark))
    for(const rig of rigs){
      const cover=rig.skin.cover
      let nearest=Infinity
      for(let j=0;j<cover.count.value;j++){
        p.fromArray(cover.blockers,4*j)
        const r=cover.blockers[4*j+3]
        nearest=Math.min(nearest,p.distanceTo(mark)-r)
      }
      assert.ok(nearest<(rig===prey?.128:.295),'gap '+nearest+' at '+i)
    }
    samples++
  }
  assert.ok(samples>90)
  prey.root.visible=false
  coverAnimals(rigs,hunter.root.position)
  for(const rig of rigs)assert.equal(rig.skin.cover.count.value,0)
})

test('the nearest neighbours fit in a bounded list which clears on separation',async()=>{
  const rigs=await Promise.all(species.map(k=>make(k)))
  const camera=new Vector3(1,2,5)
  for(const rig of rigs)rig.update(1)
  coverAnimals(rigs,camera)
  const order=rigs.map(rig=>{
    const {count,blockers}=rig.skin.cover
    assert.ok(count.value>0&&count.value<=12)
    assert.ok(blockers.every(Number.isFinite))
    return blockers.slice(0,count.value*4)
  })
  coverAnimals([...rigs].reverse(),camera)
  rigs.forEach((rig,i)=>{
    const {count,blockers}=rig.skin.cover
    assert.deepEqual(blockers.slice(0,count.value*4),order[i])
    rig.animal.x=i*37
    rig.update(1.02)
  })
  coverAnimals(rigs,camera)
  for(const rig of rigs)assert.equal(rig.skin.cover.count.value,0)
})
