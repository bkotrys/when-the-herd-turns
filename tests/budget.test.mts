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
    const model={scene:file.scene,levels,speeds:new Map(),clips:new Map(file.animations.map(c=>[c.name,c]))}
    const shape=new Rig(model,a).silhouette
    const twin=new Animal(1,kind,0,0,0)
    twin.calf=a.calf
    const other=new Rig(model,twin).silhouette
    assert.ok(shape.parts.length>=2)
    for(const [i,part] of shape.parts.entries()){
      const {mesh}=part
      const {geometry:g}=mesh
      assert.equal(other.parts[i].mesh.geometry,g)
      const [near,mid,far]=part.levels
      assert.ok(near.count>mid.count&&mid.count>far.count)
      assert.equal(near.start,0)
      assert.equal(mid.start,near.count)
      assert.equal(far.start,mid.start+mid.count)
      assert.equal(g.index!.count,far.start+far.count)
      assert.ok(g.index!.array.every(i=>i<g.attributes.position.count))
      for(const [i,span] of [mid,far].entries()){
        const expected=levels.get(mesh.userData.silhouettes[i]).array
        assert.deepEqual(g.index!.array.subarray(span.start,span.start+span.count),expected)
      }
      if(kind==='ptera'&&mesh.name.startsWith('Wing')||kind==='trike'&&mesh.name==='Body')
        assert.ok(g.morphAttributes.position!.length>0)
      // Interleave camera, sun and reflected draws as the second animal
      // changes detail. Neither animal should inherit another's tier.
      for(const [range,tier] of [[157,2],[36,1],[0,0]]){
        shape.update(range,1)
        assert.equal(shape.tier,tier)
        for(const pass of ['Render','Shadow','Render'] as const){
          for(const [source,level] of [[mesh,tier],[other.parts[i].mesh,0]] as const){
            Reflect.apply(source[`onBefore${pass}`],source,[])
            assert.equal(source.geometry,g)
            assert.deepEqual(g.drawRange,part.levels[level])
            Reflect.apply(source[`onAfter${pass}`],source,[])
            assert.deepEqual(g.drawRange,near)
          }
        }
      }
    }
  }
})

test('quality changes retain one of the two framebuffer configurations used on the opening frame',()=>{
  const [first,second,...low]=grades
  assert.equal(first.samples,4)
  assert.equal(first.samples,second.samples)
  for(const grade of low)assert.equal(grade.samples,0)
})
