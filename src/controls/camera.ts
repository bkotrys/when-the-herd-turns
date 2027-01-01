import * as T from 'three'
import { riverDanger } from '../sim/shore.ts'
import { armoured } from '../sim/tails.ts'
import { challenger } from '../sim/rescue.ts'
import { sighting } from '../sim/tracking.ts'
import { exposedSide } from '../sim/stand.ts'
import { Bodies, boom, vantage } from './clearance.ts'
import { angle, clamp, damp, mix, smooth } from '../math.ts'
import { dipWeight, tossHead } from '../sim/fishing.ts'
import { ground, surface } from '../terrain.ts'
import type { Animal, Control } from '../sim/animal.ts'
import type { World } from '../sim/world.ts'
import type { Rig } from '../render/pose.ts'

const eye=new T.Vector3(),desired=new T.Vector3(),forward=new T.Vector3(),right=new T.Vector3()
const pivot=new T.Vector3(),point=new T.Vector3(),socket=new T.Vector3()
const euler=new T.Euler(0,0,0,'YXZ')
const q=new T.Quaternion()

// Exact solution of a critically damped spring over one variable render
// step. Reversing an aim changes the acceleration, never the velocity.
class CameraSpring {
  private value=0
  private rate=0
  reset(){this.value=this.rate=0}
  approach(target:number,rise:number,fall:number,dt:number){
    const omega=target>this.value?rise:fall
    const error=this.value-target,drift=this.rate+omega*error
    const decay=Math.exp(-omega*dt)
    this.value=target+(error+drift*dt)*decay
    this.rate=(this.rate-drift*omega*dt)*decay
    return this.value
  }
}

export class CameraRig {
  camera=new T.PerspectiveCamera(51,1,.045,1460)
  first=false
  follow=false
  private trackingYaw=0
  private trackingBias=0
  distance=1
  requestedDistance=1
  roll=0
  yaw=0
  pitch=0
  lastLook=-8
  subject=-1
  leaving=-1
  private previousEye=new T.Vector3()
  private portraitCentre=new T.Vector3()
  private framingHead=false
  headWeight=0
  get faceDistance(){return this.portraitCentre.distanceTo(this.camera.position)}
  private releaseEye=new T.Vector3()
  private fallen=false
  bodies=new Bodies()
  reticle=new T.Vector2()
  rigs:Rig[]=[]
  spectator=false
  reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false
  free = new T.Vector3()
  freeYaw=0
  freePitch=0
  start=new T.Vector3()
  transition=0
  duration=0
  arc=0
  bend=new T.Vector3()
  fromYaw=0
  fromPitch=0
  turnBy=0
  frameAction=0
  watchRear=0
  watchFish=0
  private bankView=new CameraSpring()
  private climbView=new CameraSpring()
  private bankSide=0
  private bankReach=0
  private bankYaw=0
  private bankOffset=0
  private watchStrike=new CameraSpring()
  private duel=new CameraSpring()
  private intervention=new CameraSpring()
  private rush=new CameraSpring()
  private breakaway=new CameraSpring()
  private formation=new CameraSpring()
  private circling=new CameraSpring()
  private trailYaw=new CameraSpring()
  private trailPitch=new CameraSpring()
  private otherSide=0
  private reverseAngle=new CameraSpring()
  private leftFlank=false
  private inBite=false
  watchMeal=0
  private mealView=new CameraSpring()
  private mealPoint=new T.Vector3()
  private mealUntil=0
  private reading=0
  private neckRise=0
  private evidence=new T.Vector3()
  loadUntil=0
  elapsed=0
  aimYaw=0
  lastTurn=0
  lastAltitude=0
  lastShoulder=1
  over=0
  canopy=0
  crossing=0
  crowd=1
  private gathering=new CameraSpring()
  private lastBearing=0
  blendFov=51
  eyeLive=false
  gaze=0
  peck=0
  resize(w:number,h:number){
    this.camera.aspect=w/h
    this.camera.updateProjectionMatrix()
  }
  begin(seconds:number) {
    this.leaving=this.eyeLive&&this.transition<.058?this.subject:-1
    this.releaseEye.copy(this.previousEye)
    this.start.copy(this.camera.position)
    const v=this.camera.getWorldDirection(forward)
    this.fromYaw=Math.atan2(v.x,v.z)
    this.fromPitch=Math.asin(v.y)
    this.duration=this.transition=this.reduced?.055:seconds
    this.arc=-1
  }
  look(dx:number,dy:number,w:World) {
    if(w.observer&&!this.follow) {
      this.freeYaw=angle(this.freeYaw-.0027*dx)
      this.freePitch=clamp(this.freePitch-.0027*dy,-1.46,1.46)
    }else{
      this.lastLook=this.elapsed
      this.yaw=angle(this.yaw-.00315*dx)
      this.pitch=clamp(this.pitch-.00276*dy,-1.16,1.21)
      if(this.first&&!w.observer)this.yaw=clamp(this.yaw,-1.66,1.66)
    }
  }
  zoom(amount:number) {
    this.requestedDistance=clamp(this.requestedDistance*Math.exp(amount*.00138),.53,3.8)
  }
  viewpoint(w:World){
    if(this.subject>=0)this.begin(w.observer&&!this.follow?.742:.34)
    if(w.observer){
      this.follow=!this.follow
      if(this.follow){
        this.trackingYaw=w.playerAnimal.yaw
        this.trackingBias=vantage(w,w.playerAnimal)
      }
      else this.inherit()
    }else this.first=!this.first
    this.yaw=0
    this.pitch=0
  }
  inherit(){
    this.free.copy(this.camera.position)
    const v=this.camera.getWorldDirection(forward)
    this.freeYaw=Math.atan2(v.x,v.z)
    this.freePitch=Math.asin(v.y)
  }
  input(w:World,c:Control,dt:number){
    if(c.orbit)this.lastLook=this.elapsed
    if(w.observer){
      if(this.follow)return
      const speed=(c.run?27:c.creep?2.3:9)*dt
      this.free.addScaledVector(this.camera.getWorldDirection(forward),c.thrust*speed)
      right.set(Math.cos(this.freeYaw),0,-Math.sin(this.freeYaw))
      this.free.addScaledVector(right,c.steer*speed)
      this.free.y+=c.climb*speed
      this.free.x=clamp(this.free.x,-278,333)
      this.free.z=clamp(this.free.z,-220,232)
      this.free.y=clamp(this.free.y,ground(this.free.x,this.free.z)+.31,108)
    }else if(c.thrust>0 && !c.steer && !c.focus && !c.orbit && Math.abs(this.yaw)>.009){
      c.azimuth=w.playerAnimal.yaw+this.yaw
      this.lastTurn=w.playerAnimal.yaw
      this.aimYaw=this.yaw
    }
  }
  after(w:World,c:Control){
    if(!w.observer&&c.azimuth!=null)this.yaw=angle(this.aimYaw+this.lastTurn-w.playerAnimal.yaw)
  }
  update(w:World,rig:Rig,dt:number){
    const c=this.camera
    const a=rig.animal
    this.elapsed+=dt
    // O may arrive during loading. Build the first observer pose from
    // the live shoulder view before inheriting the free camera transform.
    const openingObserver=this.subject<0&&w.observer&&!this.follow
    const changed=a.id!==this.subject||w.observer!==this.spectator
    if(changed){
      const initial=this.subject<0
      const death=w.observer&&(this.subject>=0&&!w.animals[this.subject].alive)
      this.spectator=w.observer
      if(!initial)this.begin(death?.953:w.observer?(this.follow?.742:.429):.84)
      this.subject=a.id
      if(!initial){
        this.requestedDistance=this.distance=1
        this.yaw=this.pitch=0
      }else{
        this.distance=this.requestedDistance
        // At the ford, sight along the river towards the smoking peak.
        // This is an ordinary orbit angle. Look input works immediately
        // and walking eases it into the usual view over the shoulder.
        if(a.kind==='rex'&&!w.observer&&!this.first&&!this.pitch&&this.lastLook<0)this.pitch=.174
      }
      this.lastShoulder=1
      this.over=0
      this.canopy=0
      this.crossing=0
      this.crowd=1
      this.gathering.reset()
      // O and V can arrive in the same display frame. The second input
      // still means "follow" even before the first observer frame is drawn.
      this.follow=death||w.observer&&this.follow
      this.trackingYaw=a.yaw
      if(death)this.trackingBias=vantage(w,a)
      if(w.observer){
        this.inherit()
        if(!death&&this.leaving>=0)this.free.y+=.286+a.radius*.944
      }
      this.lastAltitude=rig.root.position.y
      this.gaze=0
      this.frameAction=0
      this.watchRear=0
      this.watchFish=0
      this.bankView.reset()
      this.climbView.reset()
      this.bankOffset=this.bankSide=0
      this.watchStrike.reset()
      this.duel.reset()
      this.intervention.reset()
      this.rush.reset()
      this.breakaway.reset()
      this.formation.reset()
      this.circling.reset()
      this.trailYaw.reset()
      this.trailPitch.reset()
      this.otherSide=0
      this.reverseAngle.reset()
      this.leftFlank=this.inBite=false
      this.watchMeal=0
      this.mealView.reset()
      this.mealUntil=0
      this.reading=0
      this.neckRise=0
      this.loadUntil=0
    }
    if(!a.alive&&!this.fallen&&this.eyeLive)this.begin(.79)
    this.fallen=!a.alive
    const first=this.first&&!w.observer&&a.alive
    this.bodies.update(this.rigs,c.position,rig.root.position,a.species.camera[1]*a.size*(this.distance+.64))
    const tending=(1-smooth(5.41,6.41,w.time-a.tendedAt))*(1-smooth(.2,.6,a.motion))
    const listening=a.kind==='raptor'?a.focus:0
    this.peck=first&&a.kind==='raptor'&&a.eating?
      smooth(.058,.274,a.progress)*(1-smooth(.687,.94,a.progress)):0
    const fishing=a.kind==='spino'&&!w.observer
    const rival=riverDanger(w,a)
    const fleeing=a.kind==='spino'?smooth(1.48,3.98,a.speed):0
    const stalking=fishing&&!rival?Math.max(a.focus*.74*(1-fleeing),a.action==='fish'||a.catchId>=0?1:0):0
    this.watchFish=damp(this.watchFish,stalking,stalking>this.watchFish?4.21:2.86,dt)
    const print=a.reading
    const study=print&&!w.observer&&!this.reduced&&!a.fighting&&!a.eating?
      a.focus*(1-smooth(.093,.672,Math.abs(this.yaw)))*(1-smooth(.08,.47,Math.abs(this.pitch))):0
    if(print){
      const mark=a.kind==='rex'&&print.stain?print.stain:print
      point.set(mark.x,mark.y,mark.z)
      if(this.reading<.01)this.evidence.copy(point)
      else this.evidence.lerp(point,1-Math.exp(-4.16*dt))
    }
    this.reading=damp(this.reading,study,study>this.reading?5.4:6.14,dt)
    this.headWeight=0
    let yaw=a.yaw+this.yaw
    let pitch=this.pitch
    let fov=first?68:51
    if(w.observer&&!this.follow&&!openingObserver) {
      desired.copy(this.free)
      yaw=this.freeYaw
      pitch=this.freePitch
      fov=51
    }else if(first) {
      rig.eye(eye)
      this.previousEye.copy(eye)
      desired.copy(eye)
      this.lastAltitude=damp(this.lastAltitude,eye.y,19,dt)
      if(changed||!this.eyeLive)this.lastAltitude=eye.y
      // Dampen the vertical bob but never let the brow overtake the lens.
      desired.y=Math.max(this.lastAltitude,eye.y-.022*a.size*a.species.radius)
      // The short muzzle tucks underneath the throat at a bite. Shift
      // towards the right orbit to see past the brow as the skull rolls.
      if(this.peck>0){
        point.copy(rig.temple).applyMatrix4(rig.bones.get('Head')!.matrixWorld)
        desired.lerp(point,this.peck)
        desired.y+=.018*a.size*this.peck
        yaw+=(a.action==='tend'?.666:.35)*this.peck
      }
      if(fishing&&this.watchFish>.001){
        point.copy(rig.temple).applyMatrix4(rig.bones.get('Head')!.matrixWorld)
        desired.lerp(point,this.watchFish)
        yaw+=.045*this.watchFish
      }
      const sight=rig.bones.get('Head_End')!.getWorldPosition(point).sub(eye)
      const hunting=a.kind==='ptera'&&(a.action==='fish'||a.catchId>=0)
      const sightPitch=Math.atan2(sight.y,Math.hypot(sight.x,sight.z))
      const incline=clamp(sightPitch+.52-a.pitch*.38,-.748,.56)
      const dive=dipWeight(a)
      const angleOfBeak=Math.atan2(sight.y,sight.x*Math.sin(a.yaw)+sight.z*Math.cos(a.yaw))
      const plunge=fishing?this.watchFish:0
      const tilt=hunting?incline*(.68+.21*dive):a.action==='pounce'?0:
        (a.eating||a.fighting||a.action==='brace')?sightPitch*.72:0
      const stoop=a.action==='pounce'?smooth(.149,.512,a.progress)*(1-smooth(.749,.975,a.progress)):0
      const peckPitch=a.action==='tend'?-.838:-1.736
      const glance=a.action==='none'&&a.kind==='raptor'?-1.167*tending:tilt
      this.gaze=damp(this.gaze,mix(mix(mix(glance,-.719,stoop),peckPitch,this.peck)-.061*listening,
        clamp(angleOfBeak+.123,-1.812,.287),plunge),fishing?14:hunting?11.2:this.peck>0||a.action==='pounce'?14:7.6,dt)
      if(hunting)yaw+=angle(Math.atan2(sight.x,sight.z)-a.yaw)*dive*.37
      yaw+=a.look*.24
      const horizon=a.kind==='ptera'?.263:a.kind==='rex'?.159:a.kind==='para'?.264:
        a.kind==='anky'?.207:a.kind==='brachio'?.148:.109
      pitch=clamp(pitch+clamp(a.pitch*.38,-.3,.3)-horizon+this.gaze,-1.34-.578*Math.max(this.peck,plunge),1.36)
    }else{
      this.lastAltitude=damp(this.lastAltitude,a.y,a.air?12:9,dt)
      if(!w.observer && this.elapsed-this.lastLook>1.3 && a.motion>.6) {
        // Ease the initial scenic angle out before the animals meet.
        // Leave the slower return alone after a deliberate look.
        this.pitch=damp(this.pitch,0,this.lastLook<0?2.74:1.06,dt)
      }
      // F checks the approach along the tail. The preview does not rotate
      // the feet or change the bearing the player chose. A manual orbit wins.
      const backs=armoured(a)&&!w.observer&&!this.reduced
      const threat=backs?Math.max(a.focus,a.action==='brace'||a.action==='sweep'?.721:0):0
      this.watchRear=damp(this.watchRear,threat,threat>.3?4.63:2.52,dt)
      const rear=this.watchRear*(1-smooth(.216,1.176,Math.abs(this.yaw)))
      // Look past the sail at the patch of water under the snout.
      const probe=fishing&&!this.reduced?this.watchFish*(1-smooth(.216,1.176,Math.abs(this.yaw))):0
      // Keep the opponent on one side of the picture as the swimmer
      // turns. The sightline follows the last place it heard a footfall.
      const watch=this.bankView.approach(rival&&!this.reduced&&!w.observer?1-fleeing*(1-a.focus):0,4.63,3.54,dt)
      if(watch<.001&&!rival)this.bankSide=0
      if(rival&&watch>.0001){
        const dx=rival.x-a.x,dz=rival.z-a.z
        const heading=Math.atan2(dx,dz)
        if(!this.bankSide)this.bankSide=angle(heading-a.yaw)<0?-1:1
        this.bankYaw=heading+this.bankSide*(1.498+.455*smooth(11,6.42,this.bankReach))
        this.bankReach=Math.hypot(dx,dz)
      }
      const bank=watch*(1-smooth(.11,.84,Math.abs(this.yaw)))*(1-smooth(.043,.46,Math.abs(this.pitch)))
      const aim=bank>.0001?angle(this.bankYaw-a.yaw):0
      const goal=watch>.53?aim:aim*watch*1.887
      const change=angle(goal-this.bankOffset)
      this.bankOffset=angle(this.bankOffset+clamp(damp(0,change,6.12,dt),-2.24*dt,2.24*dt))
      const faceBank=this.bankOffset*(1-smooth(.12,1.14,Math.abs(this.yaw)))*(1-smooth(.044,.481,Math.abs(this.pitch)))
      // See contact past the hip and frill. While turning to aim, keep
      // direction under the mouse, independent of this shoulder movement.
      const close=a.kind==='rex'?a.action==='bite'||a.action==='eat':
        a.kind==='trike'&&(a.action==='charge'||a.action==='brace'||a.action==='toss')
      if(close){
        const prey=a.biteContact&&w.animals[a.biteTarget]
        // Hold the same shoulder through the collapse and the short
        // pause before feeding. A deliberate orbit still takes priority.
        const falling=prey&&!prey.alive&&prey.deadSince===a.struckAt
        this.loadUntil=falling?prey.deadSince+2.67:w.time+(a.action==='bite'&&a.goal?1.13:.461)
      }
      // Bring the point of contact past the silhouette of the player's
      // shoulder. Leave the steering bearing and deliberate orbit alone.
      let opponent=0,flight=0
      const snap=a.kind==='rex'&&a.action==='bite'
      if(a.kind==='rex'&&a.action==='eat')this.mealUntil=w.time+1.86
      else if(Math.abs(a.speed)>.63||a.fighting||Math.abs(this.yaw)>.25)this.mealUntil=0
      const flank=!this.reduced&&!w.observer&&w.time<Math.max(this.loadUntil,this.mealUntil)
      const opening=snap&&!this.inBite
      const lastFlank=this.leftFlank
      if(opening||!flank)this.leftFlank=false
      this.inBite=snap
      let nearest=(opening?11.94:14.94)*a.size
      if(!this.reduced&&!w.observer&&!a.eating&&(a.kind==='rex'||a.kind==='trike'||a.kind==='spino')){
        const s=Math.sin(a.yaw),c=Math.cos(a.yaw)
        const inReach=a.species.muzzle*a.size
        for(const b of w.animals){
          if(a===b||b.air||(!b.alive&&w.time-b.deadSince>1))continue
          const x=b.x-a.x,z=b.z-a.z
          const along=s*x+c*z,across=Math.abs(c*x-s*z)
          if(a.kind==='rex'&&b.retreat&&b.alive&&along>1&&along<26&&across<.58*along&&
            !w.habitat.blocked(a,a.eye,b,b.eye)){
            flight=Math.max(flight,(1-smooth(11,26,along))*(1-smooth(.352,.58,across/along)))
          }
          const approach=clamp(a.speed*.48,0,3.8)
          if(along<.12||across>1.82*a.radius+1.5*b.radius)continue
          // A crosswise frill can hide the entire bite. Favour the open
          // flank on approach, then stay there as the animal turns.
          const approachLine=!flank&&a.kind==='rex'&&a.speed>2.7&&across<along*.15
          if((opening||approachLine)&&along<nearest&&across<.326*along+.42*b.radius&&b.alive){
            nearest=along
            this.leftFlank=b.kind==='trike'&&Math.sin(b.yaw-a.yaw)<-.386
          }
          if(along>inReach+4.7*b.radius+2.6+approach)continue
          const contact=a.fighting||a.action==='brace'||a.pain>.07||b.fighting||b.action==='brace'||b.pain>.17
          if(!contact)continue
          const near=1-smooth(inReach+2.42*b.radius+approach*.73,inReach+4.7*b.radius+2.6+approach,along)
          const alignment=1-smooth(.97*a.radius+b.radius,1.82*a.radius+1.5*b.radius,across)
          opponent=Math.max(opponent,near*alignment*(a.fighting||a.pain>.047||a.action==='brace'?1:.52))
        }
      }
      if(this.leftFlank&&!flank)opponent=Math.max(opponent,.415)
      // Releasing the bite leaves the horns in play. Avoid sweeping back
      // across the head while the animals are still facing each other.
      if(lastFlank&&!opening&&!w.observer&&!this.reduced&&a.speed<2.7&&flight<.12&&
        (opponent>.23||Math.abs(a.speed)<.44||a.eating))this.leftFlank=true
      if(!this.reduced&&!w.observer&&a.kind==='rex'&&!flank){
        // Ease the low prey clear of the hunter's shoulder before
        // contact. Deliberate orbit still overrides this adjustment.
        opponent=Math.max(opponent,a.watchPrey*.373+.54*a.watchPitch)
      }
      const proximity=this.duel.approach(opponent,7.06,4.39,dt)
      const duel=smooth(0,1.05,proximity)*(1-smooth(.01,.71,Math.abs(this.yaw)))*(1-smooth(.036,.5,Math.abs(this.pitch)))
      const auto=(1-smooth(.096,.95,Math.abs(this.yaw)))*(1-smooth(.036,.5,Math.abs(this.pitch)))
      const reverse=this.reverseAngle.approach(this.leftFlank?1:0,5.75,2.38,dt)*auto
      const direction=1-2*reverse
      const chase=this.breakaway.approach(flight,4.87,2.669,dt)*auto*(1-.82*duel)
      // When the herd answers, leave enough room for both flanks and the
      // shelter behind the frill. A charge returns to the ordinary view.
      const calling=!w.observer&&!this.reduced&&a.kind==='trike'&&a.action==='brace'&&a.heldGuard
      const age=w.time-a.ralliedAt
      const group=this.formation.approach(calling?smooth(.17,1.08,age)*(1-smooth(12,15,age)):0,3.54,4.08,dt)*auto
      const sideRisk=this.reduced?0:Math.abs(exposedSide(w,a))
      const circle=this.circling.approach(smooth(.12,.79,sideRisk),5.24,2.1,dt)*auto*(1-group)
      // Make room for a third animal approaching the far side of the
      // player's ribs. Keep the existing shoulder and the forward axis.
      const guard=this.reduced||w.observer?undefined:challenger(w,a)
      if(guard){
        const x=guard.x-a.x,z=guard.z-a.z
        this.otherSide=clamp((x*Math.cos(a.yaw)-z*Math.sin(a.yaw))*.17,-1,1)
      }
      const defiance=a.challenge===null||this.reduced||w.observer?0:
        smooth(.021,.441,a.progress)*(1-smooth(.565,1,a.progress))
      const answering=a.challenge!==null&&!w.observer&&!this.reduced?
        1-smooth(.437,.879,a.progress):0
      const third=this.intervention.approach(guard?1:answering,4.76,3.42,dt)*auto
      // When the second set of horns closes, keep the tips clear of
      // the shoulders. A fresh lunge still favours the loaded side.
      const closing=guard?.rescue?.committedAt??-1
      const drive=this.rush.approach(closing>=0?1:0,5.7,3.8,dt)
      const arc=flank?1:opponent*.32
      const swing=this.watchStrike.approach(arc,a.kind==='trike'?7.15:4.08,4.17,dt)
      const impact=smooth(0,1.15,swing)*(1-smooth(.097,1,Math.abs(this.yaw)))
      const shield=a.kind==='trike'?impact:0
      const browsing=a.species.diet==='fern'&&a.action==='eat'&&!this.reduced&&!w.observer
      this.watchMeal=damp(this.watchMeal,browsing?1:0,browsing?2.36:2.167,dt)
      const crop=smooth(0,1,this.watchMeal)*(1-smooth(.096,1,Math.abs(this.yaw)))*(1-rear)
      // In an observational shot stand off the shoulder, low enough to
      // see the feet and the horizon. Filter the animal's bearing only.
      // Orbit and zoom are still directly under the viewer's control.
      const track=w.observer&&this.follow
      let bearing=0
      if(track){
        const change=angle(a.yaw-this.trackingYaw)
        this.trackingYaw=angle(this.trackingYaw+clamp(damp(0,change,2.38,dt),-1.42*dt,1.42*dt))
        bearing=angle(this.trackingYaw-a.yaw)+this.trackingBias
        pitch+=a.kind==='ptera'?.094:.214
      }
      const sideView=(impact*.532+duel*.584+.136*chase)*(1-.71*group-.81*circle)
      const offset=angle(this.yaw+rear*1.713+probe*.798*(1-bank)+faceBank+direction*mix(sideView,.967-.982*defiance-.417*drive,third)+crop*.413+bearing)
      yaw=a.yaw+offset
      const [rise,dist,side]=a.species.camera
      const f=Math.max(.31,a.size)
      this.distance=damp(this.distance,this.requestedDistance,9.3,dt)
      const zoom=this.distance*(track?(a.kind==='brachio'?1.294:1.158):1)
      // Dense groups can close on both sides. Retain the user's bearing
      // while keeping the camera clear of the backs and horns around it.
      let bodies=0
      if(!w.observer&&!this.reduced&&!a.air){
        for(const b of w.animals){
          if(b===a||b.air||!b.alive)continue
          const x=b.x-a.x,z=b.z-a.z
          const range=a.radius*2.7+b.radius*3.1
          bodies+=smooth(.24,.79,b.radius)*(1-smooth(range*range,3.8*range*range,x*x+z*z))
        }
      }
      const gathered=this.gathering.approach(smooth(1.65,2.65,bodies),5,2.5,dt)
      // Respect close inspections, wide views and deliberate vertical looks.
      const cluster=gathered*smooth(.6,.96,zoom)*(1-smooth(1.38,2.3,zoom))*(1-smooth(.59,1.05,Math.abs(this.pitch)))
      const room=cluster*(1-group)
      // Keep the approach to a shoal visible at low altitude. With
      // room to glide, fall back a little and look out across the divide.
      // Smooth clearance over cliffs, with a quicker return on descent.
      const pilot=a.air&&!w.observer&&!this.reduced
      const soaring=pilot&&a.action!=='fish'&&a.action!=='land'&&a.catchId<0
      const high=soaring?smooth(5.83,15.2,a.clearance):0
      const attitude=(.84+.289*smooth(0,5.61,a.vertical))*(1-smooth(1.9,6.48,-a.vertical))
      // A broader fade than the combat camera keeps a manual pitch
      // sweep responsive while the animal is gaining height.
      const level=this.climbView.approach(high*attitude,4.76,6.61,dt)
      const cruise=pilot?level*(1-smooth(.118,1.21,Math.abs(this.yaw)))*
        (1-smooth(.045,.892,Math.abs(this.pitch)))*(1-a.focus)*
        smooth(.58,.93,zoom)*(1-smooth(1.75,3.21,zoom)):0
      const k=a.air?1.38+.347*cruise:1
      const dive=dipWeight(a)
      const holding=a.catchId>=0
      const extension=a.eating?1:tending>0?tending:a.fighting||a.action==='brace'?.57:holding?.35:dive*.25
      this.frameAction=damp(this.frameAction,extension,a.eating?3.1:2.6,dt)
      const recompose=this.frameAction*(1-smooth(.25,1.22,Math.abs(offset)))
      const sy=Math.sin(yaw),cy=Math.cos(yaw)
      forward.set(sy,0,cy)
      right.set(-cy,0,sy)
      // Ease sideways for feeding to keep the muzzle and food in view.
      const profile=smooth(.278,1.248,Math.abs(offset))
      const faceOn=smooth(2.06,2.994,Math.abs(offset))
      // Looking back past the animal's nose, its head can be several metres
      // closer than its centre. Ease the pivot up the neck as the user
      // orbits, with a tighter composition on the two closest zooms.
      const closeUp=smooth(1.07,.551,zoom)
      const framing=smooth(1.386-.537*closeUp,2.702-.417*closeUp,Math.abs(offset))
      const manual=track?smooth(.09,.603,Math.abs(this.yaw)):1
      const head=this.headWeight=framing*manual*smooth(1.79,1.092,zoom)*(1-rear)*(1-impact)*(1-probe)*(1-bank)*(1-crop)*(a.air?.21:mix(.51,1,smooth(.15,.55,a.radius)))
      if(head>.0001){
        rig.eye(eye)
        const muzzle=rig.bones.get('Head_End')!
        point.setFromMatrixPosition(muzzle.matrixWorld)
        eye.lerp(point,.229)
        eye.y-=a.radius*.163
        if(!this.framingHead||changed)this.portraitCentre.copy(eye)
        else this.portraitCentre.lerp(eye,1-Math.exp(-11.62*dt))
      }
      this.framingHead=head>.0001
      const base=side*f*(a.air?.27:1)*(.78+.22*Math.min(zoom,1.4))
      const breadth=(1+1.41*recompose*(1-.9*duel)+.718*listening+.907*this.reading)*(1-.9*profile)*(1-.329*crop)
      const shoulder=(1-bank)*direction*(base*(breadth+.726*chase)+impact*f*.962)*(1-.69*third)*(1-.43*group)+probe*f*2.39*(1-bank)
      const length=(a.species.tail+a.species.muzzle)*f
      const full=length*.733*Math.max(1,1.66/c.aspect)*(1-.312*faceOn)
      const portrait=mix(Math.max(dist*f*k*.936,full)*zoom,Math.max(dist*f*k*zoom,a.species.muzzle*f+.36),faceOn)
      const bodyPull=mix(dist*f*zoom*k*(1-.38*recompose),portrait,profile)*(1+rear*(a.kind==='anky'?.427:.326))*(1-probe*.354)*(1+.136*shield)*(1-.221*crop)
      const pull=mix(bodyPull*(1-.397*this.reading)*(1+(.231*shield-.091)*duel),Math.max(dist*f*k*zoom,2.787*a.radius),head)+(6.24*group+2.86*circle+1.43*room)*f+bank*(.446*this.bankReach-1.6)*zoom
      const jump=a.action==='pounce'?smooth(.138,.481,a.progress)*(1-smooth(.61,.976,a.progress)):0
      const anchorY=this.lastAltitude+Math.min(a.species.chest*1.03,rise*.89)*a.size+a.spring+.283*f*jump
      const relative=(rise-Math.min(a.species.chest*1.03,rise*.89))*f
      const orbit=clamp(-pitch+.31,-.93,1.4)
      let y=this.lastAltitude+rise*f+(zoom-1)*f*dist*.45+pull*(Math.sin(orbit)-.305)
      if(a.air)y+=1.46+dive*.523-.316*tossHead(a)-1.213*cruise
      y+=(jump*.53+.25*listening+rear*1.07)*f
      if(a.kind==='ptera'&&a.action==='land')y+=.48
      const graze=a.species.diet==='fern'&&a.kind!=='trike'?recompose:0
      y+=(graze*.778-probe*1.81-1.153*crop)*f
      y-=duel*relative*(.72-.329*shield)
      // Rise over the spine through the centre of a shoulder transfer.
      // The vanishing slope at each end avoids a vertical kick.
      const across=4*reverse*(1-reverse)
      y+=2.32*f*across*across*auto
      y+=(2.396-1.11*across)*f*chase
      y+=(4.86*group+4.62*circle+bank*1.846)*f
      y+=(5.53-2.62*defiance+.693*drive)*f*third
      y=mix(y,this.portraitCentre.y+.394*a.radius+pull*(Math.sin(orbit)-.177),head)
      pivot.set(a.x,anchorY,a.z)
      const lead=profile*mix(a.species.skull*f*.12,(a.species.muzzle-a.species.tail)*f*.43,smooth(.62,1.128,zoom))*(1-faceOn)-rear*a.species.tail*f*.62+probe*f*4.227+Math.max(impact*.648,duel*1.06)*f*a.species.muzzle+crop*f*a.species.feedReach*.857
      pivot.x+=Math.sin(a.yaw)*lead
      pivot.z+=Math.cos(a.yaw)*lead
      if(bank>.0001){
        pivot.x=mix(pivot.x,a.x+(a.memory.x-a.x)*.472,bank)
        pivot.z=mix(pivot.z,a.z+(a.memory.z-a.z)*.472,bank)
      }
      if(third>.0001){
        const back=((2.87-drive*1.54-defiance*1.38)*f-lead)*third
        const side=this.otherSide*(1.71+defiance*2.35)*f*third
        pivot.x+=Math.sin(a.yaw)*back+Math.cos(a.yaw)*side
        pivot.z+=Math.cos(a.yaw)*back-Math.sin(a.yaw)*side
      }
      pivot.lerp(this.portraitCentre,head)
      const focusDist=pull+Math.max(1,a.species.muzzle*f)*(2.77-1.76*recompose)
      const pitchTo=Math.atan2((y-this.lastAltitude)-a.species.chest*.53*a.size-.506*f*jump,Math.hypot(focusDist,shoulder))
      const behind=pull*Math.cos(orbit)/.952
      desired.copy(pivot).addScaledVector(forward,-behind).addScaledVector(right,shoulder)
      desired.y=Math.max(y,ground(desired.x,desired.z)+.47,surface(desired.x,desired.z,w.time,w.weather.flood)+.35)
      const baseHeight=anchorY+.56*pull
      desired.y+=.84*cluster*(1-.58*group)*clamp(baseHeight-desired.y,0,6.7)
      socket.copy(pivot)
      // A low log can sit higher than a swimmer's shoulder. Look over it,
      // with room for the tip of the muzzle and for one frame of motion.
      let lift=0
      if(!a.air&&a.radius<.85){
        const dx=desired.x-pivot.x,dz=desired.z-pivot.z
        const squared=dx*dx+dz*dz
        w.habitat.solid.near(pivot.x+dx*.5,pivot.z+dz*.5,Math.sqrt(squared)*.5+4.1,ob=>{
          const top=ob.y+ob.height
          if(top<pivot.y-.32||top>pivot.y+1.16)return
          const along=((ob.x-pivot.x)*dx+(ob.z-pivot.z)*dz)/Math.max(squared,.001)
          const t=clamp(along)
          const d=Math.hypot(ob.x-pivot.x-dx*t,ob.z-pivot.z-dz*t)
          if(d>ob.r+.63)return
          const weight=1-smooth(ob.r+.23,ob.r+.63,d)
          const gap=top+.16-mix(pivot.y,desired.y,t)
          lift=Math.max(lift,weight*smooth(-.62,.064,along)*clamp(gap/Math.max(.47,t),0,1.291))
          socket.y=Math.max(socket.y,mix(pivot.y,top+.067,weight))
        })
      }
      this.over=Math.max(lift*.72,damp(this.over,lift,lift>this.over?12:5.8,dt))
      desired.y+=this.over
      // A low crown can block the chase camera during a handoff, even
      // when looking straight ahead. Ease the lens above that crown as
      // it approaches the line from the shoulder to the camera.
      let crown=0
      if(!a.air&&a.radius>.41){
        const dx=desired.x-pivot.x,dz=desired.z-pivot.z
        const squared=dx*dx+dz*dz
        w.habitat.solid.near(pivot.x+dx*.5,pivot.z+dz*.5,Math.sqrt(squared)*.5+4.4,ob=>{
          if(ob.type!=='fernTree'&&ob.type!=='conifer'&&ob.type!=='cypress')return
          const top=ob.y+ob.height
          if(top<pivot.y-.181||top>desired.y+2.279)return
          const forward=((ob.x-pivot.x)*dx+(ob.z-pivot.z)*dz)/Math.max(squared,.001)
          if(forward<.1||forward>1.41)return
          const along=clamp(forward)
          const gap=Math.hypot(ob.x-pivot.x-dx*along,ob.z-pivot.z-dz*along)
          const radius=Math.min(3.42,.19*ob.height+.47)
          const weight=smooth(.14,.41,along)*(1-smooth(radius*.416,radius*1.51,gap))*
            (1-smooth(desired.y+.497,desired.y+2.279,top))
          const raise=(top+.666-mix(pivot.y,desired.y,along))/Math.max(.43,along)
          const behind=smooth(.19,.46,forward)*(1-smooth(1.09,1.42,forward))
          const follow=this.reduced?0:behind*smooth(.52,.84,a.radius)
          const profileRise=clamp(raise,0,2.117)*weight*profile
          const followRise=clamp(raise,0,3.55)*weight*follow
          crown=Math.max(crown,profileRise,followRise)
        })
      }
      this.canopy=damp(this.canopy,crown,crown>this.canopy?6.26:3.34,dt)
      desired.y+=this.canopy
      let needed=a.air?0:this.bodies.crossingRise(socket,desired,a.id)
      const turn=changed?0:clamp(angle(yaw-this.lastBearing)*.285/Math.max(dt,.001),-.455,.455)
      this.lastBearing=yaw
      if(cluster>.001){
        point.setFromMatrixPosition(rig.bones.get('Head')!.matrixWorld)
        const headRise=this.bodies.crossingRise(point,desired,a.id)
        needed=Math.max(needed,headRise*cluster)
        if(Math.abs(turn)>.006){
          // Check a short distance ahead on the current arc. Start lifting
          // while there's still time to clear a passing muzzle smoothly.
          const x=desired.x-pivot.x,z=desired.z-pivot.z
          const cos=Math.cos(turn),sin=Math.sin(turn)
          eye.set(pivot.x+cos*x+sin*z,desired.y,pivot.z+cos*z-sin*x)
          const crossing=this.bodies.crossingRise(socket,eye,a.id)
          const face=this.bodies.crossingRise(point,eye,a.id)
          needed=Math.max(needed,cluster*Math.max(face,crossing))
        }
      }
      const limit=Math.max(.31,anchorY+1.02*pull-desired.y)
      const above=mix(needed,Math.min(needed,limit),room)
      const rate=above>this.crossing?7.46:1.84
      const travel=(above>this.crossing?6.53+cluster:1.86)*dt
      const nextHeight=damp(this.crossing,above,rate,dt)
      this.crossing+=clamp(nextHeight-this.crossing,-travel,travel)
      desired.y+=this.crossing
      let clear=boom(w,socket,desired,track)
      const clearance=this.bodies.arm(socket,desired,a.id)
      this.crowd=damp(this.crowd,clearance,clearance<this.crowd?12.4:7.61,dt)
      clear=Math.min(clear,this.crowd)
      // When the lens is already lifting over an animal, letting a branch
      // pull it sharply forward as well would create a second acceleration.
      const raised=Math.max(room,smooth(.0,1.63*f,this.crossing))
      const calm=track?1:raised
      const response=clear<this.lastShoulder?mix(15.8,7.46,calm):mix(6,4.64,calm)
      const slew=dt*mix(3.88,1.18,calm)
      const next=damp(this.lastShoulder,clear,response,dt)
      this.lastShoulder=clamp(next,this.lastShoulder-slew,this.lastShoulder+slew)
      if(this.lastShoulder<1)desired.lerp(socket,1-this.lastShoulder)
      if(this.lastShoulder<.75){
        // Move up over the shoulder instead of pushing the lens through the rig.
        desired.y+=smooth(.75,.16,this.lastShoulder)*(.49*f+relative)
      }
      const shortened=smooth(.98,.38,this.lastShoulder)
      const faceBody=track?1:Math.max(profile,probe,bank,crop*.829,impact*.844,third,group,shortened,smooth(0,.82*f,this.over)*.898,raised)
      const reframe=Math.atan2(shoulder,focusDist)
      yaw+=mix(reframe*.94,Math.atan2(shoulder,Math.max(.15,behind)),faceBody)
      const apex=a.action==='pounce'?.31*smooth(.157,.463,a.progress)*(1-smooth(.57,.846,a.progress)):0
      const call=a.action==='call'?.128*smooth(.031,.28,a.progress)*(1-smooth(.736,.97,a.progress)):0
      const mid=a.air?1:a.species.height*((a.kind==='brachio'?.479:.518)+apex+call)
      const eyeLine=this.lastAltitude+mix(mid,a.species.eye,faceOn*smooth(1.11,.58,zoom))*a.size+a.spring+
        (shield*(1.669-duel*.337)-crop*a.species.chest*.239)*f+rear*(a.kind==='anky'?.917:.19)*f+probe*f*(-1.16+1.414*a.swim+.862*tossHead(a))
      const toBody=Math.atan2(mix(eyeLine,this.portraitCentre.y,head)-desired.y,Math.hypot(desired.x-pivot.x,desired.z-pivot.z))
      pitch=clamp(mix(-pitchTo+this.pitch*.62-(a.air?.073:0),toBody,faceBody),-1.37,1.12)
      fov+=smooth(.4,1,a.exertion)*3.2+shortened*10.4+shield*5.87+rear*(a.kind==='anky'?5.4:2.33)
      fov-=duel*(5.08-shield*2.7)
      fov+=third*(1.92+defiance*4.38)+group*4.21+circle*4.13
      pitch-=group*.114
      if(a.air)pitch+=.125*cruise-.139*dive-.122*a.focus
      else if(a.kind==='raptor')pitch-=.117*recompose*(1-profile)
      else pitch-=.128*graze*(1-profile)
      // When the boom retracts as it climbs, the head can leave the
      // top of the frame. Reserve space above the eyes while still
      // letting a manual orbit or a close feeding view take priority.
      if(this.canopy>.05&&!a.eating&&!a.air&&a.kind!=='brachio'&&profile<.9&&auto>.01){
        const face=rig.eye(point).sub(desired)
        const height=Math.atan2(face.y+.24*f,Math.max(.63,face.x*Math.sin(yaw)+face.z*Math.cos(yaw)))
        const margin=(fov-9*a.focus)*Math.PI/512
        const follow=auto*(1-smooth(.34,.9,profile))*smooth(.05,.81,this.canopy)
        pitch+=follow*clamp(height-margin-pitch,0,.427)
      }
      // Keep the jaws and the receding flank in frame as a pair. This
      // changes only the lens. A deliberate orbit, tracking shot or first
      // person view stays under the player's control.
      if(a.species.diet==='meat'){
        const feeding=!this.reduced&&!w.observer&&a.action==='eat'&&a.goal&&
          w.habitat.food[a.foodId]?.type==='carrion'
        if(feeding)this.mealPoint.copy(a.goal!)
        const lift=feeding?smooth(.69,.902,a.progress)+1-smooth(.03,.297,a.progress):1
        const frame=this.mealView.approach(feeding?1-.248*lift:0,4.84,3.54,dt)*auto*
          (1-smooth(1.09,1.56,zoom))*(1-smooth(.72,2.4,Math.abs(a.speed)))
        if(frame>.001){
          const aim=point.copy(this.mealPoint).sub(desired)
          const look=Math.atan2(aim.y+(.648+1.43*lift)*a.radius,Math.hypot(aim.x,aim.z))
          yaw+=clamp(angle(Math.atan2(aim.x,aim.z)-yaw),-.34,.34)*frame*.68
          pitch+=clamp(look-pitch,-.418,.35)*frame*.626
          fov-=frame*(a.kind==='rex'?12.74:8.42)*(1-.467*a.focus)
          if(a.kind==='rex'){
            const face=rig.eye(point).sub(desired)
            const rise=Math.atan2(face.y+.424*f,Math.max(.63,face.x*Math.sin(yaw)+face.z*Math.cos(yaw)))
            pitch+=auto*clamp(rise-pitch-(fov-9*a.focus)*Math.PI/404,0,.175)*smooth(0,.35,frame)
          }
        }
      }
      if(a.kind==='brachio'){
        // At browsing height the arched neck is often higher than the
        // skull. Reserve room above both, easing back down after the bite.
        // A deliberate vertical look can still inspect the ground.
        const adjust=1-smooth(.051,.41,Math.abs(this.pitch))
        const safe=Math.atan(Math.tan((fov-9*a.focus)*Math.PI/360)*.709)
        let rise=0
        for(const name of ['Neck5','Head','Head_End']){
          point.setFromMatrixPosition(rig.bones.get(name)!.matrixWorld).sub(desired)
          const depth=point.x*Math.sin(yaw)+point.z*Math.cos(yaw)
          const elevation=Math.atan2(point.y+.314*f,Math.max(.63,depth))
          rise=Math.max(rise,elevation-pitch-safe)
        }
        rise=Math.min(rise,.38)*adjust
        const lag=rise>this.neckRise?8.21:2.86
        this.neckRise=Math.max(rise-.048,damp(this.neckRise,rise,lag,dt))
        pitch+=this.neckRise
      }
    }
    if(this.headWeight<=.0001)this.framingHead=false
    // Tip the gaze toward evidence in the mud only while the player
    // is studying it. A deliberate look always wins over this adjustment.
    if(this.reading>.001){
      const offset=point.copy(this.evidence).sub(desired)
      yaw+=clamp(angle(Math.atan2(offset.x,offset.z)-yaw),-.43,.43)*this.reading
      const down=Math.atan2(offset.y,Math.hypot(offset.x,offset.z))
      pitch+=clamp(down-pitch,-1.216,.29)*this.reading*(first?.984:.872)
      fov-=this.reading*(first?12:5.4)
    }
    // At the end of a trail let the eyes come up to the animal itself.
    // Both the hunter and the camera need an open sightline. The springs
    // only change framing, never movement or the rules for switching.
    if((a.kind==='rex'||a.kind==='brachio')&&!w.observer&&!this.reduced){
      const b=a.kind==='rex'?sighting(w,a):undefined
      let horizontal=0,vertical=0
      if(a.branch&&!a.eating){
        const target=a.branch.point
        point.set(target.x,target.y,target.z).sub(desired)
        const off=Math.abs(angle(Math.atan2(target.x-a.x,target.z-a.z)-a.yaw))
        const gain=(1-smooth(.68,1.66,off))*(first?.784:.518)
        horizontal=clamp(angle(Math.atan2(point.x,point.z)-yaw),-.66,.66)*gain
        vertical=clamp(Math.atan2(point.y,Math.hypot(point.x,point.z))-pitch,-.47,.36)*gain
      }else if(b&&!a.fighting&&!a.eating&&!print){
        const x=b.x-a.x,z=b.z-a.z
        const dist=Math.hypot(x,z)
        const off=Math.abs(angle(Math.atan2(x,z)-a.yaw))
        const target=b.at(.24*b.species.skull,b.species.chest)
        if(!w.habitat.blocked(desired,desired.y,target,target.y)){
          point.set(target.x,target.y,target.z).sub(desired)
          const gain=(1-smooth(10.73,12.5,dist))*(1-smooth(1.31,1.49,off))*(1-this.reading)
          horizontal=clamp(angle(Math.atan2(point.x,point.z)-yaw),-.658,.658)*gain
          vertical=clamp(Math.atan2(point.y,Math.hypot(point.x,point.z))-pitch,-.48,.29)*gain
        }
      }
      const auto=a.focus*(1-smooth(.06,.537,Math.abs(this.yaw)))*(1-smooth(.04,.31,Math.abs(this.pitch)))
      yaw+=this.trailYaw.approach(horizontal,5.4,5.4,dt)*auto
      pitch+=this.trailPitch.approach(vertical,5.4,5.4,dt)*auto
    }
    const near=first?Math.min(.052,.085*a.radius):.07
    if(near!==c.near){c.near=near;c.updateProjectionMatrix()}
    fov-=a.focus*(armoured(a)&&!first?0:fishing?4:9)
    this.blendFov=damp(this.blendFov,fov,7.5,dt)
    if(Math.abs(this.blendFov-c.fov)>.018) {c.fov=this.blendFov;c.updateProjectionMatrix()}
    this.roll=damp(this.roll,a.air&&!w.observer&&!this.reduced?a.bank*(first?.126:.165):0,5.24,dt)
    euler.set(pitch,yaw+Math.PI,-this.roll,'YXZ')
    q.setFromEuler(euler)
    if(this.transition>0){
      this.transition=Math.max(0,this.transition-dt)
      const phase=1-this.transition/this.duration
      const atHead=first||this.leaving>=0
      const t=atHead?smooth(.063,.94,phase):smooth(0,1,phase)
      if(this.arc<0) {
        this.turnBy=angle(yaw-this.fromYaw)
        const span=this.start.distanceTo(desired)
        const middle=this.fromYaw+this.turnBy*.5
        const reach=Math.min(9,span*.36)*smooth(.46,2.95,Math.abs(this.turnBy))
        this.bend.set(-Math.sin(middle)*reach,0,-Math.cos(middle)*reach)
        const src=w.animals[this.leaving]
        this.arc=Math.min(span*.081,16)
        if(atHead&&span>.31){
          const height=Math.max(first?a.radius:0,src?.radius??0)
          this.arc=Math.max(this.arc,Math.min(.371+height*1.89,span*.53))
        }
        for(let i=1;i<20;i++) {
          const s=i/20
          point.lerpVectors(this.start,desired,s).addScaledVector(this.bend,Math.sin(s*Math.PI))
          const inv=1/Math.sin(s*Math.PI)
          const base=ground(point.x,point.z)
          const floor=base+Math.min(.606,.12+.098*span)
          const clear=Math.min(5.36,span*.461,this.bodies.headroom(point)*inv)
          this.arc=Math.max(this.arc,Math.min(11.76,(floor-point.y)*inv),clear)
          w.habitat.solid.near(point.x,point.z,2.1,ob=>{
            if((point.x-ob.x)**2+(point.z-ob.z)**2<(ob.r+.35)**2&&ob.height<5)
              this.arc=Math.max(this.arc,Math.min(7,(ob.y+ob.height+.5-point.y)*inv))
          })
        }
      }
      const turnLift=Math.sin(Math.PI*t)
      const lift=atHead?Math.sin(Math.PI*phase)**1.196:turnLift
      c.position.lerpVectors(this.start,desired,t).addScaledVector(this.bend,turnLift)
      if(this.leaving>=0&&phase<.57){
        // The released skull continues moving during a bite or a rush.
        // Leave the moving eye socket vertically before crossing the back.
        const origin=this.rigs.find(r=>r.animal.id===this.leaving)
        if(origin){
          origin.eye(point).sub(this.releaseEye)
          c.position.addScaledVector(point,1-smooth(.097,.57,phase))
        }
      }
      c.position.y+=this.arc*lift
      // Unwrap yaw across ±π. The short arc stays on the same side of both
      // animals even when the recipient changes direction during the blend.
      this.turnBy+=angle(yaw-this.fromYaw-this.turnBy)
      const midPitch=this.fromPitch+(pitch-this.fromPitch)*t
      const down=Math.min(.29,.067*this.arc)*lift
      euler.set(midPitch-down,this.fromYaw+Math.PI+this.turnBy*t,0,'YXZ')
      c.quaternion.setFromEuler(euler)
    }else{
      c.position.copy(desired)
      c.quaternion.copy(q)
    }
    const progress=this.duration?this.transition/this.duration:0
    const omit=progress>.23||w.observer&&!this.follow?-1:a.id
    this.bodies.displace(c.position,omit,progress>.74?this.leaving:-1)
    if(!first||this.transition>.09){
      // Keep the lens out of the trunk volume even when the subject turns
      // midway through a transfer or the free observer runs into a tree.
      const pos=c.position
      w.habitat.solid.near(pos.x,pos.z,4.2,ob=>{
        if(pos.y>ob.y+ob.height+.23||pos.y<ob.y-1)return
        const dx=pos.x-ob.x,dz=pos.z-ob.z,r=ob.r+.27,d=Math.hypot(dx,dz)
        if(d>r)return
        if(ob.y+ob.height-pos.y<.56)pos.y=ob.y+ob.height+.24
        else{
          pos.x=ob.x+(d<.01?1:dx/d)*r
          pos.z=ob.z+(d<.01?0:dz/d)*r
        }
      })
      if(w.observer&&!this.follow&&this.transition<=0)this.free.copy(pos)
    }
    c.position.y=Math.max(c.position.y,ground(c.position.x,c.position.z)+(first?Math.min(.22,.51*a.size*a.species.height):.22))
    this.eyeLive=first
    c.updateMatrixWorld(true)
    if(openingObserver)this.inherit()
  }

  /** Priority goes to what lies nearest the centre of the frame. Reject hidden
   * targets, including the silhouettes blocked by a closer animal. */
  target(w:World):Animal|undefined {
    const cam=this.camera,from=cam.position
    cam.getWorldDirection(forward)
    const v=forward
    const list:{a:Animal;score:number; d:number; size:number; x:number; y:number}[]=[]
    for(const a of w.animals){
      if(!a.alive||(!w.observer&&a.id===w.player))continue
      const p=a.at(a.species.skull*.24,a.species.chest)
      point.set(p.x,p.y,p.z).sub(from)
      const d=point.dot(v)
      if(d<.08||d>112)continue
      const size=Math.max(a.radius*1.45,a.size*a.species.muzzle*.3)
      const radial=Math.sqrt(Math.max(0,point.lengthSq()-d*d))
      if(radial>size+.128*d)continue
      if(w.habitat.blocked(from,from.y,p,p.y)&&w.habitat.blocked(from,from.y,a,a.eye))continue
      const u=point.add(from).project(cam)
      list.push({a,score:Math.max(0,(radial-size*.68)/d)+.041*radial/size+d*.00116,
        d,size,x:u.x*this.camera.aspect,y:u.y})
    }
    list.sort((a,b)=>a.score-b.score)
    const screenScale=1/Math.tan(cam.fov*Math.PI/360)
    const selected=list.find(item=>!list.some(b=>b!==item&&b.d<item.d&&
      Math.hypot(b.x-item.x,b.y-item.y)<(b.size*.64/b.d)*screenScale))
    if(selected)this.reticle.set(selected.x/cam.aspect,selected.y)
    return selected?.a
  }
}
