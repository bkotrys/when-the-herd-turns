import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Ray,Vector3} from 'three'
import {readRig} from '../tools/measure-rigs.mjs'
import {Rig} from '../src/render/pose.ts'
import {neutral} from '../src/sim/animal.ts'
import {World,step} from '../src/sim/world.ts'
import {CameraRig} from '../src/controls/camera.ts'
import {distance} from '../src/math.ts'
import {ground} from '../src/terrain.ts'

test('orbiting a juvenile at the half-submerged log never loses the chest below frame',async()=>{
  const w=new World()
  const a=w.animals.find(b=>b.kind==='raptor'&&b.x>110&&b.calf)!
  w.possess(a.id)
  const model=await readRig('velociraptor')
  const rig=new Rig({scene:model.scene,clips:new Map(model.animations.map(c=>[c.name,c])),speeds:new Map()},a)
  const lens=new CameraRig(),p=new Vector3()
  lens.resize(1440,810)
  let count=0,maxY=0,maxX=0
  for(let x=107.46;x<=109.46;x+=.0831)for(let z=29.2;z<31.6;z+=.0893){
    if(w.habitat.solid.near(x,z,2.4,o=>distance({x,z},o)<o.r+a.radius*.8))continue
    a.x=x
    a.z=z
    a.y=ground(x,z)
    lens.lastAltitude=rig.root.position.y=a.y
    for(const yaw of [-1.46,0,.7,1.58,2.13,Math.PI]){
      a.yaw=yaw
      // The near orbit follows the deformed muzzle. Update the rig at
      // each new world pose, just as Game.render does before the camera.
      rig.feet.reset()
      rig.update(w.time)
      for(let i=0;i<36;i++){
        lens.yaw=Math.PI*(i-18)/18
        lens.lastShoulder=1
        lens.update(w,rig,step)
        p.set(a.x,a.y+a.species.chest*a.size,a.z).project(lens.camera)
        count++
        maxX=Math.max(maxX,Math.abs(p.x))
        maxY=Math.max(maxY,Math.abs(p.y))
      }
    }
  }
  assert.ok(count>80000&&maxX<1&&maxY<1,JSON.stringify({count,maxX,maxY}))
})

test('the cone cannot select an animal behind a closer animal or a trunk',()=>{
  const w=new World(),lens=new CameraRig()
  lens.resize(1440,810)
  const cam=lens.camera
  const guardian=w.animals[1],second=w.animals[2]
  w.animals.length=3
  Object.assign(guardian,{x:.18,z:4,y:0,yaw:0})
  Object.assign(second,{x:0,z:-4,y:.85,yaw:0})
  cam.position.set(0,2.12,12)
  cam.lookAt(0,2.08,-4)
  cam.updateMatrixWorld(true)
  assert.equal(lens.target(w),guardian)
  guardian.x=-10
  assert.equal(lens.target(w),second)
  w.habitat.solid.add({x:0,y:-1,z:5,height:13,r:.6,type:'conifer',yaw:0,seed:1,fork:false})
  assert.equal(lens.target(w),undefined)
})

test('pressing O and V in one frame follows the moving animal and keeps the tracking shot continuous',async()=>{
  const w=new World()
  const a=w.playerAnimal,lens=new CameraRig()
  const model=await readRig('tyrannosaurus-rex')
  const rig=new Rig({scene:model.scene,clips:new Map(model.animations.map(c=>[c.name,c])),speeds:new Map()},a)
  lens.resize(1920,1080)
  lens.rigs=[rig]
  // Approach the screening trees on the near bank after a minute of rest.
  for(let i=0;i<60*60;i++)w.tick()
  rig.update(w.time)
  lens.update(w,rig,step)
  w.observe()
  lens.viewpoint(w)
  const previous=lens.camera.position.clone(),point=new Vector3()
  let gap=0,offscreen=0
  for(let i=0;i<60*10;i++){
    w.tick()
    rig.update(w.time)
    lens.update(w,rig,step)
    assert.ok(lens.follow&&w.observer)
    if(i>60){
      gap=Math.max(gap,previous.distanceTo(lens.camera.position))
      const neck=a.at(a.species.skull,a.species.eye)
      point.set(neck.x,neck.y,neck.z).project(lens.camera)
      if(Math.max(Math.abs(point.x),Math.abs(point.y))>1)offscreen++
    }
    previous.copy(lens.camera.position)
  }
  assert.ok(gap<.82&&offscreen===0,JSON.stringify({gap,offscreen}))
  lens.viewpoint(w)
  assert.ok(w.observer&&!lens.follow)
  w.observe()
  assert.equal(w.playerAnimal,a)
})

test('in free observation numbers find animals by the camera, not by the abandoned body',()=>{
  const w=new World()
  const former=w.playerAnimal
  w.observe()
  const other=w.animals.find(a=>a.kind==='rex'&&distance(a,former)>80)!
  w.viewpoint={x:other.x,z:other.z}
  w.select('rex')
  assert.equal(w.playerAnimal.id,other.id)
  assert.equal(w.observer,false)
})

test('the arch of a browsing neck and the bite stay in frame at three follow distances',async()=>{
  const w=new World()
  w.select('brachio')
  const a=w.playerAnimal
  const gltf=await readRig('brachiosaurus')
  const rig=new Rig({scene:gltf.scene,clips:new Map(gltf.animations.map(c=>[c.name,c])),speeds:new Map()},a)
  const views:CameraRig[]=[]
  for(const zoom of [1,.84,.591])for(const offset of [0,.5,1.32,1.71,2.1]){
    const lens=new CameraRig()
    lens.rigs=[rig]
    lens.distance=lens.requestedDistance=zoom
    lens.yaw=offset
    lens.resize(1920,1080)
    views.push(lens)
  }
  const point=new Vector3()
  let maxY=0,maxX=0,bites=0
  for(let i=0;i<364;i++){
    w.tick(i===66?{...neutral(),use:true}:undefined)
    bites+=w.consume().filter(e=>e.source===a.id&&e.type==='eat').length
    rig.update(w.time)
    for(const lens of views){
      lens.update(w,rig,step)
      if(i<30)continue
      for(const name of ['Head','Head_End','Jaw_End','Neck5']){
        point.setFromMatrixPosition(rig.bones.get(name)!.matrixWorld).project(lens.camera)
        maxX=Math.max(maxX,Math.abs(point.x))
        maxY=Math.max(maxY,Math.abs(point.y))
      }
    }
  }
  assert.equal(bites,1)
  assert.ok(maxX<.9&&maxY<.85,JSON.stringify({maxX,maxY}))
})

test('a crossing predator stays in the foreground without engulfing the shoulder camera',async()=>{
  const w=new World(),lens=new CameraRig()
  lens.resize(1920,1080)
  const stego=w.animals.find(b=>b.kind==='stego'&&!b.calf)!
  const rex=w.animals.find(b=>b.kind==='rex'&&b.id>12&&!b.calf)!
  w.possess(stego.id)
  const rigs=await Promise.all([stego,rex].map(async a=>{
    const model=await readRig(a===rex?'tyrannosaurus-rex':'stegosaurus')
    return new Rig({scene:model.scene,clips:new Map(model.animations.map(c=>[c.name,c])),speeds:new Map()},a)
  }))
  lens.rigs=rigs
  // Isolate the same forest bend as the long keyboard route. Drive only
  // the two poses to keep this regression independent of other herds.
  Object.assign(stego,{x:-49.07,z:36.143,yaw:-2.36})
  stego.y=ground(stego.x,stego.z)
  const chest=new Vector3(stego.x,stego.y+stego.species.chest*stego.size,stego.z)
  const last=new Vector3(),line=new Vector3(),to=new Vector3()
  let occluded=0,peak=0,largest=0,offscreen=0
  for(let i=0;i<60*15;i++){
    const t=i*step
    rex.x=stego.x+9.85-1.81*t
    rex.z=stego.z+.77+.829*t
    rex.y=ground(rex.x,rex.z)
    rex.yaw=Math.atan2(-1.81,.829)
    rex.walk=1
    rex.stride=t*.58
    w.time=t
    for(const rig of rigs)rig.update(t)
    lens.update(w,rigs[0],step)
    const p=lens.camera.position
    if(i>10)peak=Math.max(peak,last.distanceTo(p))
    last.copy(p)
    largest=Math.max(largest,lens.crossing)
    line.subVectors(chest,p)
    const span=line.length()
    line.normalize()
    to.copy(chest).project(lens.camera)
    if(Math.max(Math.abs(to.x),Math.abs(to.y))>1)offscreen++
    for(let j=0;j<lens.bodies.count;j++){
      const s=lens.bodies.shells[j]
      if(s.owner!==rex.id)continue
      to.set(s.x,s.y,s.z).sub(p)
      const u=to.dot(line)
      if(u>0&&u<span&&to.addScaledVector(line,-u).length()<s.r){
        occluded++
        break
      }
    }
  }
  const metrics={occluded,peak,largest,offscreen,rest:lens.crossing}
  assert.ok(occluded<18&&peak<.25&&offscreen===0,JSON.stringify(metrics))
  assert.ok(largest>1&&lens.crossing<.02,JSON.stringify(metrics))
})

test('both sides of the ford keep the eyes and jaws in frame during contact',async()=>{
  const models=await Promise.all(['tyrannosaurus-rex','triceratops'].map(name=>readRig(name)))
  for(const defend of [false,true]){
    const w=new World(),lens=new CameraRig()
    const pair=models.map((m,i)=>new Rig({
      scene:m.scene,clips:new Map(m.animations.map(c=>[c.name,c])),speeds:new Map()
    },w.animals[i]))
    lens.rigs=pair
    lens.resize(1920,1080)
    const previous=new Vector3()
    let maximum=0
    for(let i=0;i<270;i++){
      const c=neutral()
      if(defend){
        if(i===153)w.possess(1)
        if(i>=60&&i<147)Object.assign(c,{thrust:1,run:true})
        if(i>=175&&i<=212)Object.assign(c,{primary:i<212,release:i===212})
      }else Object.assign(c,{thrust:1,run:true,pressed:i===108})
      w.tick(c)
      for(const r of pair)r.update(w.time)
      lens.update(w,pair[w.player],step)
      const camera=lens.camera
      const ray=camera.getWorldDirection(new Vector3())
      if(i>2&&!lens.transition)maximum=Math.max(maximum,ray.angleTo(previous)/step)
      previous.copy(ray)
      if(defend?i<207||i>252:i<120||i>196)continue
      const rex=pair[0]
      for(const p of [rex.eye(new Vector3()),rex.bones.get('Jaw_End')!.getWorldPosition(new Vector3())]){
        p.project(camera)
        assert.ok(Math.abs(p.x)<.97&&Math.abs(p.y)<.96,JSON.stringify({defend,i,p}))
      }
    }
    assert.ok(maximum<2.55,'peak camera radians per second '+maximum)
  }
})

test('the open side of a moving frill stays visible from the first bite through the pull',async()=>{
  const w=new World(),a=w.animals[0],victim=w.animals[4]
  const [hunter,prey]=await Promise.all([a,victim].map(async actor=>{
    const m=await readRig(actor===a?'tyrannosaurus-rex':'triceratops')
    return new Rig({scene:m.scene,clips:new Map(m.animations.map(c=>[c.name,c])),speeds:new Map()},actor)
  }))
  const lens=new CameraRig(),cam=lens.camera
  lens.rigs=[hunter,prey]
  lens.resize(1920,1080)
  const azimuth=a.yaw+74*.00315
  const mesh=prey.meshes.get('Body')!
  const indices=mesh.geometry.index!.array
  const pts=Array.from({length:mesh.geometry.attributes.position.count},()=>new Vector3())
  const anchor=new Vector3(),hit=new Vector3(),ray=new Ray()
  const previous=new Vector3(),toward=new Vector3()
  let hidden=0,total=0,maxY=0,maxRate=0
  for(let i=0;i<470;i++){
    w.tick({...neutral(),thrust:i<237?1:i<285?-1:0,run:i<237,azimuth,
      pressed:i===189,primary:i>=189&&i<297,release:i===297})
    prey.update(w.time)
    hunter.update(w.time)
    hunter.pinBite(prey,w.time)
    lens.update(w,hunter,step)
    cam.getWorldDirection(toward)
    if(i>100)maxRate=Math.max(maxRate,toward.angleTo(previous)/step)
    previous.copy(toward)
    if(!a.grip||a.biteTarget!==victim.id)continue
    assert.ok(prey.skin.impacts.posedPoint(a.biteContact!,anchor))
    const distance=cam.position.distanceTo(anchor)
    ray.origin.copy(cam.position)
    ray.direction.subVectors(anchor,cam.position).normalize()
    // The frill is on the torso mesh. A test against its head sphere
    // alone misses the edge that screens the wound as the prey twists.
    for(let j=0;j<pts.length;j++)mesh.getVertexPosition(j,pts[j]).applyMatrix4(mesh.matrixWorld)
    for(let j=0;j<indices.length;j+=3){
      const p=ray.intersectTriangle(pts[indices[j]],pts[indices[j+1]],pts[indices[j+2]],false,hit)
      if(!p||p.distanceTo(cam.position)>=distance-.2)continue
      hidden++
      break
    }
    total++
    maxY=Math.max(maxY,Math.abs(anchor.project(cam).y))
  }
  assert.ok(total>60&&hidden===0&&maxY<.3&&maxRate<2.55,JSON.stringify({total,hidden,maxY,maxRate}))
})

test('running down from the opening view puts the braced defender inside the selection cone',async()=>{
  const model=await readRig('tyrannosaurus-rex')
  for(const start of [0,60,180,420]){
    const w=new World(),a=w.animals[0],lens=new CameraRig()
    lens.resize(1920,1080)
    const rig=new Rig({scene:model.scene,clips:new Map(model.animations.map(c=>[c.name,c])),speeds:new Map()},a)
    rig.update(0)
    lens.update(w,rig,0)
    const direction=lens.camera.getWorldDirection(new Vector3())
    assert.ok(direction.y>-.11&&direction.y<.02,'the opening horizon must stay in view')
    for(let i=0;i<start+104;i++){
      const move=i>=start&&i<start+87
      w.tick({...neutral(),thrust:move?1:0,run:move})
      rig.update(w.time)
      lens.update(w,rig,step)
      if(i<start+87)continue
      assert.equal(w.animals[1].action,'brace')
      assert.equal(lens.target(w),w.animals[1],'selection changed at tick '+i+' for start '+start)
    }
  }
})

test('a climb opens the horizon, keeps manual looks responsive and returns to a downward dive',async()=>{
  const w=new World(),lens=new CameraRig(),v=new Vector3()
  for(let i=0;i<15;i++)w.tick(neutral())
  assert.ok(w.select('ptera'))
  const a=w.playerAnimal,c=lens.camera
  const mesh=await readRig('pteranodon')
  const rig=new Rig({scene:mesh.scene,clips:new Map(mesh.animations.map(clip=>[clip.name,clip])),speeds:new Map()},a)
  lens.resize(1920,1080)
  let previous=0
  for(let i=16;i<725;i++){
    w.tick({...neutral(),climb:i<460?1:i<620?0:-1})
    rig.update(w.time)
    lens.update(w,rig,step)
    const pitch=Math.asin(c.getWorldDirection(v).y)
    if(i>40)assert.ok(Math.abs(pitch-previous)<.7*step,'abrupt height change at '+i)
    previous=pitch
    v.set(a.x,a.y+a.species.chest,a.z).project(c)
    assert.ok(Math.abs(v.x)<.24&&Math.abs(v.y)<.46,'lost sight of the flyer at '+i)
    if(i>=160&&i<=445)assert.ok(pitch>-.13&&pitch<-.04,'no horizon at '+i)
    if(i>=515&&i<=615)assert.ok(pitch>-.22&&pitch<-.12,'too steep during a glide at '+i)
    if(i>=695)assert.ok(pitch<-.34,'lost the dive path at '+i)
    if(i===240||i===600){
      let last=0
      for(let j=0;j<=32;j++){
        lens.pitch=j*.02
        lens.update(w,rig,0)
        const angle=Math.asin(c.getWorldDirection(v).y)
        if(j)assert.ok((angle-last)/.02>.48,'dead zone when looking up at '+lens.pitch)
        last=angle
      }
      lens.pitch=0
    }
  }
})
