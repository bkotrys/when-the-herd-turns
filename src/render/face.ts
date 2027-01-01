import * as T from 'three'
import type {Animal} from '../sim/animal.ts'
import type {Kind} from '../sim/species.ts'
import {hash,mix,smooth,TAU} from '../math.ts'
import {Surface,attach} from './anatomical-surface.ts'
import {palate} from './palate.ts'

const margins=[
  [.365,4.846,3.151,.178],[.405,4.823,3.278,.206],
  [.393,4.792,3.457,.197],[.350,4.764,3.618,.183],
  [.316,4.734,3.747,.249],[.291,4.707,3.895,.274],
  [.272,4.67,4.013,.309],[.252,4.618,4.162,.293],
  [.245,4.598,4.306,.281],[.226,4.586,4.419,.267],
  [.201,4.586,4.536,.271],[.174,4.586,4.611,.243],
  [.119,4.612,4.68,.22],[.058,4.629,4.709,.194],[0,4.633,4.714,.178]
]
const jawLine=[
  [.334,4.831,3.248,.23],[.325,4.807,3.49,.222],
  [.29,4.806,3.667,.236],[.257,4.769,3.833,.211],
  [.238,4.712,3.986,.215],[.209,4.68,4.15,.187],
  [.194,4.649,4.289,.18],[.183,4.641,4.402,.181],
  [.143,4.642,4.48,.154],[.079,4.653,4.534,.144],[0,4.655,4.547,.143]
]

/** A rounded lip turns back toward the gums, allowing the teeth to show
 * naturally when the jaws part. The lower margin follows the mandible. */
function lips(s:Surface){
  const head=s.joint('Head'),jaw=s.joint('Jaw')
  const hinge=new T.Vector3(0,4.913,3.078)
  const axis=new T.Vector3(1,0,0)
  const dark=new T.Color('#291c15'),inner=new T.Color('#593431')
  const c=new T.Color()
  for(const lower of [false,true]){
    const edge=lower?jawLine:margins
    const base=new T.Color(lower?'#6c4f38':'#563d2a')
    const line=new T.CatmullRomCurve3(edge.map(a=>new T.Vector3().fromArray(a)))
    const height=new T.CatmullRomCurve3(edge.map((a,i)=>new T.Vector3(i,a[3],0)))
    const sideway=new T.Vector3()
    for(const side of [1,-1]){
      s.patch(106,14,(_i,_j,u,v)=>{
        const start=line.getPoint(u)
        const rise=height.getPoint(u).y
        const tan=line.getTangent(u)
        sideway.set(tan.z,0,-tan.x).normalize()
        const plate=TAU*(u*(lower?18:22)+.314*Math.sin(u*19)+.21*v+side*.08)
        const wrinkle=.0036*Math.sin(plate)+.0028*Math.sin(76*u+side+v*1.6)
        const contour=v<.73?1-smooth(.04,.77,v):smooth(.765,1.37,v)
        const round=Math.sin(v*3.23)
        const width=mix(lower?-.112:-.064,.014,round)-smooth(.69,.989,v)*.047
        start.addScaledVector(sideway,width+wrinkle-.014*smooth(.71,.95,u)-.006*Math.sin(TAU*v))
        start.y+=(lower?-1:1)*(rise*contour*(lower?.761:1)+wrinkle)
        start.y-=lower?0:.019*smooth(.28,.61,u)
        start.x*=side
        const retract=start.clone()
        // Lift the rolled margin about its gum attachment. Moving the
        // centre faster than its edge would turn the lip inside out.
        const amount=smooth(.19,.385,u)*(1-contour)
        retract.y+=(lower?-.012:Math.min(.13,rise*.84))*amount
        retract.x-=side*.005*amount
        retract.z-=.01*amount
        if(lower)for(const p of [start,retract])p.sub(hinge).applyAxisAngle(axis,.344).add(hinge)
        c.copy(base).lerp(dark,smooth(.21,.785,v)).lerp(inner,smooth(.789,1,v))
        c.multiplyScalar(.87+.16*hash(Math.floor(54*u),6))
        s.point(start,c,(lower?-3:-1)-u,v,lower?jaw:head,0,0,undefined,retract)
      },side>0!==lower)
    }
  }
  // The corner of the mouth stretches between the skull and moving jaw.
  for(const side of [1,-1]){
    s.patch(18,12,(_i,_j,u,v)=>{
      const x=.398-.133*u+.012*Math.sin(v*Math.PI)-.102*(1-smooth(0,.5,u))-.135*smooth(.633,1,v)-.058*(1-smooth(0,.3,v))
      const z=3.12+.465*u-.053*Math.sin(Math.PI*v)
      const y=4.996-.14*u-v*(.419+.134*u)
      c.set('#654730').lerp(inner,smooth(.6,1,u)*Math.sin(v*Math.PI))
      c.multiplyScalar(.8+.104*Math.sin(u*48+v*7))
      s.point(new T.Vector3(x*side,y,z),c,u,v,head,jaw,smooth(.17,.95,v))
    },side<0)
  }
}

/** The source maxilla ends its tooth row at the front of the mouth.
 * Fit recurved, progressively smaller crowns behind it, seated between
 * the tongue and the rolled upper lip. A second UV interval identifies
 * the enamel and carries root-to-tip depth to the material. */
function maxillaryRow(s:Surface){
  const bone=s.joint('Head')
  const rows=[
    [.244,4.902,3.535,.147,.024], [.234,4.887,3.624,.158,.028],
    [.226,4.858,3.711,.183,.031], [.221,4.846,3.798,.179,.03],
    [.216,4.834,3.887,.211,.033]
  ]
  const color=new T.Color('#d7c6a4')
  for(const side of [-1,1])for(let i=0;i<rows.length;i++){
    const [x,y,z,h,r]=rows[i]
    const age=.884+.142*hash(i,258,side)
    s.patch(15,9,(_i,_j,u,t)=>{
      const phi=TAU*u
      const bend=t*t*(.023+.019*hash(i,side,173))
      const radius=r*Math.pow(Math.max(.003,1-t**1.286),.647)*
        (1+.045*Math.cos(4*phi)+.016*Math.sin(7*phi+t))
      const point=new T.Vector3((x+radius*Math.cos(phi)-.009*t*t)*side,
        y-h*t*age,z+radius*1.14*Math.sin(phi)-bend)
      s.point(point,color,2+u,t,bone)
    },side>0)
  }
}

function browseLip(s:Surface){
  const bone=s.joint('Head')
  const line=new T.CatmullRomCurve3([
    [.228,11.122,5.742],[.264,11.107,5.861],[.27,11.077,5.98],
    [.258,11.052,6.11],[.256,11.037,6.213],[.249,11.014,6.334],
    [.236,10.981,6.466],[.236,10.944,6.59],[.232,10.911,6.705],
    [.221,10.887,6.798],[.202,10.872,6.863],[.164,10.877,6.925],
    [.101,10.898,6.974],[0,10.916,6.996]
  ].map(p=>new T.Vector3().fromArray(p)))
  const dark=new T.Color('#302822'),outer=new T.Color('#655c49')
  for(const side of [1,-1]){
    s.patch(57,10,(i,_j,u,v)=>{
      const p=line.getPoint(u),tan=line.getTangent(u)
      const normal=new T.Vector3(tan.z,0,-tan.x).normalize()
      const variation=.0013*Math.sin(91*u+u*v)+.0023*Math.sin(63*u)
      const round=Math.sin(v*3.23)
      const width=mix(-.051,.023,round)-smooth(.72,1,v)*.042
      p.addScaledVector(normal,width+variation)
      p.y+=(.216-.059*smooth(.28,.934,u))*(1-smooth(.039,.719,v))+.024*smooth(.764,1,v)+variation-.026*smooth(.266,.715,u)
      p.x*=side
      const lifted=p.clone()
      lifted.y+=.096*smooth(.175,.446,u)*smooth(.21,.62,v)
      lifted.x-=.006*side
      const col=outer.clone().lerp(dark,smooth(.13,.697,v)).multiplyScalar(.78+.36*hash(i,411))
      s.point(p,col,u,v,bone,0,0,undefined,lifted)
    },side>0)
  }
}

function maxilla(s:Surface){
  const bone=s.joint('Head')
  const line=new T.CatmullRomCurve3([
    [.031,.911,.514],[.034,.904,.548],[.031,.90,.571],[.026,.897,.60],
    [.023,.894,.63],[.022,.893,.65],[.021,.892,.671],[.019,.893,.69],
    [.013,.895,.706],[.009,.899,.714],[0,.903,.717]
  ].map(p=>new T.Vector3().fromArray(p)))
  const dark=new T.Color('#291d16'),outer=new T.Color('#5b4227')
  for(const side of [1,-1]){
    s.patch(54,9,(i,_j,u,v)=>{
      const p=line.getPoint(u),tan=line.getTangent(u)
      const normal=new T.Vector3(tan.z,0,-tan.x).normalize()
      const variation=.0005*Math.sin(91*u+u*v)+.00031*Math.sin(63*u)
      const round=Math.sin(v*3.23)
      const width=mix(-.008,.0045,round)-smooth(.72,1,v)*.005
      p.addScaledVector(normal,width+variation)
      const rise=.023-.011*smooth(.28,.934,u),margin=smooth(.16,.631,v)
      p.y+=rise*(1-margin)+.004*smooth(.81,1,v)+variation
      p.x*=side
      const lifted=p.clone()
      lifted.y+=Math.min(.011,rise*.79)*smooth(.09,.28,u)*margin
      lifted.x-=.002*side
      const col=outer.clone().lerp(dark,smooth(.13,.697,v)).multiplyScalar(.78+.36*hash(i,411))
      s.point(p,col,u,v,bone,0,0,undefined,lifted)
    },side>0)
  }
}

const eyeMeasurements:Record<Kind,number[]>={
  rex:[.311,5.220,3.623,.061,.072,.069],trike:[.291,2.47,2.855,.037,.046,.045],
  raptor:[.03,.9495,.5585,.01,.0115,.0115],brachio:[.282,11.381,6.092,.058,.073,.072],
  ptera:[.0665,1.305,.6405,.0175,.022,.0215],
  anky:[.259,1.0295,2.427,.028,.0355,.0355],para:[.186,3.8175,3.3265,.041,.0515,.0505],
  stego:[.1555,1.5285,3.3375,.0345,.0435,.0425],spino:[.219,5.1945,4.683,.051,.0645,.063]
}

function lids(s:Surface) {
  const head=s.joint('Head')
  const [x,y,z,rx,ry,rz]=eyeMeasurements[s.kind]
  const top=new T.Color(s.kind==='brachio'?'#56514a':s.kind==='trike'||s.kind==='stego'?'#50452d':'#67442b')
  const bottom=new T.Color('#281c14')
  const col=new T.Color()
  for(const side of [-1,1])for(const upper of [-1,1]){
    s.patch(31,11,(_i,_j,u,v)=>{
      const theta=(u-.5)*Math.PI*1.06
      const arc=Math.sin(u*Math.PI)
      const size=1.058+.081*Math.exp(-((v-.097)**2)*122)
      const sink=smooth(.52,1,v)*.213
      const onSphere=(p:number)=>new T.Vector3(
        side*(x+rx*(Math.cos(theta)*Math.cos(p)*size-sink)),
        y+ry*Math.sin(p)*size,z+rz*Math.sin(theta)*Math.cos(p)*size)
      const a=Math.sin(u*Math.PI)*(.406+.032*upper)+.014*Math.sin(u*14)+.058*(u-.5)*upper
      const phi=upper*mix(a,1.644,v)
      const down=upper*mix(-.053*arc,1.644,v)
      col.copy(bottom).lerp(top,smooth(.023,.367,v))
      col.multiplyScalar(.79+.16*Math.sin(v*16)+.09*hash(_i,_j))
      s.point(onSphere(phi),col,u,v,head,0,0,onSphere(down))
    },upper*side<0)
  }
}

const cache=new WeakMap<T.BufferGeometry,T.BufferGeometry>()
export function makeFace(root:T.Group,meshes:Map<string,T.SkinnedMesh>,kind:Kind) {
  const base=meshes.get('Head_1')!
  let g=cache.get(base.geometry)
  if(!g){
    const surface=new Surface(kind,base.skeleton)
    if(kind==='rex'){lips(surface);maxillaryRow(surface);palate(surface)}
    if(kind==='raptor')maxilla(surface)
    if(kind==='brachio')browseLip(surface)
    lids(surface)
    g=surface.build(true)
    cache.set(base.geometry,g)
  }
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.632,side:T.DoubleSide})
  const mesh=attach(root,base,'Face tissue',g,material)
  meshes.set(mesh.name,mesh)
  return mesh
}

export function blink(a:Animal,time:number){
  const cycle=4.464+3.09*a.hue
  const t=(time+hash(a.id,652)*cycle)%cycle
  const duration=a.kind==='raptor'?.114:a.kind==='brachio'?.284:.207
  const drowse=a.headDown*(.48+.52*smooth(-.41,.331,Math.cos(time*.731+a.hue*TAU)))
  const normal=smooth(0,duration*.37,t)*(1-smooth(duration*.46,duration,t))
  const age=time-a.woundAt
  // The head recoils before the lids meet. Start from the current aperture,
  // hold through the first pull, then let the animal squint as it recovers.
  let recoil=0
  if(a.woundAt>0&&age>=0&&age<1.6){
    const phase=age/duration
    const close=smooth(.076,.389,phase)
    const strain=(.29+.179*a.wound)*a.pain
    recoil=close*(1-(1-strain)*smooth(.648,1.441,phase))
  }
  if(!a.alive)return Math.max(recoil,smooth(.15,.472,a.progress))
  return Math.max(drowse,recoil,normal)
}
