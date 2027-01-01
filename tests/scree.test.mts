import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {ground} from '../src/terrain.ts'
import {seatStone,talus} from '../src/render/scree.ts'
import {hanging} from '../src/render/hanging.ts'

test('a rounded scan uses a real contact point and one stable transform',()=>{
  const slab=new T.IcosahedronGeometry(1,1)
  const pose=new T.Matrix4().compose(new T.Vector3(18,ground(18,100)+3,100),
    new T.Quaternion().setFromEuler(new T.Euler(.41,.78,.26)),new T.Vector3(1,.714,1.64))
  seatStone(slab,pose,1.428)
  const p=new T.Vector3(),v=slab.attributes.position
  let gap=Infinity
  for(let i=0;i<v.count;i++){
    p.fromBufferAttribute(v,i).applyMatrix4(pose)
    gap=Math.min(gap,p.y-ground(p.x,p.z))
  }
  assert.ok(Math.abs(gap+.071)<1e-6)
  const once=pose.clone()
  seatStone(slab,pose,1.428)
  assert.ok(once.elements.every((x,i)=>Math.abs(x-pose.elements[i])<1e-9))
  slab.dispose()
})

test('talus stays buried and never rises above a small step',()=>{
  function flakes(x:number,z:number){
    const values:number[][]=[]
    talus({x,z,scale:6.3,form:'scarp',matrix:new T.Matrix4(),group:[]},(...p)=>values.push(p))
    return values
  }
  const first=flakes(16,99)
  assert.notDeepEqual(first,flakes(191,-187))
  assert.deepEqual(first,flakes(16,99))
  assert.ok(first.length>1)
  for(const [x,y,z,length,width,rise,angle,id] of first){
    assert.ok(length>0&&width>0&&Number.isFinite(angle))
    assert.ok(Number.isInteger(id)&&id>=0&&id<6)
    assert.ok(ground(x,z)>y&&y+rise-ground(x,z)<.274)
  }
})

test('longest rock drape and root joints survive both detail changes',()=>{
  let lowest=0
  for(const k of [0,1,2] as const){
    const g=hanging(k),{position,bladeArm,normal}=g.attributes
    let drop=0
    const p=new T.Vector3(),arm=p.clone()
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i)
      drop=Math.min(drop,p.y)
      arm.fromBufferAttribute(bladeArm,i)
      assert.ok(p.sub(arm).length()<.191)
      assert.ok(Math.abs(p.fromBufferAttribute(normal,i).length()-1)<1e-5)
    }
    if(!k)lowest=drop
    assert.ok(drop< -2&&Math.abs(drop-lowest)<.01)
    g.dispose()
  }
})

test('plants in the basalt face attach to actual broken joint vertices',async()=>{
  const {World}=await import('../src/sim/world.ts')
  const {columns}=await import('../src/render/basalt.ts')
  const plants:import('../src/render/scree.ts').RockPlant[]=[]
  const material=new T.MeshBasicMaterial()
  const geo=columns(new World().habitat,material,plants).geometry
  const p=geo.attributes.position
  assert.ok(plants.length>=55)
  for(const s of plants){
    const x=s.x+.033*Math.sin(s.rot),y=s.y+.008,z=s.z+.033*Math.cos(s.rot)
    let seated=false
    for(let i=0;i<p.count;i++){
      if(Math.abs(x-p.getX(i))>.000013)continue
      if(Math.abs(z-p.getZ(i))>.000013||Math.abs(y-p.getY(i))>.000013)continue
      seated=true
      break
    }
    assert.ok(seated)
    assert.ok(s.y>ground(s.x,s.z))
  }
  geo.dispose()
  material.dispose()
})
