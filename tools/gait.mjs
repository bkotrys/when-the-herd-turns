import {Vector3} from 'three'
import {Rig} from '../src/render/pose.ts'
import {Animal} from '../src/sim/animal.ts'
import {readRig} from './measure-rigs.mjs'

const files={rex:'tyrannosaurus-rex',trike:'triceratops',raptor:'velociraptor',brachio:'brachiosaurus',ptera:'pteranodon',
  anky:'ankylosaurus',para:'parasaurolophus',stego:'stegosaurus',spino:'spinosaurus'}

export async function make(kind,live){
  const gltf=await readRig(files[kind])
  const model={scene:gltf.scene,clips:new Map(gltf.animations.map(c=>[c.name,c])),speeds:new Map()}
  const a=live??new Animal(0,kind,0,0,0)
  if(!live)a.x=a.y=a.z=a.yaw=0
  const rig=new Rig(model,a)
  if(!live)rig.feet.elevation=()=>0
  return rig
}

/** Use the actual skinned pad of the foot as probe, not the IK anchor. */
export function probes(rig){
  const mesh=rig.meshes.get('Body')
  const p=mesh.geometry.attributes.position
  return rig.feet.legs.map(leg=>{
    const foot=leg.foot.getWorldPosition(new Vector3())
    const band=[]
    let min=Infinity,max=-Infinity
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      if(Math.sign(x)!==leg.side||y>leg.sole*1.35||Math.abs(z-foot.z)>leg.sole*5)continue
      min=Math.min(z,min)
      max=Math.max(z,max)
      band.push(i)
    }
    const length=max-min
    // A weight-bearing point near the middle of the pad, not the claw tip.
    const score=i=>p.getY(i)+.094*Math.abs(p.getZ(i)-(min+.45*length))+.07*Math.abs(p.getX(i)-foot.x)
    const index=band.sort((a,b)=>score(a)-score(b))[0]
    const v=new Vector3()
    return {leg,index,length,point(){
      mesh.getVertexPosition(index,v)
      return v.applyMatrix4(mesh.matrixWorld)
    },prev:null,frames:0,maxDrift:0,maxHeight:0,footY:0,last:0,mid:0,cycles:0,vertices:band}
  })
}

/** Simulate straight travel across a perfectly level calibration plane.
 * Group successive frames spanning the middle of each support period. */
export async function assess(kind,running=false,backwards=false,debug=false,rate=60){
  const rig=await make(kind),a=rig.animal
  const samples=probes(rig)
  const speed=(running?a.species.run:a.species.walk)*(backwards?-.48:1)
  a.speed=speed
  a.walk=1
  a.motion=Math.abs(speed)
  a.gait=running?1:0
  a.strideLength=a.species.cycle[Number(running)]
  const seconds=a.strideLength/Math.abs(speed)
  const frames=Math.ceil(rate*seconds*4.5)
  for(let i=0;i<=frames;i++){
    a.z=speed*i/rate
    a.stride=a.z/a.strideLength
    rig.update(i/rate,true,1)
    if(i<rate*seconds*1.11)continue
    for(const s of samples){
      const l=s.leg
      const p=s.point()
      const v=new Vector3().setFromMatrixPosition(l.foot.matrixWorld)
      if(debug&&i<rate*seconds*2.15&&l.side===1){
        console.log(l.foot.name,...[a.stride,v.x,v.y,v.z,p.y,p.z,l.weight].map(x=>x.toFixed(3)))
      }
      if(l.weight>.995){
        if(!s.prev){s.prev=p.clone();s.cycles++}
        const d=Math.hypot(s.prev.x-p.x,s.prev.z-p.z)
        if(d>s.maxDrift){s.maxDrift=d;s.mid=a.stride}
        s.maxHeight=Math.max(s.maxHeight,Math.abs(p.y))
        s.footY+=p.y
        s.frames++
      }else s.prev=null
    }
  }
  return samples.map(s=>({
    kind,mode:backwards?'back':running?'run':'walk',foot:s.leg.foot.name,contacts:s.cycles,frames:s.frames,
    length:+s.length.toFixed(3),driftMm:Math.round(s.maxDrift*1000),driftPct:+(100*s.maxDrift/s.length).toFixed(2),
    verticalMm:Math.round(s.maxHeight*1000),biasMm:Math.round(1000*s.footY/s.frames),phase:+s.mid.toFixed(3)
  }))
}

if(process.argv[1]?.endsWith('/gait.mjs')){
  const args=process.argv.slice(2)
  const stats=[]
  for(const kind of (args[0]&&!args[0].startsWith('-')?[args[0]]:Object.keys(files))){
    for(const mode of ['walk','run','back']){
      if(args[1]&&!args[1].startsWith('-')&&args[1]!==mode)continue
      stats.push(...await assess(kind,mode==='run',mode==='back',args.includes('--trace')))
    }
  }
  if(args.includes('--json'))console.log(JSON.stringify(stats))
  else console.table(stats)
}
