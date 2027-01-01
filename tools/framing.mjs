// Measure visibility through the same ford defence while orbiting at
// different speeds. Camera collision shells approximate other animals.
// Body and mouth contact during an attack can briefly cover the head.
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {CameraRig} from '../src/controls/camera.ts'
import {neutral} from '../src/sim/animal.ts'
import {World,step} from '../src/sim/world.ts'
import {make} from './gait.mjs'

const landmarks=['Head','Jaw_End','Neck1','Chest','Spine1','Hips','Tail1','LeftThigh','RightThigh']
const arcs=[
  [419,-105,88],[-419,-105,88],[0,0,0],[332,0,60],[550,-61,109],
  [-560,-32,103],[419,-105,47],[-447,-123,54],[520,82,87],[718,-166,106]
]

async function orbit([dx,dy,steps]){
  const w=new World(),lens=new CameraRig()
  const actors=[0,1,2,3,4,10,11].map(id=>w.animals[id])
  const rigs=await Promise.all(actors.map(a=>make(a.kind,a)))
  const model=new Map(rigs.map(r=>[r.animal.id,r]))
  lens.rigs=rigs
  lens.resize(1920,1080)
  const camera=lens.camera,p=new Vector3(),ray=new Vector3(),v=new Vector3()
  let frames=0,head=0,body=0,outside=0,near=0,run=0,longest=0
  for(let i=0;i<1093;i++){
    if(i===153)w.possess(1)
    const pan=i>=462&&i<462+steps,back=i>=864&&i<951
    if(pan)lens.look(dx/steps,dy/steps,w)
    if(back&&dx)lens.look(-363/87,-35/87,w)
    const input=neutral()
    input.steer=i>=287&&i<352||i>=620&&i<683?1:i>=377&&i<462||i>=758&&i<812?-1:0
    input.run=i>=60&&i<147
    input.thrust=input.run||i>=697&&i<864?1:i>=560&&i<620?-1:0
    input.orbit=pan||back
    input.primary=i>=164&&i<573
    input.pressed=i===164
    input.release=i===573
    input.call=i===179||i===864
    lens.input(w,input,step)
    w.tick(input)
    w.consume()
    lens.after(w,input)
    for(const rig of rigs)rig.update(w.time,true,1)
    for(const rig of rigs){
      const prey=model.get(rig.animal.biteTarget)
      if(rig.animal.biteContact&&prey)rig.pinBite(prey,w.time)
    }
    const player=model.get(w.playerAnimal.id)
    lens.update(w,player,step)
    if(i<420)continue
    frames++
    assert.equal(player,rigs[1])
    const others=lens.bodies.shells.slice(0,lens.bodies.count).filter(s=>s.owner!==player.animal.id)
    if(others.some(s=>v.set(s.x,s.y,s.z).distanceTo(camera.position)-s.r<1.38))near++
    let blocked=0
    for(const name of landmarks){
      const joint=player.bones.get(name)
      if(!joint)continue
      p.setFromMatrixPosition(joint.matrixWorld)
      ray.subVectors(p,camera.position)
      const length=ray.length()
      ray.normalize()
      const hidden=others.some(s=>{
        v.set(s.x,s.y,s.z).sub(camera.position)
        const along=v.dot(ray)
        return along>=0&&along<length-.55&&v.lengthSq()-along*along<(s.r*.96)**2
      })
      if(hidden)blocked++
      if(name==='Head'){
        if(hidden)head++
        run=hidden?run+1:0
        longest=Math.max(longest,run)
      }
      p.project(camera)
      if(!Number.isFinite(p.x+p.y+p.z)||Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))>1)outside++
    }
    if(blocked>=4)body++
  }
  return {dx,dy,steps,frames,head,body,longest,near,outside}
}

const result=[]
for(const arc of arcs.slice(0,process.argv.includes('--sweep')?arcs.length:1)){
  result.push(await orbit(arc))
}
console.table(result)
for(const row of result){
  assert.equal(row.outside,0)
  assert.ok(row.longest*step<.32&&row.head/row.frames<.05)
  assert.ok(row.body/row.frames<.025&&row.near/row.frames<.085)
}
assert.equal(result[0].head+result[0].body+result[0].near,0)
