import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Triangle} from 'three'
import {make} from '../tools/gait.mjs'
import {locate} from '../src/render/impact.ts'
import {World} from '../src/sim/world.ts'
import {neutral} from '../src/sim/animal.ts'
import {Rig} from '../src/render/pose.ts'
import {readRig} from '../tools/measure-rigs.mjs'
import {skinTexels,scaleRelief} from '../src/render/grain.ts'

test('a contact on a posed triangle maps back through skinning and corrective shapes',async()=>{
  for(const name of ['rex','trike','raptor','brachio','ptera','anky','para','stego','spino']){
    const r=await make(name)
    const a=r.animal
    Object.assign(a,{x:7,z:-9,yaw:.73,walk:.81,stride:.121,gait:.52,respiration:1.168})
    r.update(1.48)
    for(const part of ['Body','Head_1']){
      const mesh=r.meshes.get(part)
      const g=mesh.geometry,ids=g.index.array
      const surface=new Triangle(),rest=new Triangle()
      const i=Math.floor(ids.length*.47/3)*3
      for(const [j,key] of ['a','b','c'].entries()){
        rest[key].fromBufferAttribute(g.attributes.position,ids[i+j])
        mesh.localToWorld(mesh.getVertexPosition(ids[i+j],surface[key]))
      }
      const point=surface.getMidpoint(new Vector3())
      const hit=locate(r.meshes,point,new Vector3(.26,-1,-.38))
      assert.ok(hit)
      const gap=rest.getMidpoint(new Vector3()).distanceTo(hit.center)
      assert.ok(gap<.001,name+' '+part+' '+gap)
      assert.ok(Math.abs(hit.normal.dot(hit.tangent))<.001)
      assert.ok(Math.abs(hit.tangent.length()-1)<.001)
      assert.ok(Math.abs(hit.normal.dot(hit.down))<.001)
      assert.ok(Math.abs(hit.down.length()-1)<.001)
      assert.ok(hit.grade>=0&&hit.grade<=1)
    }
  }
})

test('an injury stays on the same scales through a turn, possession and healing',async()=>{
  const w=new World()
  const [,a]=w.animals
  const gltf=await readRig('triceratops')
  const rig=new Rig({scene:gltf.scene,clips:new Map(gltf.animations.map(c=>[c.name,c])),speeds:new Map()},a)
  const scar=rig.skin.impacts
  for(let i=0;i<145;i++){
    w.tick({...neutral(),run:true,thrust:1,pressed:i===108})
    rig.update(w.time)
  }
  assert.equal(a.wounds[0].type,'bite')
  const original=scar.center[0].clone()
  const state=scar.state[0].clone()
  assert.ok(original.w>0)
  assert.ok(w.possess(a.id))
  for(let i=0;i<63;i++){
    w.tick({...neutral(),steer:1})
    rig.update(w.time)
    assert.ok(original.equals(scar.center[0]))
  }
  assert.ok(scar.state[0].y>state.y)
  assert.equal(scar.state[0].w,state.w)
  w.peace()
  for(let i=0;i<620;i++)w.tick()
  rig.update(w.time)
  assert.equal(a.wounds.length,0)
  assert.equal(scar.center[0].w,0)
})

test('each injury has a separate cut, abrasion, depth and lip mask with a quiet border',()=>{
  const n=skinTexels,half=n/2,rgba=scaleRelief().image.data!
  const counts=new Set<number>()
  for(let style=0;style<4;style++){
    const totals=[0,0,0,0]
    for(let i=0;i<half;i++)for(let j=0;j<half;j++){
      const offset=12*n*n+4*(i+style%2*half+(j+(style>>1)*half)*n)
      const edge=i===0||j===0||i===half-1||j===half-1
      for(let c=0;c<4;c++){
        const sample=rgba[offset+c]
        if(edge)assert.equal(sample,0)
        totals[c]+=sample
      }
    }
    assert.ok(totals.every(n=>n>600))
    assert.ok(totals[0]>totals[2])
    counts.add(totals[1])
  }
  assert.equal(counts.size,4)
})
