import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {BoxGeometry,Vector3} from 'three'
import {probes} from '../tools/art/probes.mjs'
import {readRig} from '../tools/measure-rigs.mjs'
import {files,readTissue} from '../src/tissue.ts'
import {species} from '../src/sim/species.ts'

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
