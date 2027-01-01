import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {make,probes} from '../tools/gait.mjs'
import {World} from '../src/sim/world.ts'
import {neutral} from '../src/sim/animal.ts'
import {foothold} from '../src/sim/timber.ts'
import {ground} from '../src/terrain.ts'

function crossing(){
  const w=new World(),a=w.playerAnimal
  const x=-4.49,z=.36,yaw=-.79
  Object.assign(a,{x,prevX:x,z,prevZ:z,yaw,y:ground(x,z)})
  return {w,a}
}

test('the rex can step over driftwood from the shallows, but a small animal cannot walk through it',()=>{
  const {w,a}=crossing()
  const log=w.habitat.obstacles.find(o=>o.x===-7.5&&o.timber)!.timber!
  assert.ok(log.passable(a))
  assert.ok(!log.passable(w.animals.find(b=>b.kind==='raptor')!))
  let wood=0,peak=0
  for(let i=0;i<270;i++){
    w.tick({...neutral(),thrust:1,creep:true})
    for(const e of w.consume()){
      if(e.type==='step'&&e.source===a.id&&e.material==='wood'){
        wood++
        assert.ok(e.y>ground(e.x,e.z)+.1)
        assert.ok(!w.tracks.includes(e))
      }
    }
    peak=Math.max(a.rise,peak)
    assert.ok(!a.falling)
  }
  assert.equal(wood,1)
  assert.ok(peak>.25&&peak<.4)
  assert.ok(a.rise<.01&&a.x<-8.6&&a.z>4.5)
})

test('the full length of the skinned toes clears the log and makes contact under load',async()=>{
  for(const run of [false,true]){
    const {w,a}=crossing()
    const rig=await make('rex',a),pads=probes(rig),m=rig.meshes.get('Body')
    const v=new Vector3()
    let load=0,clearance=Infinity,worst=0
    for(let i=0;i<(run?107:160);i++){
      w.tick({...neutral(),thrust:1,run})
      rig.update(w.time)
      for(const pad of pads){
        let contact=Infinity
        for(const j of pad.vertices){
          m.localToWorld(m.getVertexPosition(j,v))
          const support=foothold(a,v.x,v.z,0,-1e3)
          clearance=Math.min(clearance,v.y-support)
          if(support>ground(v.x,v.z)+.18)contact=Math.min(contact,v.y-support)
        }
        if(pad.leg.weight>.8&&Number.isFinite(contact)){
          load++
          worst=Math.max(worst,contact)
        }
      }
    }
    assert.ok(load>18)
    assert.ok(clearance>-.04,`toe penetrated by ${-clearance}m`)
    assert.ok(worst<.04,`planted foot hovered by ${worst}m`)
  }
})
