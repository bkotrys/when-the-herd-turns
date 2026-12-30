import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group,Vector3} from 'three'
import {readRig} from '../tools/measure-rigs.mjs'
import {Rig} from '../src/render/pose.ts'
import {Animal,neutral} from '../src/sim/animal.ts'
import {World} from '../src/sim/world.ts'
import {ground} from '../src/terrain.ts'

async function animate(name:string,a:Animal){
  const m=await readRig(name)
  return new Rig({scene:m.scene,clips:new Map(m.animations.map(c=>[c.name,c])),speeds:new Map()},a)
}

test('land out of a bank, run out and take off again without popping or dragging wing tips',async()=>{
  const w=new World()
  const a=new Animal(0,'ptera',1,24,0)
  a.air=true
  a.y+=3.264
  a.speed=11.8
  w.animals=[a]
  const rig=await animate('pteranodon',a)
  let min=Infinity,jerk=0,previous:number|undefined
  let grounded=0,maxBank=0,maxFold=0
  const p=new Vector3()
  for(let i=0;i<278;i++){
    w.tick({...neutral(),climb:i<112?-1:1,steer:i<29?.27:0})
    rig.update(w.time)
    const hip=rig.bones.get('Hips')!.getWorldPosition(p).y
    if(previous!=null)jerk=Math.max(jerk,Math.abs(hip-previous))
    previous=hip
    maxBank=Math.max(maxBank,Math.abs(a.bank))
    if(!a.air)grounded++
    for(const side of ['Left','Right']){
      for(const joint of ['Finger_End','FingerC','FingerB']){
        rig.bones.get(side+joint)!.getWorldPosition(p)
        min=Math.min(min,p.y-ground(p.x,p.z))
        maxFold=Math.max(maxFold,Math.abs(p.y-hip))
      }
    }
  }
  assert.ok(a.air&&a.clearance>4)
  assert.ok(maxFold>1.3&&maxBank>.07&&grounded>30)
  assert.ok(jerk<.17,'largest step '+jerk)
  assert.ok(min>-.01,'lowest wing sample '+min)
})

test('upper teeth stay with the skull at maximum gape',async()=>{
  const rex=new Animal(0,'rex',0,0,0)
  const rig=await animate('tyrannosaurus-rex',rex)
  const head=rig.meshes.get('Head_1')!
  const g=head.geometry
  const teeth=[586,599,721,857,1426,1434,1694,2017,2374,5278,5573,5943,6233]
  const sample=()=>{
    const v=new Vector3()
    return teeth.map(i=>{
      head.getVertexPosition(i,v)
      return rig.bones.get('Head')!.worldToLocal(head.localToWorld(v)).clone()
    })
  }
  rig.update(0)
  const start=sample()
  rex.do('bite',1.22)
  rex.elapsed=.33*rex.duration
  rig.update(rex.elapsed)
  assert.ok(g.attributes.position.count>Math.max(...teeth))
  assert.ok(rig.bones.get('Jaw')!.rotation.x>.22)
  assert.ok(rig.face.morphTargetInfluences![1]>.8)
  const end=sample()
  for(let i=0;i<teeth.length;i++)assert.ok(start[i].distanceTo(end[i])<.001)
})

test('both front crowns retain their taper without an inverted or flattened tip',async()=>{
  const rig=await animate('tyrannosaurus-rex',new Animal(0,'rex',0,0,0))
  const g=rig.meshes.get('Head_1')!.geometry
  for(const row of [[4999,5015,5314,5622,5338,5060],[2376,2387,2719,2737,2423,2746,2454,2756]]){
    for(let i=1;i<row.length;i++){
      const gap=g.attributes.position.getY(row[i])-g.attributes.position.getY(row[i-1])
      assert.ok(gap>.003,'vertical spacing in enamel '+gap)
    }
    const tip=g.attributes.position.getY(row[0])
    assert.ok(tip>4.5&&tip<4.53)
  }
})

test('the sauropod follows a bending bough, bites it once and releases it',async()=>{
  const w=new World()
  w.possess(5)
  const a=w.playerAnimal
  const rig=await animate('brachiosaurus',a)
  const bough=w.habitat.food[1]
  assert.equal(bough.type,'crown')
  const before=bough.amount
  let measured=false,min=bough.y,bites=0
  for(let i=0;i<230;i++){
    w.tick({...neutral(),use:i===0})
    rig.update(w.time)
    min=Math.min(min,bough.y)
    for(const e of w.consume())if(e.type==='eat'&&e.source===a.id)bites++
    if(a.action==='eat'&&a.progress>.416&&a.progress<.46){
      const jaw=rig.bones.get('Jaw_End')!.getWorldPosition(new Vector3())
      const head=rig.bones.get('Head')!.getWorldPosition(new Vector3())
      assert.ok(jaw.distanceTo(bough)<.04)
      assert.ok(jaw.x>head.x+.42)
      measured=true
    }
  }
  assert.ok(measured&&bough.y-min>.49)
  assert.equal(bites,1)
  assert.equal(bough.amount,before-1)
  assert.ok(a.hunger<.2)
})

test('bending down to drink leaves the loaded forefeet planted',async()=>{
  const a=new Animal(0,'brachio',0,0,0)
  a.y=0
  a.do('drink',5)
  a.goal={x:0,y:.032,z:6.99}
  const rig=await animate('brachiosaurus',a)
  rig.feet.elevation=()=>0
  const left=rig.bones.get('LeftHand')!
  rig.update(0)
  const start=left.getWorldPosition(new Vector3())
  for(let i=1;i<300;i++){
    a.elapsed=i/60
    rig.update(a.elapsed)
    const p=left.getWorldPosition(new Vector3())
    assert.ok(start.distanceTo(p)<.026)
    if(i===136)assert.ok(rig.bones.get('Jaw_End')!.getWorldPosition(p).distanceTo(a.goal)<.01)
  }
})

test('a grounded raptor can vault the broken trunk at the ford and land on two feet',async()=>{
  const w=new World()
  const a=new Animal(0,'raptor',-7.5,4.52,Math.PI)
  w.animals=[a]
  const rig=await animate('velociraptor',a)
  const log=w.habitat.obstacles.find(o=>o.type==='log'&&o.x===-7.5)!
  const p=new Vector3()
  let gap=Infinity,samples=0
  for(let i=0;i<67;i++){
    const last=a.z
    w.tick({...neutral(),thrust:1,pressed:i===0})
    rig.update(w.time)
    for(const bone of ['LeftFoot','RightFoot','Hips']){
      rig.bones.get(bone)!.getWorldPosition(p)
      if(Math.abs(p.z-log.z)<.25){
        gap=Math.min(gap,p.y-log.y-log.height)
        samples++
      }
    }
    assert.ok(Math.abs(last-a.z)<.145)
  }
  assert.ok(a.z<1&&samples>=9&&gap>-.028,JSON.stringify({samples,gap,z:a.z}))
  assert.equal(w.events.filter(e=>e.type==='step'&&e.material==='water').length,2)
  const walking=new Animal(0,'raptor',-7.5,4.52,Math.PI)
  w.animals=[walking]
  for(let i=0;i<160;i++)w.tick({...neutral(),thrust:1})
  assert.ok(walking.z>3&&walking.z<3.86&&walking.collision>0)
})

test('drinking reaches the water with planted feet in the eight shorter-necked rigs',async()=>{
  for(const [kind,name] of [
    ['rex','tyrannosaurus-rex'],['trike','triceratops'],
    ['raptor','velociraptor'],['ptera','pteranodon'],
    ['anky','ankylosaurus'],['para','parasaurolophus'],['stego','stegosaurus'],['spino','spinosaurus']
  ] as const){
    const a=new Animal(0,kind,0,0,0)
    a.y=0
    a.do('drink',3.3)
    a.goal=a.at(a.species.feedReach)
    const rig=await animate(name,a)
    rig.feet.elevation=()=>0
    rig.update(0)
    const base=rig.feet.legs.map(l=>l.foot.getWorldPosition(new Vector3()))
    const pt=new Vector3()
    for(let i=1;i<=128;i++){
      a.elapsed=i/60
      rig.update(a.elapsed)
      if(i<80||i>117)continue
      const d=rig.bones.get('Jaw_End')!.getWorldPosition(pt).distanceTo(a.goal)
      assert.ok(d<.05,kind+' jaw gap '+d)
      for(let j=0;j<base.length;j++){
        const drift=rig.feet.legs[j].foot.getWorldPosition(pt).distanceTo(base[j])
        assert.ok(drift<.01,kind+' anchor drift '+drift)
      }
    }
  }
})

test('the articulated bill actually reaches the struck flank on the dive',async()=>{
  const w=new World()
  for(let i=0;i<15;i++)w.tick()
  w.select('ptera')
  const a=w.playerAnimal
  const rig=await animate('pteranodon',a)
  const p=new Vector3()
  const gaps:number[]=[]
  for(let f=0;f<151;f++){
    w.tick({...neutral(),climb:f<61?-1:0,pressed:f===61})
    rig.update(w.time)
    if(a.catchId>=0&&a.catchAge===0){
      const target=a.goal!
      for(const alpha of [0,.5,1]){
        rig.update(w.time,true,alpha)
        rig.bill!.getWorldPosition(p)
        gaps.push(Math.hypot(p.x-target.x,p.y-target.y,p.z-target.z))
      }
    }
  }
  assert.equal(gaps.length,3)
  assert.ok(Math.max(...gaps)<.053,'contact errors in metres '+gaps.join())
})

test('fern grazers crop once, lift a sprig clear and chew above the soil',async()=>{
  for(const [kind,name] of [
    ['trike','triceratops'],['anky','ankylosaurus'],['para','parasaurolophus'],['stego','stegosaurus']
  ] as const){
    const a=new Animal(0,kind,0,0,0)
    a.y=0
    a.do('eat',3.35)
    a.goal=a.at(a.species.feedReach,.65)
    const rig=await animate(name,a)
    rig.feet.elevation=()=>0
    const tip=new Vector3()
    let low=Infinity,high=0,opens=0,prior=false
    for(let i=0;i<201;i++){
      a.elapsed=i/60
      a.hit=a.progress>=.42
      rig.update(a.elapsed)
      if(!a.hit)continue
      rig.bones.get('Jaw_End')!.getWorldPosition(tip)
      if(i===85)assert.ok(tip.distanceTo(a.goal)<.063,kind+' missed the crown')
      low=Math.min(low,tip.y)
      if(a.progress<.75)high=Math.max(high,tip.y)
      const open=rig.bones.get('Jaw')!.rotation.x>(kind==='para'?-.06:kind==='stego'?-.116:-.189)
      if(open&&!prior)opens++
      prior=open
    }
    assert.ok(low>.52&&high>.87&&opens>=2,JSON.stringify({kind,low,high,opens}))
  }
})

test('the folded membrane gathers above the wrist on a sloping bank and the finger unfurls smoothly',async()=>{
  for(const [steer,duration] of [[1,60],[-1,90]]){
    const w=new World()
    for(let i=0;i<15;i++)w.tick()
    w.select('ptera')
    const a=w.playerAnimal
    const rig=await animate('pteranodon',a)
    const p=new Vector3()
    const previous=new Map<string,Vector3>()
    let low=Infinity,largestStep=0
    for(let i=1;i<=360;i++){
      w.tick({...neutral(),climb:i<=270?-1:1,steer:i<=duration?steer:0})
      rig.update(w.time)
      for(const side of ['Left','Right']){
        const bone=rig.bones.get(side+'Finger_End')!
        bone.getWorldPosition(p)
        if(previous.has(side))largestStep=Math.max(largestStep,previous.get(side)!.distanceTo(p))
        previous.set(side,p.clone())
        if(i%3!==0||a.air)continue
        const membrane=rig.meshes.get('Wing_'+side[0])!
        membrane.skeleton.update()
        for(let j=0;j<membrane.geometry.attributes.position.count;j++){
          membrane.getVertexPosition(j,p).applyMatrix4(membrane.matrixWorld)
          low=Math.min(low,p.y-ground(p.x,p.z))
        }
      }
    }
    assert.ok(a.air&&low>-.017&&low<.08&&largestStep<.68,JSON.stringify({steer,low,largestStep}))
  }
})

test('retiring a body releases its bone textures and keeps the surviving pack intact',async()=>{
  const m=await readRig('velociraptor')
  const model={scene:m.scene,clips:new Map(m.animations.map(c=>[c.name,c])),speeds:new Map()}
  const scene=new Group()
  const [gone,survivor]=[0,1].map(id=>{
    const rig=new Rig(model,new Animal(id,'raptor',id,0,0))
    scene.add(rig.root)
    for(const sk of new Set([...rig.meshes.values()].map(mesh=>mesh.skeleton)))sk.computeBoneTexture()
    return rig
  })
  const a=gone.meshes.get('Body')!,b=survivor.meshes.get('Body')!
  assert.ok(a.geometry===b.geometry&&a.skeleton!==b.skeleton&&a.material!==b.material)
  assert.ok(a.skeleton.boneTexture&&b.skeleton.boneTexture)
  let shared=0,local=0
  b.geometry.addEventListener('dispose',()=>shared++)
  b.material.addEventListener('dispose',()=>shared++)
  survivor.feathers[0].material.addEventListener('dispose',()=>shared++)
  a.material.addEventListener('dispose',()=>local++)
  gone.feathers[0].material.addEventListener('dispose',()=>local++)
  gone.dispose()
  assert.ok(gone.root.parent===null&&survivor.root.parent===scene)
  for(const mesh of gone.meshes.values())assert.ok(!mesh.skeleton.boneTexture)
  assert.ok(b.skeleton.boneTexture)
  assert.equal(local,2)
  assert.equal(shared,0)
  survivor.update(5)
  b.skeleton.update()
  assert.ok(b.skeleton.boneMatrices.every(Number.isFinite))
})
