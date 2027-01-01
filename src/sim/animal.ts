import type { Pivot } from './pivot.ts'
import type { Bypass } from './sidestep.ts'
import type { PackRun } from './pack.ts'
import { ground } from '../terrain.ts'
import { hash, smooth, type XZ } from '../math.ts'
import { traits,type Kind,type Species } from './species.ts'
import type { Timber } from './timber.ts'

export type Behavior = 'travel'|'watch'|'feed'|'rest'|'defend'|'stalk'|'pursue'|'evade'|'drink'|'return'|'circle'|'search'|'shield'|'nest'|'shelter'|'migrate'|'dead'
export type Action = 'none'|'bite'|'slash'|'pounce'|'brace'|'charge'|'toss'|'sweep'|'call'|'eat'|'drink'|'tend'|'takeoff'|'land'|'fish'|'die'
export interface Aim extends XZ { y:number }
/** A confirmed removal from a finite food source. Keep the point in
 * the simulation so a mouthful taken out of view still changes the body. */
export interface Mouthful {
  point:Aim
  duration:number
  leverage:number
  heldUntil:number
  radius:number
  time:number
  yaw:number
}
export type Injury='bite'|'horn'|'rake'|'bruise'
export interface Wound extends Aim {
  type:Injury
  time:number
  // Radius in the animal's unscaled body frame. The direction is relative
  // to the animal so a late-arriving render can still place the impact.
  radius:number
  angle:number
  severity:number
  point:Aim
}

export interface Grip {
  time:number
  limit:number
  pull:number
  turn:number
  torque:number
  forward:number
  side:number
  vx:number
  vz:number
}

export interface Rescue extends XZ {
  ally:number
  danger:number
  heardAt:number
  warningAt:number
  committedAt:number
}
export interface Signal extends Aim {
  type:'step'|'call'|'eat'|'drink'|'hit'|'death'|'collapse'|'lunge'|'alarm'|'splash'|'rustle'|'wing'|'thunder'|'twig'|'sniff'|'fish'|'rise'|'breath'|'drip'|'stroke'
  source:number
  strength:number
  time:number
  side?:number
  foot?:number
  yaw?:number
  length?:number
  printedAt?:number
  stain?:Aim&{strength:number;turn:number}
  material?:'mud'|'water'|'stone'|'leaf'|'wood'
  injury?:Injury
  attacker?:number
  replyTo?:number
}
export type Control = {
  thrust:number
  steer:number
  climb:number
  run:boolean
  creep:boolean
  use:boolean
  focus:boolean
  primary:boolean
  pressed:boolean
  release:boolean
  call:boolean
  orbit?:boolean
  azimuth?:number
}
export const neutral = ():Control => ({
  thrust:0, steer:0, climb:0, run:false, creep:false, use:false, focus:false,
  primary:false, pressed:false, release:false, call:false
})

export class Animal implements Aim {
  id:number
  kind:Kind
  species:Species
  size:number
  calf:boolean
  hue:number
  x:number
  y:number
  z:number
  yaw:number
  speed=0
  yawRate=0
  tailLag=0
  tailBend=0
  tailSlip=0
  tailQuiet=0
  tailNeighbour=-1
  tailCurve=0
  tailCurl=0
  tailLift=0
  trunk=-1
  readonly timber:Timber[]=[]
  rise=0
  vertical=0
  falling=false
  fallX=0
  fallZ=0
  pitch=0
  bank=0
  air=false
  flap=0
  tuckLeft=0
  tuckRight=0
  brushAt=-5
  lift=0
  clearance=50
  swim=0
  shelter=0
  rain=1
  waterLine=-50
  wet=0
  exertion=0
  prevX=0
  prevY=0
  prevZ=0
  stride=0
  bodyLead=0
  pivot?:Pivot
  walk=0
  lastPlants=[-100,-100,-100,-100]
  gait=0
  age=0
  motion=0
  strideLength=0
  travel=0
  stuck=0
  nextTurn=0
  backing=-5
  skirt=0
  collision=0
  // How long the animal has tried to walk into a neighbour, and the
  // shoulder it chose to pass on. Reversing immediately clears the turn.
  pressure=0
  passSide=0
  blockedBy=-1
  detour?:{id:number,side:number,heading:number}
  pack?:PackRun
  bypass?:Bypass
  facingObstacle?:Bypass['obstacle']
  displaced=false
  knockX=0
  knockZ=0
  stagger=0
  stumbleAt=-1e4
  stumbleSide=1
  twistedAt=-1e4
  look=0
  glance=0
  headDown=0
  watchPrey=0
  watchPitch=0
  vitality=1
  stamina=1
  exhausted=false
  pant=0
  respiration=0
  weakness=0
  hunger=.34
  thirst=.23
  wound=0
  pain=0
  woundSide=1
  woundAt=0
  wounds:Wound[]=[]
  deadSince=-1
  landed=false
  carcass=-1
  portions:Mouthful[]=[]
  eaten=0
  scavenged=0
  retired=false
  replaced=false
  action:Action='none'
  elapsed=0
  duration=0
  cooldown=0
  recovery=0
  queued=false
  unplantAt=-1e4
  called=0
  challenge:number|null=null
  hit=false
  strength=0
  dip=0
  biteSide=0
  bitePlant=0
  biteHigh=0
  biteTarget=-1
  biteNear:(Aim&{blend:number})|null=null
  biteContact:Wound|null=null
  heldBite=false
  grip:Grip|null=null
  strainX=0
  strainZ=0
  hornRise=0
  goal:Aim|null=null
  struckAt=-1e4
  residue=0
  residueSide=0
  foodId=-1
  sought=-1
  seekUntil=0
  missedFood=-1
  retryAt=0
  scoop=0
  catchAge=0
  catchId=-1
  prey=-1
  chaseFish=-1
  nextPool=0
  giveUp=0
  contacted=false
  heldGuard=false
  counter=false
  harmless=false
  focus=0
  scentTarget:Aim|null=null
  branch?:{id:number;step:number;point:Aim}
  reading?:Signal
  followed?:{id:number;at:number}
  lastDrop=-1e4
  posture=0
  noise=0
  exposed=0
  // Memory survives the handoff between a player and an independent animal.
  behavior:Behavior='travel'
  home:XZ
  intent:XZ
  drive=0
  intentHeight=0
  memory:XZ
  seenAt=-1e4
  interest=-1
  alert=0
  caution=0
  avoidHerd=-1
  avoidUntil=-1
  herd:number
  bornAt=-1
  hatchSize=0
  brood=-1
  tendedAt=-100
  parent=-1
  follow=-1
  refuge=0
  formation=-1
  assembly:XZ={x:0,z:0}
  advanced=0
  separatedAt=-1
  followAt=-1
  answered=false
  followUntil=-1
  alarmAt=-100
  answerAt=-1e4
  warning:XZ|null=null
  rescue:Rescue|null=null
  stand?:{leader:number;side:number;heardAt:number;until:number;answered:boolean;x:number;z:number;yaw:number}
  ralliedAt=-1e4
  repelled?:{leader:number;at:number;x:number;z:number}
  flanking?:{id:number;at:number;side:number}
  retreat?:{x:number;z:number;start:number;covered:boolean}
  lastRetreat=-1e4
  displayAt=-1e4
  heldOffUntil=-1e4
  crossing:XZ|null=null
  keepingUp=false
  escortSide=1
  thinkAt=0
  decisionAt=0
  until=0
  lastControlled=-1e4
  vector:XZ={x:0,z:0}

  constructor(id:number,kind:Kind,x:number,z:number,yaw:number,size=1,herd=0) {
    this.id=id
    this.kind=kind
    this.species=traits[kind]
    this.size=size
    this.calf=size<.7
    this.hue=hash(id,71)
    this.respiration=(id*2.7)%(Math.PI*2)
    this.herd=herd
    this.x=this.prevX=x
    this.z=this.prevZ=z
    this.y=this.prevY=ground(x,z)
    this.yaw=yaw
    this.glance=yaw
    this.home={x,z}
    this.memory={x,z}
    this.intent={x,z}
    this.thinkAt=hash(id,913)*.12
    this.strideLength=this.species.cycle[0]*size
  }
  get alive(){return this.deadSince<0}
  get radius(){return this.species.radius*this.size}
  get mass(){return this.species.mass*this.size**3}
  get spring(){
    if(this.action!=='pounce')return 0
    const u=(this.progress-.286)/.424
    return u>0&&u<1?2.038*u*(1-u)*this.size*(1-.79*this.swim):0
  }
  get eye(){return this.y+this.species.eye*this.size+this.spring}
  get speedFactor(){return Math.sqrt(this.size)}
  get progress(){
    const t=this.duration?Math.min(1,this.elapsed/this.duration):0
    // A fatal strike already supplies the head recoil and first stumble.
    // Compress the standing prelude, leaving the natural speed of the
    // fall and the same final pose for a body at rest.
    if(this.action==='die'&&this.deadSince===this.woundAt&&this.wounds.length)
      return t+.247*smooth(0,.285,t)*(1-smooth(.543,1,t))
    return t
  }
  get canAct(){return this.alive && !this.falling && this.action==='none' && this.cooldown<=0}
  get fighting(){return this.action==='charge'||this.action==='bite'||this.action==='slash'||this.action==='pounce'||this.action==='sweep'||this.action==='toss'}
  get eating(){return this.action==='eat'||this.action==='drink'||this.action==='tend'}
  get airborne(){return this.air||this.action==='takeoff'||this.action==='land'}
  at(forward:number,height=0,side=0):Aim {
    const s=Math.sin(this.yaw),c=Math.cos(this.yaw)
    return {x:this.x+(s*forward+c*side)*this.size,y:this.y+height*this.size,
      z:this.z+(c*forward-s*side)*this.size}
  }
  stopTracking(){
    this.scentTarget=null
    this.branch=undefined
    this.reading=undefined
    this.followed=undefined
  }
  do(action:Action,duration:number) {
    this.queued=false
    this.counter=false
    this.recovery=action==='none'&&(this.fighting||this.action==='brace')?this.cooldown:0
    this.action=action
    this.harmless=false
    this.duration=duration
    this.elapsed=0
    this.foodId=-1
    this.scoop=0
    this.hit=false
    this.goal=null
    this.challenge=null
    this.contacted=false
    this.dip=0
    this.biteSide=0
    this.bitePlant=0
    this.biteHigh=0
    this.biteTarget=-1
    this.biteNear=null
    this.biteContact=null
    this.heldBite=false
    this.grip=null
    this.strength=0
  }
}
