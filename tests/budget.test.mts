import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Budget,grades,pixelRatio,sampleModes,supportsHDR} from '../src/render/budget.ts'
import {readRig} from '../tools/measure-rigs.mjs'
import {Rig} from '../src/render/pose.ts'
import {Animal} from '../src/sim/animal.ts'

test('HDR targets require at least one renderable floating point format',()=>{
  const browser=(extension:string)=>supportsHDR({
    getExtension:(name:string)=>name===extension?{}:null
  } as unknown as WebGL2RenderingContext)
  assert.ok(browser('EXT_color_buffer_float'))
  assert.ok(browser('EXT_color_buffer_half_float'))
  assert.ok(!browser('OES_texture_float_linear'))
})

test('multisampling requires an exact match for all three formats',()=>{
  const support=([hdr,normal,depth]:number[][],ext=true)=>sampleModes({
    RGBA16F:0,RGBA8:1,DEPTH_COMPONENT24:2,
    getExtension:()=>ext,
    getInternalformatParameter:(_:number,id:number)=>new Int32Array([hdr,normal,depth][id])
  } as unknown as WebGL2RenderingContext)
  assert.deepEqual(support([[2,8,4],[4,2],[8,4,2]]),[4,2])
  assert.deepEqual(support([[2],[4,2],[2,4]]),[2])
  assert.deepEqual(support([[4],[4,2],[4,2]]),[4])
  assert.deepEqual(support([[4],[4,2],[2]]),[])
  assert.deepEqual(support([[],[4,2],[2,4]]),[])
  assert.deepEqual(support([[4],[4],[4]],false),[])
})

test('drop distant detail first, ignore isolated stalls, and restore slowly',()=>{
  const b=new Budget()
  for(let i=0;i<420;i++)b.sample(i%93===0?.085:1/60)
  assert.equal(b.level,0)
  for(let i=0;i<111;i++)b.sample(1/42)
  assert.equal(b.level,1)
  assert.equal(grades[b.level].ratio,1)
  for(let i=0;i<217;i++)b.sample(.043)
  assert.equal(b.level,4)
  for(let i=0;i<60*11;i++)b.sample(1/60)
  assert.equal(b.level,4)
  for(let i=0;i<60*75;i++)b.sample(1/60)
  assert.equal(b.level,0)
  assert.equal(pixelRatio(1920,1080,1,1),1)
  assert.ok(pixelRatio(3840,2160,2,1)<.61)
  assert.ok(pixelRatio(1060,718,3,1)<=1.35)
})

test('lighter silhouettes keep the exact vertex skin, juvenile changes and wing deformation',async()=>{
  for(const [kind,name] of [['trike','triceratops'],['ptera','pteranodon']] as const){
    const file=await readRig(name),levels=new Map()
    for(const mesh of file.parser.json.meshes)for(const id of mesh.extras?.silhouettes??[]){
      levels.set(id,await file.parser.getDependency('accessor',id))
    }
    const a=new Animal(0,kind,0,0,0)
    a.calf=kind==='trike'
    const g=new Rig({scene:file.scene,levels,speeds:new Map(),clips:new Map(file.animations.map(c=>[c.name,c]))},a)
    const shape=g.silhouette
    assert.ok(shape.parts.length>=2)
    for(const part of shape.parts){
      const [near,mid,far]=part.levels
      assert.ok(near.index!.count>mid.index!.count&&mid.index!.count>far.index!.count)
      assert.equal(near.attributes.position,far.attributes.position)
      assert.equal(near.attributes.skinWeight,mid.attributes.skinWeight)
      assert.equal(near.morphAttributes,far.morphAttributes)
      assert.ok(far.index!.array.every(i=>i<near.attributes.position.count))
    }
    shape.update(157,1)
    assert.equal(shape.tier,2)
    assert.equal(shape.parts[0].mesh.geometry,shape.parts[0].levels[2])
    shape.update(0,1)
    assert.equal(shape.tier,0)
    assert.equal(shape.parts[0].mesh.geometry,shape.parts[0].levels[0])
  }
})

test('quality changes retain one of the two framebuffer configurations used on the opening frame',()=>{
  const [first,second,...low]=grades
  assert.equal(first.samples,4)
  assert.equal(first.samples,second.samples)
  for(const grade of low)assert.equal(grade.samples,0)
})
