import {make,probes} from './gait.mjs'
import {World} from '../src/sim/world.ts'
import {neutral} from '../src/sim/animal.ts'
import {ground} from '../src/terrain.ts'
import {Vector3} from 'three'

// Replay the approach, handoff and countercharge. Inspect skinned pads in
// contact with the actual sloping shore, including the abandoned predator.
const w=new World()
const rigs=await Promise.all(w.animals.slice(0,2).map(a=>make(a.kind,a)))
const markers=rigs.map(probes)
const v=new Vector3()
for(let tick=0;tick<340;tick++){
  if(tick===153)w.possess(1)
  w.tick({...neutral(),thrust:tick>=60&&tick<147?1:0,run:tick>=60&&tick<147,
    pressed:tick===174,primary:tick>=174&&tick<211,release:tick===211})
  for(const [index,rig] of rigs.entries()){
    rig.update(w.time,true,1)
    const m=rig.meshes.get('Body')
    const a=rig.animal
    for(const s of markers[index]){
      const foot=s.leg
      const p=s.point()
      const locked=foot.weight>.995
      if(locked){
        if(!s.prev){s.prev=p.clone();s.cycles++}
        const d=Math.hypot(s.prev.x-p.x,s.prev.z-p.z)
        const height=p.y-ground(p.x,p.z)
        if(d>s.maxDrift){s.maxDrift=d;s.mid=tick}
        if(Math.abs(height)>s.maxHeight){s.maxHeight=Math.abs(height);s.last=tick}
        s.frames++
        s.footY+=height
      }else s.prev=null
      if(process.argv.includes('--detail')&&tick>=196&&tick<272){
        let low=Infinity
        for(const i of s.vertices){
          m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld)
          low=Math.min(low,v.y-ground(v.x,v.z))
        }
        console.log(tick,a.kind,foot.foot.name,a.action,foot.weight.toFixed(2),Math.round(1000*low),Math.round(1000*(p.y-ground(p.x,p.z))))
      }
    }
  }
}
for(const [i,pair] of markers.entries())for(const s of pair){
  console.log(rigs[i].animal.kind,s.leg.foot.name,'contact frames',s.frames,'drift mm',Math.round(s.maxDrift*1000),'at',s.mid,
    'height mm',Math.round(s.maxHeight*1000),'at',s.last,'bias mm',Math.round(s.footY*1000/s.frames))
}
