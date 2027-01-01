import {test} from 'node:test'
import assert from 'node:assert/strict'
import {InterleavedBufferAttribute} from 'three'
import {patchData,size} from '../src/render/landform.ts'
import {TerrainPool,patch} from '../src/render/terrain-pool.ts'

test('returning to a tile needs no upload and a new site can reuse the same bindings',()=>{
  const pool=new TerrainPool()
  for(const n of [12,24,48,96]){
    const a={},b={}
    const initial=patchData(-size,0,size,n)
    const next=patchData(size,size,size,n)
    const active=pool.take(a,n,()=>initial)
    assert.equal(pool.has(a,n),false)
    const before={...active.attributes},index=active.index
    const centre=active.boundingSphere!.center.clone()
    pool.give(a,n,active)
    assert.equal(pool.has(a,n),true)
    const same=pool.take(a,n,()=>assert.fail('generated a resident tile'))
    assert.equal(same,active)
    assert.equal(same.attributes.position.version,0)
    pool.give(a,n,same)
    const other=pool.take(b,n,()=>next)
    assert.equal(pool.has(a,n),false)
    assert.equal(other,active)
    assert.equal(other.index,index)
    assert.equal(other.index!.version,0)
    for(const [name,attr] of Object.entries(before))assert.equal(other.attributes[name],attr)
    assert.equal(other.attributes.position.array,next.pos)
    assert.equal(other.attributes.normal.array,next.normal)
    assert.equal(other.attributes.bed.array,next.data)
    assert.equal(other.attributes.bed.version,1)
    if(next.parent){
      const slope=other.attributes.parentSlope
      assert.ok(slope instanceof InterleavedBufferAttribute)
      assert.equal(slope.data.array,next.parent)
      assert.equal(slope.data.version,1)
      assert.equal(other.attributes.parentBed.data,slope.data)
    }else{
      assert.equal(other.attributes.parentSlope,other.attributes.parentBed)
      assert.equal(other.attributes.parentBed.version,0)
    }
    const clean=patch(n,next,true)
    assert.deepEqual(other.boundingSphere,clean.boundingSphere)
    assert.ok(other.boundingSphere!.center.distanceTo(centre)>size)
  }
})

test('idle terrain storage is bounded and a device reset releases every inactive binding',()=>{
  const cache=new TerrainPool()
  let made=0,disposed=0,bytes=0
  for(const n of [12,24,48,96]){
    const initial=patchData(0,0,size,n)
    const waiting=Array.from({length:44},()=>({}))
    for(const key of waiting){
      const g=patch(n,initial,true)
      const length=g.index!.array.byteLength+initial.pos.byteLength+initial.normal.byteLength+
        initial.data.byteLength+(initial.parent?.byteLength??g.attributes.parentBed.array.byteLength)
      bytes+=length
      made++
      g.addEventListener('dispose',()=>{disposed++;bytes-=length})
      cache.give(key,n,g)
    }
    assert.equal(cache.has(waiting[0],n),false)
    assert.equal(cache.has(waiting.at(-1)!,n),true)
  }
  assert.ok(bytes>0&&bytes<10*1024*1024)
  assert.ok(disposed>0&&disposed<made)
  cache.clear()
  cache.clear()
  assert.equal(bytes,0)
  assert.equal(disposed,made)
})
