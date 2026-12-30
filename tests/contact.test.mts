import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {readRig} from '../tools/measure-rigs.mjs'
import {Rig} from '../src/render/pose.ts'
import {neutral} from '../src/sim/animal.ts'
import {World} from '../src/sim/world.ts'

async function model(name:string){
  const m=await readRig(name)
  return {scene:m.scene,clips:new Map(m.animations.map(c=>[c.name,c])),speeds:new Map()}
}

// Calibrate the contact envelopes against the posed mesh in both directions.
// Inspect the actual tips of the paired brow horns, not a ray from the nose.
function closestSkin(points:Vector3[],rig:Rig){
  const v=new Vector3()
  let gap=Infinity
  for(const name of ['Body','Head_1']){
    const mesh=rig.meshes.get(name)!
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){
      mesh.localToWorld(mesh.getVertexPosition(i,v))
      for(const point of points)gap=Math.min(gap,v.distanceTo(point))
    }
  }
  return gap
}

test('the jaw closes on prey and recoils smoothly from a horn strike',async()=>{
  const [hunter,prey]=await Promise.all([model('tyrannosaurus-rex'),model('triceratops')])
  for(const flank of [true,false])for(const delay of [0,24,57]){
    const w=new World()
    for(let i=0;i<delay;i++)w.tick()
    const [adult,guardian,young]=w.animals
    const rex=new Rig(hunter,adult)
    const target=new Rig(prey,flank?young:guardian)
    const victim=flank?target:rex
    const azimuth=adult.yaw-46*.00315
    let peak=0,hits=0
    const last=new Vector3()
    for(let i=0;i<265;i++){
      const c=neutral()
      if(flank){
        if(i>=1&&i<=186)Object.assign(c,{thrust:1,run:i<163,pressed:i===163,azimuth})
      }else{
        if(i===153)w.possess(guardian.id)
        if(i>=60&&i<147)Object.assign(c,{thrust:1,run:true})
        if(i>=175&&i<=212)Object.assign(c,{primary:i<212,release:i===212})
      }
      w.tick(c)
      rex.update(w.time)
      target.update(w.time)
      const jaw=rex.bones.get('Jaw_End')!.getWorldPosition(new Vector3())
      if(i>0)peak=Math.max(peak,jaw.distanceTo(last))
      last.copy(jaw)
      if(!w.consume().some(e=>e.type==='hit'&&e.source===victim.animal.id))continue
      hits++
      const head=target.meshes.get('Head_1')!
      const tip=(i:number)=>head.localToWorld(head.getVertexPosition(i,new Vector3()))
      const gap=closestSkin(flank?[jaw]:[tip(589),tip(5268)],victim)
      assert.ok(gap<.103,'distance to skin '+gap)
    }
    assert.equal(hits,1)
    assert.ok(peak<(flank?.32:.256),'largest jaw step '+peak)
  }
})
