import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {readRig} from '../tools/measure-rigs.mjs'
import {Rig} from '../src/render/pose.ts'
import {blink} from '../src/render/face.ts'
import {Animal} from '../src/sim/animal.ts'

const models=[
  ['rex','tyrannosaurus-rex'],['trike','triceratops'],['brachio','brachiosaurus'],
  ['anky','ankylosaurus'],['para','parasaurolophus'],['stego','stegosaurus'],
  ['spino','spinosaurus'],['ptera','pteranodon'],['raptor','velociraptor']
] as const
const rigs=new Map<string,Rig>()
async function body([kind,name]:typeof models[number]){
  if(!rigs.has(kind)){
    const m=await readRig(name)
    const a=new Animal(0,kind,0,0,0)
    rigs.set(kind,new Rig({scene:m.scene,clips:new Map(m.animations.map(c=>[c.name,c])),speeds:new Map()},a))
  }
  return rigs.get(kind)!
}

test('the eyelid and retracted lip retain unit normals facing the same hemisphere throughout closure',async()=>{
  for(const entry of models){
    const g=(await body(entry)).face.geometry,kind=entry[0]
    const normal=new Vector3(),target=new Vector3()
    assert.equal(g.morphTargetsRelative,false)
    const moved:number[]=[]
    for(const shape of g.morphAttributes.normal!){
      let changed=0,min=1,error=0
      for(let i=0;i<shape.count;i++){
        normal.fromBufferAttribute(g.attributes.normal,i)
        target.fromBufferAttribute(shape,i)
        if(normal.distanceTo(target)>.05)changed++
        min=Math.min(min,target.dot(normal))
        error=Math.max(error,Math.abs(1-target.length()))
      }
      assert.ok(min>.2&&error<.00001,JSON.stringify({kind,min,error}))
      moved.push(changed)
    }
    assert.equal(moved.length,2)
    assert.ok(moved[0]>500,kind+' blink')
    if(kind==='rex'||kind==='raptor'||kind==='brachio')assert.ok(moved[1]>300,kind+' lip')
  }
})

test('inhaling and loading the limbs rotate the underlying skin without a crease at the margin',async()=>{
  for(const entry of models){
    const kind=entry[0]
    if(kind==='raptor'||kind==='ptera')continue
    const g=(await body(entry)).meshes.get('Body')!.geometry
    const normal=new Vector3(),delta=new Vector3()
    const targets=g.morphAttributes.normal!
    assert.equal(g.morphTargetsRelative,true)
    assert.equal(targets.length,g.morphAttributes.position!.length)
    assert.ok(targets.length>=3)
    for(const shape of targets){
      let changed=0,peak=0,error=0
      for(let i=0;i<shape.count;i++){
        normal.fromBufferAttribute(g.attributes.normal,i)
        delta.fromBufferAttribute(shape,i)
        if(delta.lengthSq()>.0001)changed++
        peak=Math.max(peak,delta.length())
        error=Math.max(error,Math.abs(1-normal.add(delta).length()))
      }
      assert.ok(changed>25&&peak<.32&&error<.00005,JSON.stringify({kind,shape:shape.name,changed,peak,error}))
    }
  }
})

test('the tongue rises inside the mandible while the vaulted palate stays on the skull',async()=>{
  const rig=await body(models[0]),face=rig.face
  const {uv,skinIndex,skinWeight,position}=face.geometry.attributes
  const opened=face.geometry.morphAttributes.position![1]
  const bone=(i:number)=>face.skeleton.bones[skinIndex.getX(i)].name
  const a=new Vector3(),b=new Vector3()
  let raised=0,roof=0,flex=0,peak=0
  for(let i=0;i<position.count;i++){
    const u=-uv.getX(i)
    if(u<5)continue
    a.fromBufferAttribute(position,i)
    b.fromBufferAttribute(opened,i)
    if(u<=6){
      assert.equal(bone(i),'Jaw')
      assert.equal(skinWeight.getX(i),1)
      // The submental fold curves upwards at the very tip. Keep the
      // flexing surface behind it, above the bottom of the chin.
      assert.ok(a.z<4.385&&a.y>3.97)
      assert.ok(b.y>=a.y)
      peak=Math.max(peak,b.y-a.y)
      if(b.y-a.y>.018)raised++
    }else if(u<=8){
      assert.equal(bone(i),'Head')
      assert.ok(a.equals(b))
      roof++
    }else if(u>=11){
      assert.equal(bone(i),'Head')
      assert.equal(face.skeleton.bones[skinIndex.getY(i)].name,'Jaw')
      assert.ok(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)-1)<1e-6)
      if(a.distanceTo(b)>.003)flex++
    }
  }
  assert.ok(peak>.048&&peak<.084)
  assert.ok(raised>215&&roof>625&&flex>105)
})

test('the dorsal scales share the body muscle pose and follow the spine through a turn',async()=>{
  const rig=await body(models[0]),animal=rig.animal
  const bodyMesh=rig.meshes.get('Body')!,back=rig.crest!
  assert.equal(back.skeleton,bodyMesh.skeleton)
  assert.equal(back.material,bodyMesh.material)
  assert.equal(back.morphTargetInfluences,bodyMesh.morphTargetInfluences)
  const {position,normal,uv,skinWeight,skinIndex}=back.geometry.attributes
  const tip=new Vector3()
  let peaks=0
  for(let i=0;i<position.count;i++){
    let weight=0
    for(let k=0;k<4;k++){
      weight+=skinWeight.getComponent(i,k)
      assert.ok(skinIndex.getComponent(i,k)<bodyMesh.skeleton.bones.length)
    }
    assert.ok(Math.abs(weight-1)<1e-6)
    if(uv.getY(i)<.99)continue
    peaks++
    assert.ok(tip.fromBufferAttribute(normal,i).y>.36)
  }
  assert.ok(peaks>=120&&position.count<9600)
  const edges=back.geometry.index!.array
  const pts=Array.from({length:position.count},()=>new Vector3())
  animal.walk=1
  let longest=0
  for(let i=0;i<80;i++){
    animal.stride=i*.018
    animal.yaw=Math.sin(i*.039)
    rig.update(i/60)
    if(i%5===0){
      for(let j=0;j<position.count;j++)back.getVertexPosition(j,pts[j])
      for(let k=0;k<edges.length;k+=3)
        longest=Math.max(longest,pts[edges[k]].distanceTo(pts[edges[k+1]]))
    }
  }
  assert.ok(longest>0&&longest<.139,'edge length '+longest)
  rig.update(1.36,false)
  assert.equal(back.visible,false)
})

test('orbital scales stay on both cheeks through the warning, charge and recoil',async()=>{
  const rig=await body(models[1]),a=rig.animal
  const head=rig.meshes.get('Head_1')!,caps=rig.crest!
  assert.equal(caps.skeleton,head.skeleton)
  assert.equal(caps.material,head.material)
  const {position,normal,uv,skinWeight,skinIndex}=caps.geometry.attributes
  const peaks=[0,0]
  for(let i=0;i<position.count;i++){
    let sum=0
    for(let k=0;k<4;k++){
      sum+=skinWeight.getComponent(i,k)
      assert.ok(skinIndex.getComponent(i,k)<head.skeleton.bones.length)
    }
    assert.ok(Math.abs(sum-1)<1e-6)
    if(uv.getY(i)<.99)continue
    const side=Math.sign(position.getX(i))
    peaks[side===1?1:0]++
    assert.ok(normal.getX(i)*side>.25,'cap normal '+normal.getX(i)*side)
  }
  assert.ok(peaks.every(count=>count>39))
  const edges=caps.geometry.index!.array
  const pts=Array.from({length:position.count},()=>new Vector3())
  let longest=0,strain=0
  a.displayAt=2
  for(let i=0;i<160;i++){
    if(i===61)a.do('charge',.96)
    if(i===118){
      a.woundAt=2+i/60
      a.woundSide=1
      a.do('none',1)
    }
    if(i>=61)a.elapsed+=1/60
    a.walk=a.gait=a.action==='charge'?1:0
    a.stride=i*.027
    rig.update(2+i/60)
    if(i%5!==0)continue
    for(let j=0;j<position.count;j++)caps.getVertexPosition(j,pts[j])
    for(let j=0;j<edges.length;j++){
      const m=edges[j],n=edges[j%3===2?j-2:j+1]
      const r=pts[m].distanceTo(pts[n])
      const rest=Math.hypot(position.getX(m)-position.getX(n),position.getY(m)-position.getY(n),position.getZ(m)-position.getZ(n))
      longest=Math.max(longest,r)
      strain=Math.max(strain,Math.abs(1-r/rest))
    }
  }
  assert.ok(longest>0&&longest<.082&&strain<.12,JSON.stringify({longest,strain}))
  rig.update(5,false)
  assert.equal(caps.visible,false)
})

test('contact initiates a reflex blink, then the lids reopen without replaying the event',()=>{
  for(const [kind] of models){
    const a=new Animal(0,kind,0,0,0)
    let t=1
    while(blink(a,t)+blink(a,t+.2)+blink(a,t+.47)>0)t+=.5
    a.woundAt=t
    a.pain=1
    a.wound=.5
    assert.equal(blink(a,t),0)
    const time=kind==='raptor'?.055:kind==='brachio'?.154:.108
    assert.equal(blink(a,t+time),1)
    a.pain=.156
    assert.ok(blink(a,t+.47)<.09)
  }
})
