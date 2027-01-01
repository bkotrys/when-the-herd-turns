import * as T from 'three'
import { clamp, mix, smooth } from '../math.ts'
import type { Action, Animal } from '../sim/animal.ts'
import { instantiate, type Model } from '../skeleton.ts'
import { prepareWings, flightFraction, trim, skim } from './flight.ts'
import { Browsing } from './browse.ts'
import { feather } from './plumage.ts'
import { Silhouette } from './silhouette.ts'
import { Runoff } from './runoff.ts'
import { prepareMuscles, loadMuscles } from './muscle.ts'
import { Muzzle } from './muzzle.ts'
import { Skin } from './hide.ts'
import { posedPoint, type Anchor } from './impact.ts'
import { favor } from '../sim/condition.ts'
import { display } from '../sim/rescue.ts'
import { strikePoint } from '../sim/anatomy.ts'
import { dipWeight } from '../sim/fishing.ts'
import { fishPose, paddle, snapWeight } from './swim.ts'
import { settle } from './settle.ts'
import { FootRig } from './stance.ts'
import { makeFace, blink } from './face.ts'
import { scutes } from './scutes.ts'
import { refineBody, sculpt } from './sculpt.ts'

type Channel = {
  index:number
  position:boolean
  leg:boolean
  tail:boolean
  samples:T.KeyframeTrack
}
type Sequence={channels:Channel[];duration:number}
const tempQ=new T.Quaternion(), tempQ2=new T.Quaternion()
const tempV=new T.Vector3(), tempV2=new T.Vector3()
// Binocular camera sits just above the highest nasal ridge between the eyes.
// Positions measured on the bind geometry and converted to local head space.
const brow={
  rex:[0,5.655,3.54],trike:[0,2.994,2.855],raptor:[0,1.008,.55],
  brachio:[0,12.02,5.949],ptera:[0,1.445,.671],
  anky:[0,1.292,2.395],para:[0,4.26,3.362],stego:[0,1.831,3.272],spino:[0,5.535,4.803]
}
const idleNames:Partial<Record<Action,string>>={
  bite:'Bite', slash:'Claw Swipes', pounce:'Leap and Slash', call:'Roar', eat:'Eat', tend:'Eat', drink:'Eat', die:'Death',
  sweep:'Tail Swing',toss:'Horn Toss',fish:'Bite',takeoff:'Take Off',land:'Land',charge:'Charge'
}

function makeBank(bones:T.Bone[],clips:Model['clips']){
  const bank=new Map<string,Sequence>()
  for(const [name,clip] of clips){
    const channels:Channel[]=[]
    for(const samples of clip.tracks) {
      const [joint,property]=samples.name.split('.')
      const index=bones.findIndex(b=>b.name===joint)
      if(index===-1)continue
      const leg=/Thigh|Shin|Hock|Foot|Arm|Wrist|Hand/.test(joint)||joint==='Hips'
      channels.push({index,samples,leg,tail:joint.startsWith('Tail'),position:property==='position'})
    }
    bank.set(name,{channels,duration:clip.duration})
  }
  return bank
}

// The heavy head needs help from the entire body to reach below the feet.
// Settle the pelvis, incline the trunk, then fine-tune the neck and replant.
function lowerToFeed(a:Animal,bones:Map<string,T.Bone>,weight:number){
  const water=a.action==='drink'
  const t=a.progress
  const shoulder=a.species.chest
  const offset=(a.goal!.y-a.y)/a.size-a.species.feedReach*Math.sin(a.pitch)
  const difficulty=clamp(1-offset/(shoulder*.267),0,1.56)
  const drop=smooth(.03,.31,t)*(1-smooth(.68,.985,t))*difficulty
  const giant=a.kind==='rex',shield=a.kind==='trike'
  bones.get('Hips')!.position.y-=drop*shoulder*(shield?.071:.057)
  bones.get('Spine1')!.rotateX(drop*(giant?.163:shield?.168:.147))
  if(a.kind==='raptor'&&a.action==='eat'){
    const dx=(a.goal!.x-a.x)/a.size,dz=(a.goal!.z-a.z)/a.size
    const s=Math.sin(a.yaw),c=Math.cos(a.yaw)
    const hip=bones.get('Hips')!
    const lean=smooth(.064,.321,t)*(1-smooth(.651,.874,t))
    hip.position.z+=lean*clamp(dx*s+dz*c-.557,0,.136)
    hip.position.x+=lean*clamp((dx*c-dz*s)*.61,-.108,.108)
    hip.position.y-=lean*.034
  }
  if(a.action==='eat'&&a.species.diet==='fern'){
    const jaw=bones.get('Jaw')!
    const shut=a.kind==='para'?-.144:shield?-.274:a.kind==='stego'?-.198:-.261
    const chew=smooth(.42,.474,t)*(.5-.5*Math.cos((t-.415)*45.09))
    const bite=.098+.024*Math.cos(t*23)
    const close=smooth(.318,.422,t)
    const hold=shut+.021+.129*chew
    jaw.rotation.x+=smooth(.144,.29,t)*weight*(bite+(hold-bite)*close-jaw.rotation.x)
  }
  if(water||a.action==='tend'){
    const jaw=bones.get('Jaw')!
    const rhythm=.5+.5*Math.cos(t*33.1-1.42)
    const closed=giant?-.318:shield?-.271:a.kind==='raptor'?-.267:-.193
    jaw.rotation.x+=weight*(closed+(.039+.031*rhythm)-jaw.rotation.x)
  }
}

// Hold the downstroke for one swallow. Retiming leaves the same contact
// window for AI and player actions, with more time to lift a loaded skull.
function foragingPhase(t:number,cropping:boolean){
  if(cropping)t+=.098*smooth(.527,.804,t)*(1-smooth(.804,1,t))
  const u=Math.min(t,1-t)
  const v=u<.37?.735*u:.27195+(u-.37)*1.75423
  return t<.5?v:1-v
}

const reachQ=new T.Quaternion(), wingTarget=new T.Euler(0,0,0,'YXZ')
/** Abduct the short forelimbs to balance a running jump. The raised hand
 * follows the forearm. The original mirrored swing brought both hands under
 * the chin and folded the vanes through the loaded hind limbs. */
function spread(bones:Map<string,T.Bone>,a:Animal){
  const t=a.progress
  const spread=a.action==='pounce'?smooth(.16,.407,t)*(1-smooth(.666,.89,t)):0
  const lift=.51-.96*smooth(.408,.628,t)+.52*smooth(.63,.764,t)
  const base=(.093+a.walk*.172+a.alert*.036)*(1-a.posture*.57)
  for(const s of [-1,1]){
    const limb=s<0?'Right':'Left'
    const arm=bones.get(limb+'Arm')!,fore=bones.get(limb+'ForeArm')!,hand=bones.get(limb+'Hand')!
    arm.rotateZ(s*base)
    fore.rotateY(s*base*.43)
    if(!spread)continue
    arm.parent!.updateWorldMatrix(true,false)
    const rotate=(bone:T.Bone,x:number,y:number,z:number)=>{
      const target=reachQ.setFromEuler(wingTarget.set(x,y,a.yawRate*.047+z))
      target.premultiply(tempQ.setFromAxisAngle(tempV.set(0,1,0),a.yaw))
      bone.parent!.getWorldQuaternion(tempQ).invert()
      bone.quaternion.slerp(target.premultiply(tempQ),spread)
      bone.updateMatrixWorld(true)
    }
    rotate(arm,-.18,-s*.44,s*(1.269+lift))
    rotate(fore,-.21,s*.311,s*(1.19+lift))
    rotate(hand,-.21,s*.117,s*(1.01+lift))
  }
}

/** The motion library has synchronous, densely sampled rotation keys. The first
 * and last keys of constant tracks are the only samples needed for those tracks. */
function sample(bones:T.Bone[],seq:Sequence,time:number,weight=1,legs=1,bodyPhase=time,tail=1) {
  if(weight<.0001)return
  const limb=clamp(time)*seq.duration,body=clamp(bodyPhase)*seq.duration
  for(const ch of seq.channels){
    const t=ch.leg&&bones[ch.index].name!=='Hips'?limb:body
    const blend=ch.leg?weight*legs:ch.tail?weight*tail:weight
    if(blend<.0001)continue
    const node=bones[ch.index]
    const {times,values}=ch.samples
    const last=times.length-1
    let i=Math.min(last,Math.floor(t/seq.duration*last))
    while(i>0&&times[i]>t)i--
    while(i<last&&times[i+1]<t)i++
    const next=Math.min(i+1,last)
    const f=i===next?0:clamp((t-times[i])/(times[next]-times[i]))
    if(ch.position) {
      tempV.fromArray(values,3*i)
      tempV.lerp(tempV2.fromArray(values,3*next),f)
      node.position.lerp(tempV,blend)
    }else{
      tempQ.fromArray(values,4*i)
      tempQ.slerp(tempQ2.fromArray(values,4*next),f)
      node.quaternion.slerp(tempQ,blend)
    }
  }
}

const saved=Array.from({length:8},()=>new T.Quaternion())
const origin=new T.Vector3(),desired=new T.Vector3(),torque=new T.Quaternion(),parentRotation=new T.Quaternion()

function reach(bone:T.Bone,target:T.Vector3,chain:T.Bone[],weight:number,limit:number,passes=3) {
  if(weight<1e-5)return
  for(let i=0;i<chain.length;i++)saved[i].copy(chain[i].quaternion)
  for(let n=0;n<passes;n++)for(const pivot of chain){
    origin.setFromMatrixPosition(pivot.matrixWorld)
    const from=tempV.setFromMatrixPosition(bone.matrixWorld).sub(origin).normalize()
    const to=tempV2.copy(target).sub(origin).normalize()
    const q=tempQ.setFromUnitVectors(from,to)
    const arc=2*Math.acos(Math.min(1,Math.abs(q.w)))
    if(arc<.0003)continue
    const parent=pivot.parent!.getWorldQuaternion(parentRotation)
    const turn=torque.identity().slerp(q,Math.min(.64,limit/arc))
    pivot.quaternion.premultiply(turn.multiply(parent).premultiply(parent.invert()))
    pivot.updateMatrixWorld(true)
  }
  if(weight<1){
    for(let i=0;i<chain.length;i++)chain[i].quaternion.slerp(saved[i],1-weight)
    chain[chain.length-1].updateMatrixWorld(true)
  }
}

// The rib cage yields first. The neck and jaw lag behind the impact,
// then the head returns and the animal settles over the opposite foot.
function recoilFromHit(a:Animal,bones:Map<string,T.Bone>,time:number){
  const cut=a.wounds[a.wounds.length-1]
  const injury=cut?.time===a.woundAt?cut:null
  const side=a.woundSide
  const strength=injury?.severity??.4
  const load=(.61+.56*strength)*(a.action==='brace'?.62:1)
  const front=injury?Math.cos(injury.angle):.3
  const lateral=injury?Math.sin(injury.angle):0
  const high=injury?clamp(injury.y/a.species.chest):.4
  const punch=load*smooth(0,.094,time)*(1-smooth(.103,.367,time))
  const lag=load*smooth(.023,.163,time)*(1-smooth(.173,.514,time))
  const follow=load*smooth(.187,.363,time)*(1-smooth(.374,.736,time))
  const toss=injury?.type==='horn'?1:.52
  const hip=bones.get('Hips')!
  hip.position.x-=a.species.radius*(.086*side+.067*lateral)*(punch-.36*follow)
  hip.position.z-=a.species.radius*front*(.134*punch-.038*follow)
  hip.position.y+=a.species.radius*(.066*toss*punch-.141*lag+.046*follow)
  const chest=bones.get('Chest')!
  chest.rotateZ((punch-.39*follow)*(.123*side+.069*lateral))
  chest.rotateX(-.062*toss*front*punch)
  const neck=bones.get('Neck1')!
  const long=a.kind==='brachio'?.36:1
  neck.rotateX(long*(.093*follow-(.146+.104*toss)*lag))
  neck.rotateY(-long*(.21*side+.154*lateral)*(lag-.29*follow))
  const head=bones.get('Head')!
  head.rotateZ(side*(.104+.122*high)*(lag-.33*follow))
  head.rotateX((.12*high+.057)*(punch-lag))
  const jaw=bones.get('Jaw')!
  jaw.rotation.x+=Math.max(0,.365-jaw.rotation.x)*lag*.89
}

// The loaded shoulder buckles first. The heavy skull keeps moving as
// the hips catch up. The leg solver below places the feet back on terrain.
function stumble(a:Animal,bones:Map<string,T.Bone>,age:number){
  const side=a.stumbleSide
  const load=smooth(.008,.309,age)*(1-smooth(.411,1.016,age))
  const catchUp=smooth(.099,.383,age)*(1-smooth(.446,.871,age))
  const recover=smooth(.483,.823,age)*(1-smooth(.849,1.28,age))
  const recoil=load-.24*recover
  const hip=bones.get('Hips')!
  const chest=bones.get('Chest')!
  const neck=bones.get('Neck1')!
  const head=bones.get('Head')!
  hip.position.x+=a.species.radius*side*(.183*load-.091*recover)
  hip.position.y-=a.species.radius*(.337*load+.054*catchUp)
  hip.rotateZ(-.093*side*recoil)
  chest.rotateX(.123*recoil)
  chest.rotateZ(-.187*side*recoil)
  neck.rotateX(.244*catchUp-.124*recover)
  neck.rotateY(.211*side*(catchUp-recover))
  head.rotateZ(side*(.157*load-.228*catchUp+.038*recover))
  head.rotateX(.111*catchUp-.142*recover)
  bones.get('Jaw')!.rotateX(.313*catchUp+.139*recover)
}

// Opposite sides of the same load. A planted animal drives the shoulder
// away from the contact and turns to face it. The hunter heaves in short
// pulses, keeping its lower teeth apart while there is hide in the mouth.
function resistBite(a:Animal,bones:Map<string,T.Bone>,time:number){
  const x=a.strainX,z=a.strainZ
  const load=Math.hypot(x,z)
  const wave=Math.sin((time-a.woundAt)*11.8+a.hue*1.6)
  const hip=bones.get('Hips')!
  hip.position.x-=a.species.radius*x*(.11-.052*wave)
  hip.position.z-=a.species.radius*z*(.102-.038*wave)
  hip.position.y-=a.species.radius*load*(.15+.054*wave)
  const chest=bones.get('Chest')!
  chest.rotateZ(x*(-.165+.073*wave))
  chest.rotateX(z*(.118+.064*wave))
  const neck=bones.get('Neck1')!
  neck.rotateY(x*(.29-.119*wave))
  neck.rotateX(load*(.156*wave-.078))
  bones.get('Head')!.rotateZ(.199*x*wave)
  const jaw=bones.get('Jaw')
  if(jaw)jaw.rotateX(load*(.151+.062*wave))
}

export class Rig {
  root:T.Group
  bones:Map<string,T.Bone>
  meshes:Map<string,T.SkinnedMesh>
  list:T.Bone[]
  bank:Map<string,Sequence>
  chain:T.Bone[]
  private biteChain:T.Bone[]
  private muzzle?:Muzzle
  private pullChain:T.Bone[]=[]
  muscles?:number[]
  bill?:T.Bone
  horns?:T.Bone
  fishingChain:T.Bone[]=[]
  animal:Animal
  browsing?:Browsing
  wings:T.SkinnedMesh[]=[]
  feathers:T.SkinnedMesh[]=[]
  skin:Skin
  silhouette:Silhouette
  readonly runoff=new Runoff()
  feet:FootRig
  face:T.SkinnedMesh
  crest?:T.SkinnedMesh
  poseTime=0
  lastUpdate=-100
  private reading=0
  private striding=1
  private pulling=0
  private twisting=0
  private meal?:{goal:object;anchor:Anchor|null}
  get mealAnchor(){return this.meal?.anchor}
  private released?:{at:number;hip:T.Vector3;rotations:T.Quaternion[]}
  socket=new T.Vector3()
  temple=new T.Vector3()
  constructor(model:Model,a:Animal){
    const {root,bones,meshes}=instantiate(model)
    this.animal=a
    this.root=root
    this.bones=bones
    this.meshes=meshes
    for(const mesh of meshes.values())refineBody(mesh,a.kind,a.calf)
    this.muscles=prepareMuscles(meshes.get('Body')!,a)
    this.face=makeFace(root,meshes,a.kind)
    this.skin=new Skin(a,meshes)
    if(a.kind==='rex'||a.kind==='trike'){
      const facial=a.kind==='trike'
      this.crest=scutes(root,meshes.get(facial?'Head_1':'Body')!,facial)
      this.skin.impacts.pressure.apply(this.crest)
    }
    if(a.kind==='brachio')this.browsing=new Browsing(bones)
    if(a.kind==='ptera')this.wings=prepareWings(meshes)
    if(a.kind==='raptor')this.feathers=feather(root,meshes,a,this.skin.surface)
    this.silhouette=new Silhouette(model,meshes,a)
    // A conservative envelope includes the full tail sweep, a lowering
    // neck and outstretched wings. Each camera can cull it independently.
    const extent={rex:9.4,trike:6.44,brachio:15.42,ptera:4.15,raptor:2.33,anky:5.71,para:7.24,stego:6.47,spino:11.31}[a.kind]
    root.traverse(node=>{
      if(!(node instanceof T.SkinnedMesh))return
      node.boundingSphere=new T.Sphere(new T.Vector3(0,a.species.height*.392,0),extent)
      node.frustumCulled=true
    })
    this.list=[...bones.values()]
    this.bank=makeBank(this.list,model.clips)
    this.chain=this.list.filter(n=>/^Neck\d|^Head$|^Chest$/.test(n.name)).reverse()
    // Let the trunk lean into a difficult grip, keeping the pelvis and
    // both hindlimbs outside the solver. No bone needs to stretch.
    this.biteChain=a.kind==='rex'||a.kind==='raptor'?[...this.chain,...this.list.filter(b=>/^Spine\d/.test(b.name)).reverse()]:[]
    if(a.kind==='rex')this.pullChain=this.biteChain.slice(1)
    if(a.kind==='ptera'||a.kind==='spino'){
      this.bill=new T.Bone()
      bones.get('Head')!.add(this.bill)
      this.fishingChain=this.chain.filter(b=>b.name!=='Chest')
    }
    this.feet=new FootRig(bones,a,meshes.get('Body')!.geometry)
    root.scale.setScalar(a.size)
    const skeleton=meshes.get('Head_1')!.skeleton
    const rest=skeleton.boneInverses[skeleton.bones.indexOf(bones.get('Head')!)]
    if(a.kind==='trike'){
      const positions=meshes.get('Head_1')!.geometry.attributes.position
      this.horns=new T.Bone()
      this.horns.position.fromBufferAttribute(positions,589)
        .lerp(tempV.fromBufferAttribute(positions,5268),.5).applyMatrix4(rest)
      bones.get('Head')!.add(this.horns)
    }
    sculpt(this.socket.fromArray(brow[a.kind]),a.kind).applyMatrix4(rest)
    if(a.kind==='spino')sculpt(this.temple.set(-.376,5.465,4.922),a.kind).applyMatrix4(rest)
    if(a.kind==='raptor')sculpt(this.temple.set(-.073,.966,.582),a.kind).applyMatrix4(rest)
    this.poseTime=a.hue*9
  }

  /** Only the skeletons and the materials cloned by Skin or made for
   * the feathers belong to one animal. Siblings share maps, morph
   * geometry and silhouettes, including the lowest detail levels. */
  dispose(){
    this.root.removeFromParent()
    this.skin.impacts.pressure.depth.dispose()
    const skeletons=new Set<T.Skeleton>()
    const materials=new Set<T.Material>()
    this.root.traverse(node=>{
      if(!(node instanceof T.SkinnedMesh))return
      skeletons.add(node.skeleton)
      if(node.material instanceof T.MeshStandardMaterial)materials.add(node.material)
    })
    for(const s of skeletons)s.dispose()
    for(const m of materials)m.dispose()
  }

  update(time:number,detail=true,alpha=1,daylight=1){
    const a=this.animal
    if(a.action!=='eat')this.meal=undefined
    const dt=clamp(time-this.lastUpdate,0,.1)
    const releaseAt=a.alive?a.unplantAt:a.deadSince
    if(releaseAt>this.lastUpdate&&time-releaseAt<.17&&time-this.lastUpdate<.13){
      const saved=this.released??={at:0,hip:new T.Vector3(),rotations:this.list.map(()=>new T.Quaternion())}
      saved.at=releaseAt
      saved.hip.copy(this.bones.get('Hips')!.position)
      for(let j=0;j<this.list.length;j++)saved.rotations[j].copy(this.list[j].quaternion)
    }
    if(a.bornAt>=0)this.root.scale.setScalar(a.size)
    this.skin.update(a,time,daylight)
    if(this.feathers.length)this.feathers[1].visible=detail
    this.face.visible=detail
    if(this.crest)this.crest.visible=detail
    this.face.morphTargetInfluences![0]=blink(a,time)
    this.lastUpdate=time
    this.poseTime+=dt
    const f=a.size
    this.pulling+=((a.grip?.pull??0)-this.pulling)*(1-Math.exp(-14*dt))
    const turn=a.grip?a.grip.torque*a.grip.turn:0
    this.twisting+=(turn-this.twisting)*(1-Math.exp(-11*dt))
    const air=a.airborne
    const stride=a.stride
    const phase=stride-Math.floor(stride)
    const t=a.progress
    const delay=(1-alpha)/60
    const x=a.x-a.vector.x*delay,z=a.z-a.vector.z*delay
    const y=a.y-a.vertical*delay
    const pitch=a.pitch*(a.action==='takeoff'?.67+.33*smooth(.635,.97,t):1)
    this.root.rotation.set(-pitch,a.yaw-a.yawRate*delay,a.bank,'YXZ')
    const bones=this.list
    const idle=this.bank.get('Idle')!
    sample(bones,idle,(time*(1+a.hue*.11)/idle.duration+a.hue)%1)
    if(a.air||a.action==='land') {
      const glide=this.bank.get('Glide')!
      sample(bones,glide,this.poseTime/glide.duration%1)
      sample(bones,this.bank.get('Fly')!,phase,a.flap)
    }else{
      const weight=a.pivot?.159+.057*smooth(.06,.68,a.motion/a.species.walk):1
      this.striding+=(weight-this.striding)*(1-Math.exp(-15*dt))
      const trunk=(phase+a.bodyLead+1)%1
      const tail=1-.978*Math.max(smooth(.28,.92,Math.abs(a.tailCurve)),a.tailQuiet)
      sample(bones,this.bank.get('Walk')!,phase,a.walk*(1-.789*a.swim),this.striding,trunk,tail)
      const run=this.bank.get('Run')??this.bank.get('Trot')
      if(run)sample(bones,run,phase,a.gait*a.walk*(1-a.swim),1,trunk,tail)
    }
    if(a.pivot&&a.alive){
      const hip=this.bones.get('Hips')!
      const four=a.pivot.feet.length===4
      const scale=a.species.radius
      hip.position.x+=a.pivot.sway*scale*(four?.043:.079)
      hip.position.y+=a.pivot.rise*scale*(four?.023:.044)
      hip.rotateZ(a.pivot.sway*(four?-.018:-.034))
    }
    if(a.action==='brace'){
      if(a.kind==='anky')sample(bones,this.bank.get('Hunker Down')!,Math.min(.6,a.elapsed/2.5),1)
      else sample(bones,this.bank.get('Charge')!,.208,smooth(0,.35,a.elapsed),.08)
    }
    const label=a.action==='call'?(a.kind==='para'?'Trumpet Call':this.bank.has('Call')?'Call':'Roar'):
      a.action==='sweep'&&a.kind==='anky'?'Club Swing':
      a.action==='sweep'&&a.kind==='stego'?'Tail Spike Swing':idleNames[a.action]
    const action=label&&this.bank.get(label)
    const stopped=a.action==='bite'&&a.hit&&!a.goal
    const reaction=Math.max(0,time-a.woundAt)
    const warning=time-a.displayAt
    const show=a.alive&&warning<.834?display(warning):0
    const recoil=stopped?1-smooth(.014,.361,reaction):1
    // An interrupted lunge has some follow-through, but the jaws do
    // not keep animating the second half of a bite into the retreat.
    const actionTime=stopped?Math.max(0,t-(reaction-.058*(1-Math.exp(-reaction/.058)))/a.duration):t
    const active=a.eating?smooth(0,.191,t)*(1-smooth(.809,1,t)):smooth(0,.14,t)*(1-smooth(.83,1,t))*recoil
    if(this.muscles)loadMuscles(a,this.muscles,1-.34*active)
    if(a.kind==='anky'&&a.action==='sweep'&&a.strength>0&&t<.22){
      sample(bones,this.bank.get('Hunker Down')!,.47,a.strength*(1-smooth(0,.183,t)))
    }
    if(action&&!(this.browsing&&a.eating&&a.goal)) {
      if(a.action==='die')sample(bones,action,t,1)
      else if(a.action==='land')sample(bones,action,t,smooth(.24,.512,t))
      else if(a.action==='takeoff')sample(bones,action,t,smooth(0,.185,t)*(1-smooth(.486,.883,t)))
      else if(a.action==='fish'&&a.kind==='spino'){
        const lower=smooth(.107,.342,t)*(1-smooth(.462,.681,t))
        const depth=clamp((a.waterLine-a.y)/a.size,0,2.38)
        sample(bones,this.bank.get('Eat')!,.247*lower,lower*(1-.125*depth),1-a.walk)
      }
      else if(a.action==='fish'&&air){/* The neck dips, with no reset of the wing cycle. */}
      else if(a.action==='charge')sample(bones,action,phase,1-smooth(.91,1,t),a.gait)
      else if(a.action==='pounce')sample(bones,action,t,smooth(0,.1,t)*(1-smooth(.88,1,t)))
      else sample(bones,action,a.eating?foragingPhase(t,a.action==='eat'&&a.species.diet==='fern'):actionTime,active,air?0:1-a.walk)
    }
    const flying=flightFraction(a)
    const drop=(flying*1.3-(a.action==='land'?.164*Math.exp(-((t-.512)**2)*135):0))*f
    const creep=a.posture*(a.kind==='raptor'?.13:.052)*a.species.chest*f
    this.root.position.set(x,y+a.spring-drop-creep,z)
    if(a.alive){
      const centering=a.action==='brace'?smooth(0,.248,a.elapsed):0
      const look=a.look*(1-active)*(1-.935*centering)
      const pulse=Math.sin(a.respiration)*(1-active)
      const distress=(1-active)*a.weakness
      const limp=favor(a)*(1-active)
      const neck=this.bones.get('Neck1')!
      neck.rotateY(look*.57)
      neck.rotateX(.132*distress-.076*limp)
      neck.rotateX((a.kind==='rex'?.163:0)*(1-active)+a.posture*.11+(a.focus*.061)+pitch*.41+.012*pulse)
      const skull=this.bones.get('Head')!
      skull.rotateY(look*.32)
      const reading=a.reading&&a.action==='none'?a.focus:0
      this.reading+=(reading-this.reading)*(1-Math.exp(-7.3*dt))
      if(this.reading>.001){
        const lower=this.reading*(1-active)
        neck.rotateX((a.kind==='trike'?.145:.186)*lower)
        skull.rotateX((a.kind==='trike'?.327:.387)*lower)
      }
      if(a.headDown>.002){
        const d=a.headDown*(1-active)
        const tuck=a.kind==='raptor'
        neck.rotateX((tuck?.484:a.kind==='brachio'?.246:.216)*d)
        skull.rotateX((tuck?.49:a.kind==='trike'?.153:.294)*d)
        if(tuck){
          neck.rotateY(.611*d)
          skull.rotateY(.76*d)
          this.bones.get('Hips')!.position.y-=.162*d
        }
      }
      if(a.kind==='raptor'){
        // Cock the head to localise a small sound, then hold still.
        const brooding=(1-active)*(1-smooth(5.41,6.41,time-a.tendedAt))*(1-smooth(.2,.6,a.motion))
        if(brooding>0){
          neck.rotateX(.354*brooding)
          skull.rotateX(.719*brooding)
          skull.rotateZ(brooding*.11*Math.sin(time*1.638))
        }
        const listen=a.focus*(1-active)*(1-a.walk)
        const cock=smooth(.294,.861,Math.cos(time*2.519+a.hue))
        skull.rotateZ(listen*(.051+.143*cock)*Math.cos(1.09*time))
        skull.rotateX(listen*(.091-.151*cock))
        if(a.action==='pounce'){
          const stoop=smooth(.107,.503,t)*(1-smooth(.61,.827,t))
          skull.rotateX(.551*stoop)
          neck.rotateX(.157*stoop)
        }
      }
      skull.rotateX((a.kind==='rex'?-.112:0)*(1-active)+pitch*.22)
      const jaw=this.bones.get('Jaw')!
      jaw.rotateX(((a.kind==='rex'?-.146:a.kind==='trike'?-.136:a.kind==='ptera'?-.074:-.103)+a.pant*.167+(.013+a.pant*.083)*pulse)*(1-active))
      if(a.kind==='rex'&&a.watchPrey>.001){
        // Keep the eye on low, moving prey. The skull tips after the
        // neck, easing into the open bite as the wind-up takes over.
        const ready=a.watchPrey*(1-active)
        const aim=a.watchPitch*(1-active)
        neck.rotateX(.328*aim+.039*ready)
        skull.rotateX(.339*aim-.037*ready)
        jaw.rotateX(.153*ready)
      }
      if(a.kind==='para')jaw.rotation.x=Math.max(-.157,jaw.rotation.x+.101*(1-active))
      if(a.kind==='stego')jaw.rotation.x=Math.max(-.205,jaw.rotation.x+.064*(1-active))
      if(a.kind==='anky')jaw.rotation.x=Math.max(-.292,jaw.rotation.x-.024*(1-active))
      if(a.kind==='spino')jaw.rotation.x=Math.max(-.296,jaw.rotation.x+.03*(1-active))
      const chest=this.bones.get('Chest')!
      const rise=(.012+.012*a.pant)*pulse
      chest.scale.set(1+rise,1+rise,1)
      if(limp>.001){
        const hip=this.bones.get('Hips')!
        hip.position.x-=a.woundSide*limp*a.species.radius*.067
        hip.position.y+=limp*a.species.chest*.024
        chest.rotateZ(limp*a.woundSide*.084)
        skull.rotateX(limp*.051)
      }
      if(a.bornAt>=0){
        const youth=1-smooth(.146,.54,a.size)
        skull.scale.setScalar(1+youth*(a.kind==='trike'?.108:.242))
        this.bones.get('Tail1')?.scale.setScalar(1-.247*youth)
      }
      const folded=a.bornAt>=0?1-smooth(.16,1.66,time-a.bornAt):0
      if(folded>0){
        this.bones.get('Hips')!.position.y-=a.species.chest*folded*.318
        neck.rotateX(.564*folded)
        skull.rotateZ(folded*(.213+.121*Math.sin(time*24)))
      }
      const drift=a.tailLag
      const swing=a.action==='sweep'?1-active:1
      const bend=a.tailCurve*swing
      const natural=1-.896*Math.abs(bend)
      for(let i=1;i<=5;i++){
        const tail=this.bones.get('Tail'+i)
        if(tail) {
          const deflect=i===1?.527:i===2?.388:i===3?.239:i===4?-.044:-.133
          const curl=a.tailCurl*(i===1?.069:i===2?.138:i===3?.2:i===4?.217:.188)
          tail.rotateY(folded*.597+(deflect+curl)*bend+natural*swing*(-drift*.066+.016*Math.sin(time*(1.42+a.hue)-i*.75)))
          const loose=a.kind==='rex'?.089:a.kind==='raptor'?.032:.044
          const curve=i===1?-.82:i===2?-.58:i===3?.62:1
          const lift=a.tailLift*(i===1?.71:i===2?.37:i===3?.17:-.112)
          tail.rotateX(lift+swing*.022*Math.sin(time*1.31+i*.61)+curve*loose*(1-active))
          tail.rotateY(natural*(1-active)*.046*Math.sin(i*.97+time*.87+a.hue*7))
        }
      }
      if(a.kind==='raptor')spread(this.bones,a)
      if(!this.browsing&&a.eating&&a.goal)lowerToFeed(a,this.bones,active)
      if(a.action==='eat'&&a.kind==='rex'){
        // Keep the last strip clamped through the upward pull. Ease
        // open for the final gulp only after it has left the carcass.
        const clampTeeth=smooth(.617,.679,t)*(1-smooth(.817,.879,t))
        const gulp=smooth(.804,.861,t)*(1-smooth(.871,.943,t))
        jaw.rotation.x=mix(jaw.rotation.x,-.181+.012*Math.sin(74.*t),clampTeeth)+.116*gulp
        const drag=smooth(.37,.545,t)*(1-smooth(.67,.848,t))
        const lift=smooth(.604,.772,t)*(1-smooth(.81,.928,t))
        neck.rotateY(.071*Math.sin(26*t)*drag)
        neck.rotateX(-.091*lift)
        skull.rotateZ(.122*drag*Math.sin(21.3*t))
      }
      paddle(a,this.bones)
      if(a.kind==='spino')fishPose(a,this.bones)
      else if(a.action==='fish'&&!air)this.bones.get('Neck1')!.rotateX(.56*active)
      if(a.action==='bite'&&a.kind==='rex'){
        this.bones.get('Spine1')!.rotateX((.19+.23*a.dip)*active)
        // The clip carries the pelvis over half a metre past the planted
        // foot. A near flank checks that advance while the knee can flex.
        if(a.biteHigh>0){
          const hip=this.bones.get('Hips')!
          const forward=Math.max(0,hip.position.z+.358)
          const give=a.biteContact?1-smooth(.008,.181,time-a.struckAt):1
          hip.position.z-=forward*.78*active*a.biteHigh*give
        }
        // Keep the open mandible above the shoulder of a tall adversary
        // until the bite comes down. Low attacks stay near the ground.
        const lift=smooth(.016,.194,actionTime)*(1-smooth(.317,.433,actionTime))*
          (1-smooth(.59,1.016,a.dip))*recoil
        this.bones.get('Spine1')!.rotateX(-.157*lift)
        neck.rotateX(-.116*lift)
        if(a.biteContact){
          const age=time-a.struckAt
          const weight=smooth(.008,.123,age)*(1-smooth(.506,.684,t))
          const effort=weight*this.pulling
          const twist=weight*this.twisting
          const rock=Math.sin(age*10.4),heave=Math.sin(age*7.9+.57)
          this.bones.get('Spine1')!.rotateX(-effort*(.089+.053*heave))
          this.bones.get('Chest')!.rotateY((weight*.044+.058*effort)*rock+.086*twist)
          neck.rotateX(.079*effort*heave)
          neck.rotateZ((weight*.061+effort*.074)*rock+.138*twist)
          skull.rotateZ((weight*.081+effort*.08)*Math.sin(age*10.4-.94)+.255*twist)
          this.bones.get('Jaw')!.rotateX(weight*(.072+.006*heave)-.013*effort)
        }
      }
      if(a.kind==='trike'&&(a.action==='charge'||a.action==='brace')){
        const tension=a.action==='brace'?smooth(.02,.31,a.elapsed):1-smooth(.91,1,t)
        skull.rotateX(-.36*tension)
        if(a.action==='charge')skull.rotateY(.037*tension*smooth(.031,.29,a.elapsed))
      }
      if(a.kind==='trike'&&time-a.answerAt<1.24&&a.action==='none'){
        const age=time-a.answerAt
        const lift=smooth(.007,.187,age)*(1-smooth(.71,1.204,age))
        const answer=lift*(.41+.59*Math.sin(13.71*age-.242)**2)
        jaw.rotateX(.337*answer)
        neck.rotateX(-.087*lift)
        skull.rotateX(-.131*answer)
      }
      if(show>0){
        const shake=Math.sin((warning-.062)*12.76)
        const chest=this.bones.get('Chest')!
        chest.rotateX(-.082*show)
        chest.rotateZ(.047*show)
        neck.rotateX(-.133*show)
        neck.rotateY(.109*show*shake)
        skull.rotateX(-.213*show)
        skull.rotateZ(.162*show*shake)
        jaw.rotateX(.49*show)
      }
      if(a.challenge!==null){
        const turn=clamp(a.challenge,-1.62,1.62)*smooth(0,.251,t)*(1-smooth(.49,.974,t))
        this.bones.get('Chest')!.rotateY(turn*.113)
        neck.rotateY(turn*.327)
        skull.rotateY(turn*.165)
      }
    }
    if(a.kind==='ptera')trim(a,time,this.root,this.bones,this.wings,flying)
    if(a.woundAt>0&&reaction<.78)recoilFromHit(a,this.bones,reaction)
    if(a.alive&&(a.strainX||a.strainZ))resistBite(a,this.bones,time)
    if(a.alive&&time-a.stumbleAt<1.28)stumble(a,this.bones,time-a.stumbleAt)
    if(this.released){
      const from=this.released
      const fade=1-smooth(0,a.challenge!==null?.432:a.fighting?.17:a.alive?.261:.142,time-from.at)
      if(fade>0){
        this.bones.get('Hips')!.position.lerp(from.hip,fade)
        for(let j=0;j<this.list.length;j++)this.list[j].quaternion.slerp(from.rotations[j],fade)
      }
    }
    if(a.kind==='rex'||a.kind==='raptor'||a.kind==='brachio'){
      this.face.morphTargetInfluences![1]=smooth(-.32,.30,this.bones.get('Jaw')!.rotation.x)
    }
    this.root.updateMatrixWorld(true)
    if(!a.alive)settle(this.root,this.bones,a,this.feet.elevation,time)
    if(this.browsing&&a.alive&&a.eating){
      this.browsing.solve(a)
      this.face.morphTargetInfluences![1]=smooth(-.222,.104,this.bones.get('Jaw')!.rotation.x)
    }
    if(detail&&a.alive) {
      if(this.horns&&(a.action==='charge'||a.action==='brace')){
        const p=strikePoint(a)
        const aim=a.action==='charge'?1-smooth(.911,1,t):smooth(0,.29,a.elapsed)
        desired.set(p.x-a.vector.x*delay,p.y-a.vertical*delay,p.z-a.vector.z*delay)
        reach(this.horns,desired,this.chain,aim*(1-show),.102,5)
      }
      if(this.bill&&a.kind==='spino'&&a.goal&&snapWeight(a)>0){
        tempV.setFromMatrixPosition(this.bones.get('Jaw_End')!.matrixWorld)
        tempV2.setFromMatrixPosition(this.bones.get('Head_End')!.matrixWorld)
        this.bill.position.copy(this.bill.parent!.worldToLocal(tempV.lerp(tempV2,.47)))
        this.bill.updateMatrixWorld(true)
        const {x,y,z}=a.goal
        reach(this.bill,desired.set(x,y,z),this.chain,snapWeight(a),.111,16)
      }
      if(this.bill&&a.kind==='ptera'){
        const dip=dipWeight(a)
        if(dip>.001){
          // The simulated contact point lies between the two bill tips.
          // Solve against the moving midpoint while leaving the wings alone.
          tempV.setFromMatrixPosition(this.bones.get('Jaw_End')!.matrixWorld)
          tempV2.setFromMatrixPosition(this.bones.get('Head_End')!.matrixWorld)
          this.bill.position.copy(this.bill.parent!.worldToLocal(tempV.lerp(tempV2,.5)))
          this.bill.updateMatrixWorld(true)
          const b=strikePoint(a)
          // Damage and the splash are resolved before locomotion. Hold
          // the caught flank for a fraction of a stroke as the body overtakes it.
          desired.set(b.x,b.y,b.z)
          const lock=a.catchId>=0&&a.goal&&a.catchAge<.048
          if(lock)desired.lerp(a.goal!,1-smooth(0,.048,a.catchAge))
          reach(this.bill,desired,this.fishingChain,dip,.154,lock?23:9)
        }
        skim(a,this.bones)
      }
      if(a.action==='bite'&&a.kind==='rex'&&active>.01){
        // Guide the lower jaw towards the committed bite arc as it opens.
        // On contact, take up the load over several frames as the jaws close.
        const p=strikePoint(a)
        const tall=1-smooth(.57,.991,a.dip)
        const slack=(.282+.104*tall)*f
        desired.set(p.x-slack*Math.sin(a.yaw),p.y+(.319*tall+.081)*f,p.z-slack*Math.cos(a.yaw))
        if(a.biteNear&&(!a.hit||a.goal)){
          const arc=smooth(.361,.474,actionTime)
          const take=a.goal?smooth(0,.082,time-a.struckAt):0
          desired.lerp(a.goal??a.biteNear,arc*Math.max(take,a.biteNear.blend))
        }else if(a.goal)desired.lerp(a.goal,smooth(0,.162-.059*tall,time-a.struckAt))
        const weight=smooth(.278,.426,actionTime)*(1-smooth(.653,.902,t))*(stopped?1-smooth(0,.122,reaction):1)
        reach(this.bones.get('Jaw_End')!,desired,this.chain,weight,.138,4)
      }else if(a.goal&&!this.browsing&&a.eating&&active>.05){
        const {x,y,z}=a.goal
        const tear=a.hit&&a.action==='eat'&&a.species.diet==='fern'
        const tug=tear?smooth(.473,.747,t)*f:0
        const reachWeight=smooth(.238,.389,t)*(1-(tear?smooth(.692,.958,t):smooth(.61,.763,t)))
        const short=a.kind==='anky'||a.kind==='stego'||a.kind==='spino'
        desired.set(x-.087*tug*Math.sin(a.yaw),y+.324*tug,z-.087*tug*Math.cos(a.yaw))
        reach(this.bones.get('Jaw_End')!,desired,this.chain,reachWeight,.088,short?16:7)
      }
      const grounded=!air||a.action==='takeoff'&&t<.29||a.action==='land'&&t>.728
      if(grounded&&!a.falling&&a.swim<.7&&a.action!=='pounce')this.feet.solve(this.root,phase,a.walk,dt,warning)
      else this.feet.reset()
    }
    this.skin.impacts.update(this.meshes,a,time)
  }
  clearSnout(actors:Rig[],time:number){
    const a=this.animal
    if(a.kind!=='rex'||!a.alive||a.eating||a.action==='die')return
    const muzzle=this.muzzle??=new Muzzle(this.meshes.get('Body')!.skeleton)
    if(muzzle.clear(this,actors,time,desired)){
      const head=this.bones.get('Head')!
      head.getWorldQuaternion(muzzle.orientation)
      reach(head,desired,this.pullChain,1,.056,8)
      head.parent!.getWorldQuaternion(tempQ)
      const rest=tempQ.invert().multiply(muzzle.orientation)
      head.quaternion.rotateTowards(rest,.379)
      head.updateMatrixWorld(true)
    }
    if(!a.biteContact)muzzle.finish(this,time,this.biteChain)
  }
  // Both animals must already have been posed, including recoil and foot IK.
  // Jaw_End lies between the tips of the first paired maxillary teeth when
  // closed. Keep it at the same skin coordinates through the entire pull.
  pinBite(victim:Rig,time:number){
    const a=this.animal,cut=a.biteContact
    if(!cut||a.biteTarget!==victim.animal.id)return
    const meet=1-.217*a.biteHigh*(1-smooth(0,.048,time-cut.time))
    const weight=meet*Math.max(a.biteNear?.blend??0,smooth(0,.102,time-cut.time))*(1-smooth(.532,.687,a.progress))
    if(weight<=0||!victim.skin.impacts.posedPoint(cut,desired))return
    const jaw=this.bones.get('Jaw_End')!
    // At full purchase let both rows share the load. The lower jaw pivots
    // away from the maxilla, so its tip alone would leave the upper teeth
    // hovering while the animal pulls. Sample both forward crowns.
    const head=this.meshes.get('Head_1')!
    head.localToWorld(head.getVertexPosition(5291,tempV))
    head.localToWorld(head.getVertexPosition(2383,tempV2))
    tempV.lerp(tempV2,.5)
    tempV2.setFromMatrixPosition(jaw.matrixWorld).sub(tempV).clampLength(0,.15*a.size)
    const take=smooth(.008,.093,time-cut.time)
    desired.addScaledVector(tempV2,.5*take)
    desired.x+=.016*take*Math.sin(a.yaw)*a.size
    desired.z+=.016*take*Math.cos(a.yaw)*a.size
    reach(jaw,desired,this.biteChain,weight,.082,12)
    this.muzzle?.finish(this,time,this.biteChain)
  }
  // A food source is a broad reach test. Locate the rib on the rolled
  // body once per mouthful, then track the same triangle as it deforms.
  pinMeal(body:Rig){
    const a=this.animal,b=body.animal,t=a.progress
    if(!a.goal||a.action!=='eat'||b.alive||!b.landed)return
    const weight=smooth(.108,.221,t)*(1-smooth(.758,.887,t))
    if(!weight)return
    if(this.meal?.goal!==a.goal){
      const {x,y,z}=a.goal
      desired.set(x,y,z)
      const anchor=body.skin.impacts.mealAt(body.meshes,a.goal,a.yaw)
      this.meal={goal:a.goal,anchor}
      if(posedPoint(anchor,tempV2)&&desired.distanceTo(tempV2)>.78*a.size)this.meal.anchor=null
    }
    const anchor=this.meal.anchor
    if(!anchor)return
    const shut=smooth(-.027,-.224,this.bones.get('Jaw')!.rotation.x)
    const radius=Math.min(.59*b.species.radius,.753*a.radius/b.size)
    body.skin.impacts.pressure.feed(anchor,radius,t,shut)
    if(!posedPoint(anchor,desired))return
    const jaw=this.bones.get('Jaw_End')!
    // Let the first sniff clear the hide and lift cleanly after the
    // third clench instead of dipping past the ribs a second time.
    const enter=1-smooth(.161,.376,t)
    const lift=smooth(.649,.894,t)
    const length=Math.min(1,a.species.feedReach/2.3)*a.size
    const back=(.37*enter+.462*lift)*length
    desired.y+=(.687*enter+.972*lift)*length
    desired.x-=Math.sin(a.yaw)*back
    desired.z-=Math.cos(a.yaw)*back
    reach(jaw,desired,this.biteChain.length?this.biteChain:this.chain,weight,.087,10)
  }
  eye(target:T.Vector3) {
    return target.copy(this.socket).applyMatrix4(this.bones.get('Head')!.matrixWorld)
  }
}
