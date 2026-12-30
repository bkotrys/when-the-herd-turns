import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Cuts,Views} from '../src/render/visibility.ts'
import {random} from '../src/math.ts'
import {Batches} from '../src/render/instances.ts'
import type {River} from '../src/render/river.ts'

const point=(x:number,y:number,z:number)=>new T.Box3().setFromCenterAndSize(
  new T.Vector3(x,y,z),new T.Vector3(.2,.2,.2))
const water={
  mirrorHeight:{value:0},diving:{value:0},mirrorWeight:{value:1}
} as River['uniforms']

test('off-camera casters, the river mirror and the eye have independent visibility',()=>{
  const views=new Views(),c=new T.PerspectiveCamera(54,16/9,.05,1100)
  c.position.set(0,4,0)
  const sun=new T.DirectionalLight()
  sun.position.set(0,111,12)
  sun.target.position.set(0,0,12)
  views.update(c,sun,water)
  assert.equal(views.mask(point(0,2,12)),4)
  assert.equal(views.mask(point(0,4,-40)),3)
  assert.equal(views.mask(point(0,-5,-40)),1)
  assert.equal(views.mask(point(0,3,-260)),3)
  // Looking out through a wave reverses which side of the water plane
  // can appear in the internal reflection.
  c.position.y=-1
  views.update(c,sun,{...water,diving:{value:1}})
  assert.equal(views.mask(point(0,-2,-40)),3)
  assert.equal(views.mask(point(0,4,-40)),1)
})

test('camera roll, aspect, sun and water transitions refresh visibility before drawing',()=>{
  const s=new T.DirectionalLight(),c=new T.PerspectiveCamera(53,16/9,.05,1100)
  const views=new Views()
  views.update(c,s,water)
  assert.equal(views.generation,1)
  c.position.z=.19
  views.update(c,s,water)
  assert.equal(views.generation,1)
  c.rotateZ(.18)
  views.update(c,s,water)
  c.aspect=.8
  views.update(c,s,water)
  s.position.x=.75
  views.update(c,s,water)
  views.update(c,s,{...water,mirrorWeight:{value:0}})
  assert.equal(views.generation,5)
  assert.equal(views.reflection(point(0,4,-80)),false)
})

test('only the planes crossing a patch are needed to classify its individual clumps',()=>{
  const views=new Views(),cuts=new Cuts(),u=random(80622)
  const sun=new T.DirectionalLight(),camera=new T.PerspectiveCamera(54,16/9,.05,1100)
  Object.assign(sun.shadow.camera,{left:-37,right:37,top:37,bottom:-37,near:.42,far:222})
  sun.shadow.camera.updateProjectionMatrix()
  const patch=new T.Box3(),clump=new T.Box3()
  let rejected=0,unchanged=0,waterCuts=0,shadowCuts=0
  for(let i=0;i<60;i++){
    const level=u()*4-2
    camera.aspect=.49+u()*2
    camera.fov=30+u()*61
    camera.position.set(u()*20-10,level+(i%2?-1:5),u()*18-9)
    camera.rotation.set(u()-.5,6.28*u(),.8*u()-.4)
    camera.updateProjectionMatrix()
    sun.position.set(u()-.5,.09+u()*.4,u()-.5).setLength(111)
    views.update(camera,sun,{mirrorHeight:{value:level},diving:{value:i%2},
      mirrorWeight:{value:i%7?1:0}} as River['uniforms'])
    for(let j=0;j<20;j++){
      const x=u()*108-54,y=u()*18-6,z=u()*108-54
      patch.min.set(x-11,y-6,z-11)
      patch.max.set(x+11,y+6,z+11)
      const mask=views.mask(patch)
      cuts.prepare(views,patch,mask)
      for(let k=0;k<32;k++){
        const px=x+u()*16-8,py=y+u()*6-3,pz=z+u()*16-8,r=.09+u()*2.9
        clump.min.set(px-r,py-r,pz-r)
        clump.max.set(px+r,py+r,pz+r)
        const result=cuts.narrow(mask,px,py,pz,r)
        assert.equal(result,views.mask(clump))
        if(result!==mask)rejected++
        else if(mask)unchanged++
        if((mask&2)&&!(result&2))waterCuts++
        if((mask&4)&&!(result&4))shadowCuts++
      }
    }
  }
  assert.ok(rejected>5000&&unchanged>5000&&waterCuts>500&&shadowCuts>500)
})

test('extra pages retain every transform and can be reused after a sparse frame',()=>{
  const parent=new T.Group()
  const streams=new Batches(parent,new T.BoxGeometry(),new T.MeshStandardMaterial(),2,true)
  streams.split(streams,true)
  const emit=(count:number)=>{
    streams.begin()
    for(let i=0;i<count;i++)streams.select(7,new T.Matrix4().makeTranslation(i,0,0),new T.Color(),i,.45,2,11+i)
    streams.end()
    for(const mode of [1,2,4]){
      const ids:number[]=[]
      for(const obj of parent.children as T.InstancedMesh[]){
        if(!obj.visible||mode!==(obj.castShadow?4:obj.layers.isEnabled(2)?2:1))continue
        if(obj.castShadow){
          assert.equal(obj.count,0)
          Reflect.apply(obj.onBeforeShadow,obj,[])
        }
        for(let i=0;i<obj.count;i++){
          const mat=new T.Matrix4()
          obj.getMatrixAt(i,mat)
          const band=obj.geometry.getAttribute('treeBand')
          assert.equal(band.getX(i),mat.elements[12])
          assert.equal(band.getZ(i),.5)
          assert.equal(band.getW(i),11+mat.elements[12])
          ids.push(mat.elements[12])
        }
        if(obj.castShadow){
          Reflect.apply(obj.onAfterShadow,obj,[])
          assert.equal(obj.count,0)
        }
      }
      assert.deepEqual(ids,Array.from({length:count},(_,i)=>i))
    }
  }
  emit(7)
  const pages=parent.children.length
  assert.equal(pages,12)
  for(const n of [0,1,7,2,7])emit(n)
  assert.equal(parent.children.length,pages)
})
