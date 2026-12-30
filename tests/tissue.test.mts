import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {BoxGeometry,Vector3} from 'three'
import {probes} from '../tools/art/probes.mjs'
import {readRig} from '../tools/measure-rigs.mjs'
import {files,readTissue} from '../src/tissue.ts'
import {species} from '../src/sim/species.ts'
import {Rig} from '../src/render/pose.ts'
import {World} from '../src/sim/world.ts'
import {neutral} from '../src/sim/animal.ts'

test('inward probes measure the local sheet, outward probes see the occluding sheet',()=>{
  const front=new Vector3(0,0,1),point=new Vector3()
  for(const d of [.005,.04,.18,.61]){
    const slab=new BoxGeometry(4,4,d).translate(0,0,-d/2)
    const roof=new BoxGeometry(4,4,.075).translate(0,0,.076)
    const below=new BoxGeometry(4,4,.065).translate(0,0,-d-.04)
    const free=probes([slab])(point,front)
    const under=probes([slab,below,roof])(point,front)
    assert.ok(Math.abs(free.thickness-Math.min(d,.5))<1e-6)
    assert.equal(free.visibility,1)
    assert.ok(under.visibility<.36&&under.visibility>.17)
    assert.equal(under.thickness,free.thickness)
  }
})

test('the baked measurements fit every skinned body and distinguish membrane from bone',async()=>{
  const data=await readFile(new URL('../public/valley/tissue.bin',import.meta.url))
  const buffer=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)
  assert.throws(()=>readTissue(buffer.slice(0,-2)))
  const apply=readTissue(buffer)
  for(const kind of species){
    const {scene}=await readRig(files[kind])
    apply(kind,scene)
    for(const name of ['Body','Head_1',...kind==='ptera'?['Wing_L','Wing_R']:[]]){
      const mesh=scene.getObjectByName(name)
      const {tissue,position}=mesh.geometry.attributes
      assert.equal(tissue.count,position.count)
      assert.equal(tissue.normalized,true)
      let clear=0,recess=0,thin=0,solid=0
      for(let i=0;i<tissue.count;i++){
        const path=.5*tissue.getX(i)**2
        if(tissue.getY(i)>.97)clear++
        if(tissue.getY(i)<.82)recess++
        if(path<.009)thin++
        if(path>.038)solid++
      }
      assert.ok(clear>50&&recess>5,kind+' '+name)
      if(name.startsWith('Wing'))assert.equal(thin,tissue.count)
      if(kind==='ptera'&&name==='Body')assert.ok(thin>50&&solid>.4*tissue.count)
      if(kind==='rex'&&name==='Body')assert.ok(solid>.96*tissue.count)
    }
  }
})

test('all head and body islands share the same pigments, positions and skin weights along their join',async()=>{
  const data=await readFile(new URL('../public/valley/tissue.bin',import.meta.url))
  const apply=readTissue(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
  const w=new World()
  for(const kind of species){
    const m=await readRig(files[kind])
    apply(kind,m.scene)
    const a=w.animals.find(b=>b.kind===kind)!
    const rig=new Rig({scene:m.scene,clips:new Map(m.animations.map(c=>[c.name,c])),speeds:new Map()},a)
    rig.update(0)
    const [body,head]=['Body','Head_1'].map(id=>rig.meshes.get(id)!)
    const key=(p:Vector3)=>p.toArray().map(x=>x.toFixed(5)).join('/')
    const u=new Vector3(),v=new Vector3()
    const neck=new Map<string,number>()
    const p=body.geometry.attributes,top=head.geometry.attributes
    for(let i=0;i<p.position.count;i++)neck.set(key(u.fromBufferAttribute(p.position,i)),i)
    const shared=new Set()
    for(let j=0;j<top.position.count;j++){
      const location=key(u.fromBufferAttribute(top.position,j))
      const i=neck.get(location)
      if(i===undefined)continue
      shared.add(location)
      assert.equal(top.skinBase.getW(j),0)
      for(let k=0;k<4;k++){
        assert.equal(p.skinBase.getComponent(i,k),top.skinBase.getComponent(j,k))
        assert.ok(Math.abs(p.skinWeight.getComponent(i,k)-top.skinWeight.getComponent(j,k))<.00001)
        if(p.skinWeight.getComponent(i,k)>.00001)assert.equal(p.skinIndex.getComponent(i,k),top.skinIndex.getComponent(j,k))
      }
      assert.ok(body.getVertexPosition(i,u).distanceTo(head.getVertexPosition(j,v))<.00001)
    }
    assert.ok(shared.size>=50,kind)
  }
})

test('a roar and a fishing dive do not tear the short edges across the throat',async()=>{
  const data=await readFile(new URL('../public/valley/tissue.bin',import.meta.url))
  const apply=readTissue(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
  for(const kind of ['rex','ptera'] as const){
    const m=await readRig(files[kind])
    apply(kind,m.scene)
    const w=new World()
    if(kind==='ptera')w.select(kind)
    const a=w.playerAnimal
    const rig=new Rig({scene:m.scene,clips:new Map(m.animations.map(c=>[c.name,c])),speeds:new Map()},a)
    const sheets=['Head_1','Body'].map(id=>{
      const mesh=rig.meshes.get(id)!
      const g=mesh.geometry,idx=g.index!.array
      const {skinBase,position}=g.attributes
      const points=new Map<number,Vector3>(),edges=[]
      const vec=(i:number)=>{
        if(!points.has(i))points.set(i,new Vector3().fromBufferAttribute(position,i))
        return points.get(i)!
      }
      for(let i=0;i<idx.length;i+=3)for(let k=0;k<3;k++){
        const u=idx[i+k],v=idx[i+(k+1)%3]
        if(u>v||Math.min(skinBase.getW(u),skinBase.getW(v))>.65)continue
        const left=vec(u),right=vec(v),length=left.distanceTo(right)
        if(length>.001)edges.push({left,right,length})
      }
      assert.ok(edges.length>500)
      return {points,edges,mesh}
    })
    for(let tick=0;tick<203;tick++){
      if(kind==='rex'&&tick===2)a.do('call',2.45)
      w.tick({...neutral(),climb:kind==='ptera'&&tick<61?-1:0,pressed:kind==='ptera'&&tick===61})
      rig.update(w.time)
      if(tick%4)continue
      for(const {points,mesh,edges} of sheets){
        for(const [i,p] of points)mesh.getVertexPosition(i,p)
        for(const {left,right,length} of edges)assert.ok(left.distanceTo(right)<2.65*length)
      }
    }
  }
})
