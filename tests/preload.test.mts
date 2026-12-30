import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {finishPrograms} from '../src/render/preload.ts'
import {SmallGame} from '../src/render/scurry.ts'
import {World} from '../src/sim/world.ts'

test('preparation checks a shared program once per poll and skips a disposed program',async()=>{
  const ready:string[]=[],checks:string[]=[],progress:number[]=[]
  const program=(name:string)=>({program:name,getUniforms:()=>ready.push(name)})
  const common=program('common'),odd=program('odd'),cold=program('cold')
  const dead={program:undefined,getUniforms:()=>assert.fail('stale GL handle')}
  const gl={getExtension:()=>({COMPLETION_STATUS_KHR:1}),isContextLost:()=>false,
    getProgramParameter:(handle:string)=>{
      checks.push(handle)
      return handle!=='cold'||checks.length>3
    }}
  const renderer={getContext:()=>gl,info:{programs:[cold,common,common,dead,odd]}} as unknown as T.WebGLRenderer
  await finishPrograms(renderer,v=>progress.push(v))
  assert.deepEqual(checks,['cold','common','odd','cold'])
  assert.deepEqual(ready,['common','odd','cold'])
  assert.equal(progress.at(-1),1)
})

test('lack of parallel shader support still prepares every variant and allows context loss to propagate',async()=>{
  let linked=0,lost=false
  const gl={getExtension:()=>null,isContextLost:()=>lost}
  const a={program:{},getUniforms:()=>linked++}
  const renderer={getContext:()=>gl,info:{programs:[a,{...a}]}} as unknown as T.WebGLRenderer
  await finishPrograms(renderer,()=>{})
  assert.equal(linked,2)
  lost=true
  await assert.rejects(finishPrograms(renderer,()=>{}),/context lost/)
})

test('do not poll old handles if a device restore finished between polls',async()=>{
  let queries=0
  const gl={getExtension:()=>({COMPLETION_STATUS_KHR:1}),isContextLost:()=>false,
    getProgramParameter:()=>++queries!==1}
  const cold={program:{},getUniforms:()=>assert.fail('stale GL handle')}
  const renderer={getContext:()=>gl,info:{programs:[cold]}}
  await assert.rejects(finishPrograms(renderer as unknown as T.WebGLRenderer,()=>{
    renderer.info={programs:[]}
  }),/context lost/)
  assert.equal(queries,1)
})

test('small animals keep their own skeleton through visibility changes',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),w=new World()
  const mammals=new SmallGame(scene)
  const [a,b,c]=w.burrows.animals
  for(const m of w.burrows.animals)m.burrow=1
  a.burrow=b.burrow=0
  camera.position.set(a.x,a.y,a.z)
  const at=(m:typeof b)=>scene.children.find(o=>o.visible&&o.position.x===m.x&&o.position.z===m.z)
  mammals.update(w,camera)
  const first=at(a),second=at(b)
  assert.ok(first&&second)
  a.burrow=1
  c.burrow=0
  mammals.update(w,camera)
  assert.equal(second,at(b))
  assert.ok(at(c))
  assert.notEqual(first,at(c))
  assert.ok(!first.visible)
  a.burrow=0
  mammals.update(w,camera)
  assert.equal(first,at(a))
  assert.equal(scene.children.length,3)
})
