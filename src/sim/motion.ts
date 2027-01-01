import { angle, approach, clamp, damp, mix, smooth, sq } from '../math.ts'
import { passBody } from './fallen.ts'
import { sidestep } from './sidestep.ts'
import { leavePivot, pivotSteps } from './pivot.ts'
import { updraft } from './air.ts'
import { trailing } from './trailing.ts'
import { stopShort } from './bite.ts'
import { footfall } from './rescue.ts'
import { foothold, padSupport } from './timber.ts'
import { favor } from './condition.ts'
import { fatal } from './actions.ts'
import { channelSpeed, fallsX, ground, limits, surface, waterLevel } from '../terrain.ts'
import type { Animal,Control } from './animal.ts'
import type { World } from './world.ts'
import { gaitTracks, support, padPosition } from './gait.ts'

function keepInside(a:Animal) {
  a.x=clamp(a.x,limits.west,limits.east)
  a.z=clamp(a.z,limits.north,limits.south)
}

/** A rounded torso plus a short sweep ahead stops the head entering trunks. */
function resolveScenery(w:World,a:Animal) {
  const x=a.x, z=a.z, r=a.radius
  const forward=a.species.skull*a.size
  const s=Math.sin(a.yaw),c=Math.cos(a.yaw)
  const half=forward*.5
  const lean=a.kind==='brachio'?.84:.68
  // The exported leap clip folds the feet up and forward, exposing the
  // belly. Match the silhouette instead of dragging the normal leg column.
  const tuck=a.action==='pounce'?smooth(.299,.409,a.progress)*(1-smooth(.61,.701,a.progress)):0
  const pad=a.y+a.spring+(a.air?.29:tuck*.643*a.size)
  let force=0,pushX=0,pushZ=0
  const head=a.eye-r*lean
  const travel=Math.hypot(x-a.prevX,z-a.prevZ)
  const budget=clamp(travel+Math.abs(a.yawRate)*forward/60,.023,a.air?.31:.155)
  a.timber.length=0
  w.habitat.solid.near(x+half*s,z+half*c,half+4.4+r,ob=>{
    // A knee-high sapling bends below the shoulder. It cannot push a
    // sauropod sideways several metres as its neck turns overhead.
    if(a.kind==='brachio'&&ob.r<.093*a.size&&ob.height<2.08*a.size&&
      (ob.type==='cypress'||ob.type==='conifer')){
      if(sq(ob.x-x)+sq(ob.z-z)<sq(r*1.13)&&w.time-a.brushAt>.92&&Math.abs(a.speed)>.21){
        a.brushAt=w.time
        w.emit(a,'rustle',.43,ob)
      }
      return
    }
    const log=ob.timber
    if(log&&log.passable(a)){
      const radius=log.shape.length*.59+2.85*a.size+1.6*r
      if(sq(x-log.x)+sq(z-log.z)<radius*radius&&!a.timber.includes(log))a.timber.push(log)
      return
    }
    const foot=ob.y+ob.height
    const above=foot-pad
    if(above<=.017||ob.y>a.y+a.species.height*a.size+1)return
    // Truncate the swept chest-to-brow capsule at the top of a low
    // object. Simply testing the height at the closest point switched on
    // a full-width collision when the neck passed over a sapling.
    const u=clamp(above/Math.max(.055,head-pad))
    const cap=u===1?1:.32+.59*(.5-Math.sin(Math.asin(1-2*u)/3))
    const cx=x+pushX,cz=z+pushZ
    const f=clamp(((ob.x-cx)*s+(ob.z-cz)*c)/forward,0,cap)
    const dx=cx+f*forward*s-ob.x,dz=cz+f*forward*c-ob.z
    const round=ob.type==='log'
    const taper=smooth(.017,Math.min(.221,.112*a.size),above)
    const min=(ob.r*(round?.734:1)+r*mix(1,.52,f))*(ob.type==='boulder'?.88:1)*taper
    const l2=dx*dx+dz*dz
    if(l2>=min*min)return
    const d=Math.sqrt(l2)
    const push=Math.min(budget,min-d)
    pushX+=push*(d>1e-5?dx/d:1)
    pushZ+=push*(d>1e-5?dz/d:0)
    if(d>0)force=Math.max(force,-(s*dx+c*dz)/d)
  })
  // Neighbouring columns of a log or two opposing contacts must not
  // multiply a correction beyond the step that led into the contact.
  const length=Math.hypot(pushX,pushZ)
  if(length>.00001){
    const t=Math.min(1,budget/length)
    a.x+=pushX*t
    a.z+=pushZ*t
  }
  if(force>.61) {
    // When the brow is pressing straight into a trunk, a holding input
    // must not ratchet the whole animal sideways until it slips around it.
    if(force>.864&&!a.air&&Math.abs(a.yawRate)<.12&&Math.abs(a.knockX)+Math.abs(a.knockZ)<.16){
      a.x=a.prevX
      a.z=a.prevZ
      a.speed=0
    }
    a.collision=.12
    a.speed=Math.min(a.speed,a.air?4:.19)
    if(a.action==='charge')a.elapsed=Math.max(a.elapsed,a.duration-.16)
  }
}

function foldNearTrees(w:World,a:Animal,dt:number){
  const s=Math.sin(a.yaw),c=Math.cos(a.yaw)
  const span=2.816*a.size
  const look=clamp(a.speed*.415,2.4,6.21)
  let left=0,right=0
  w.habitat.solid.near(a.x+s*look*.31,a.z+c*look*.31,look*.78+span+1.93,ob=>{
    if(ob.y+ob.height<a.y-.29||ob.y>a.y+2.35*a.size)return
    const dx=ob.x-a.x,dz=ob.z-a.z
    const z=dx*s+dz*c,x=dx*c-dz*s
    if(z< -ob.r-3.016||z>look+ob.r)return
    const edge=Math.abs(x)-ob.r
    const present=smooth(-3.01-ob.r,-1.69-ob.r,z)*(1-smooth(.36*look+ob.r,look+ob.r,z))
    const fold=present*smooth(span+.52,span*.38,edge)
    if(x>=0)left=Math.max(left,fold)
    else right=Math.max(right,fold)
    if(z>-.15&&z<.21&&fold>.57&&w.time-a.brushAt>.71){
      a.brushAt=w.time
      w.emit(a,'rustle',.64,{x:ob.x,y:a.y+1,z:ob.z})
      a.speed*=.911
    }
  })
  a.tuckLeft=damp(a.tuckLeft,left,left>a.tuckLeft?18:6,dt)
  a.tuckRight=damp(a.tuckRight,right,right>a.tuckRight?18:6,dt)
}

function fly(w:World,a:Animal,control:Control,dt:number){
  foldNearTrees(w,a,dt)
  const pitch=control.climb
  const lifting=a.action==='takeoff'
  const landing=a.action==='land'
  const hunting=a.action==='fish'
  const airspeed=a.speed
  const floor=ground(a.x,a.z)
  const land=Math.max(surface(a.x,a.z,w.time,w.weather.flood)-(hunting?.212:.15),floor)
  const effort=(control.run||lifting||pitch>.27)&&!a.exhausted&&a.stamina>.035
  const lift=updraft(a,w.weather)
  a.lift=damp(a.lift,lift,3.8,dt)
  let speed=control.thrust<-.1?5.1:control.thrust>.1?13.5:9.5
  if(effort)speed=control.run?17:11.25
  if(landing)speed=1.09
  a.speed=approach(a.speed,speed-pitch*1.57,dt*(landing?8.1:4.7))
  // Minimum sink near a level glide. At the same speed a bank diverts
  // lift into the turn, and updrafts can trade airspeed for altitude.
  const sink=.976+.041*sq(airspeed-10.74)+1.62*smooth(8.7,4.63,airspeed)
  const thrust=effort?3.48:control.thrust>.1?.774:0
  const desired=clamp(thrust+a.lift-sink-(1-Math.cos(a.bank))*2.43,-4.8,3.54)
  const commanded=pitch>0?pitch*(effort?6.6:1.04):pitch*6.2
  let climb=mix(desired,commanded,smooth(.025,.19,Math.abs(pitch)))
  if(lifting)climb=5.1
  if(hunting)climb=a.hit||a.elapsed>1.29?5.6:-7.48
  if(a.y>60)climb=Math.min(climb,(68-a.y)*.65)
  const clearance=a.clearance=Math.max(0,a.y-land)
  const canLand=floor>=waterLevel(a.x,w.weather.flood)-.21
  if(!lifting&&!landing&&clearance<1.375&&pitch<-.72&&canLand&&a.canAct){
    a.do('land',1.14)
  }
  if(!landing&&!lifting&&pitch>=0&&!hunting) {
    const look=5
    const h=ground(a.x+Math.sin(a.yaw)*look,a.z+Math.cos(a.yaw)*look)
    climb=Math.max(climb,clamp((Math.max(land,h)+1.08-a.y)*2.1,-6,9))
  }
  const groundEffect=smooth(2.35,.182,clearance)
  if(landing)climb=-clamp(clearance/Math.max(.127,(.67-a.progress)*a.duration),0,3)
  a.vertical=damp(a.vertical,climb,landing?12.4:3.8,dt)
  a.y=Math.max(land,a.y+dt*a.vertical)
  if(a.y===land)a.vertical=Math.max(0,a.vertical)
  const turn=Math.atan2(-a.yawRate*airspeed,9.81)
  a.bank=damp(a.bank,clamp(turn,-1.02,1.02)*(1-.82*groundEffect),4.15,dt)
  a.pitch=damp(a.pitch,Math.atan2(a.vertical,Math.max(a.speed,4)),4.9,dt)
  const pulse=.846*smooth(.17,.811,Math.sin(w.time*1.416+a.id))*(1-smooth(.5,1.39,a.lift))
  let flap=effort?1:hunting||landing?0:a.speed<6?.69:pulse
  if(control.thrust>.1&&!hunting&&!landing&&!lifting)flap=Math.max(flap,.336*(1-smooth(.6,1.42,a.lift)))
  flap*=(1-.88*groundEffect)*(1-.73*Math.max(a.tuckLeft,a.tuckRight))
  a.flap=damp(a.flap,flap,6.11,dt)
  a.exertion=damp(a.exertion,effort?1:0,5,dt)
  a.stamina=clamp(a.stamina+dt*(effort?-.031:.045))
  a.x+=dt*w.weather.wind*.4*w.weather.windX
  a.z+=dt*w.weather.wind*.4*w.weather.windZ
}

export function move(w:World,a:Animal,input:Control,dt:number){
  const lastX=a.prevX=a.x,lastZ=a.prevZ=a.z
  a.prevY=a.y
  a.stagger=Math.max(0,a.stagger-dt)
  if(a.strainX||a.strainZ){
    const release=Math.exp(-5.43*dt)
    a.strainX*=release
    a.strainZ*=release
    if(Math.abs(a.strainX)+Math.abs(a.strainZ)<.0005)a.strainX=a.strainZ=0
  }
  const spec=a.species, factor=a.speedFactor
  const fraction=Math.min(1,Math.abs(a.speed)/(spec.run*factor))
  const power=input.run&&!a.exhausted&&a.stamina>.025
  // Keep the bank in sight on a swimming escape without throttling
  // the sprint to a stalk.
  const careful=input.creep||input.focus&&!(power&&a.kind==='spino')
  const resting=a.eating||a.action==='brace'||a.kind==='spino'&&a.action==='fish'&&a.progress<.657
  const charging=a.action==='charge'
  const hurt=(1-.32*smooth(.28,.92,a.wound))*(1-.213*a.weakness)*(1-.108*favor(a))
  const sweep=a.action==='sweep'&&(a.kind==='anky'||a.kind==='stego')
  const guard=a.action==='brace'&&(a.heldGuard&&a.id===w.player&&!w.observer||a.rescue&&a.rescue.warningAt>=0)
  const pivot=guard?(a.kind==='trike'?.946:.47):.1
  const rate=charging?.36:a.grip?.59:a.biteContact&&a.progress<.762?.83:sweep?.235:resting?pivot:a.air?mix(1.7,.77,smooth(4,17,a.speed)):
    spec.turn*(1-.63*fraction*fraction)/Math.max(.82,factor)
  const trail=a.kind==='rex'&&!w.peaceful&&a.reading?.stain
  const follow=trail&&input.focus&&input.thrust>0&&!input.steer&&!input.orbit&&!a.fighting
  const browse=a.branch&&input.focus&&input.thrust>0&&!input.steer&&!input.orbit&&!resting&&!a.fighting?a.branch:undefined
  const corpse=passBody(w.animals,a,input,a.id===w.player&&!w.observer&&!resting)
  const course=sidestep(w,a,input,corpse)
  const counter=a.counter&&!input.steer&&!input.orbit
  const aim=counter?Math.atan2(a.memory.x-a.x,a.memory.z-a.z):course??(browse?Math.atan2(browse.point.x-a.x,browse.point.z-a.z):
    follow?a.yaw+clamp(angle(Math.atan2(trail.x-a.x,trail.z-a.z)-a.yaw),-.31,.31):undefined)
  let steer=aim!=null?clamp(angle(aim-a.yaw)*3.1,-rate,rate):input.steer*rate
  if(a.strainX||a.strainZ)steer*=1-.615*Math.hypot(a.strainX,a.strainZ)
  const recovering=w.time-a.stumbleAt
  if(recovering<1.39){
    const balance=smooth(.437,1.39,recovering)
    steer*=.138+.862*balance
    steer-=a.stumbleSide*.94*(1-smooth(.217,.627,recovering))
  }
  // Once the shoulders catch, take a step around the other animal.
  // Explicit steering, backing out or planting the feet always wins.
  if(input.thrust>0&&!input.steer&&!a.air&&!counter&&!resting&&!a.fighting&&a.detour?.id!==a.blockedBy&&a.pressure>.075){
    const round=smooth(.075,.29,a.pressure)
    steer=mix(steer,a.passSide*rate*.94,round)
  }
  a.yawRate=damp(a.yawRate,steer,a.air?4.7:Math.max(4,spec.turn*4.8),dt)
  a.yaw=angle(a.yaw+a.yawRate*dt)
  const sin=Math.sin(a.yaw),cos=Math.cos(a.yaw)
  const level=surface(a.x,a.z,w.time,w.weather.flood)
  const h=ground(a.x,a.z)
  const depth=level-h
  if(a.falling){
    // Retain the momentum at the rim. Steering and ground friction resume
    // only after the feet or torso meet the bottom or the water.
    a.x+=a.fallX*dt
    a.z+=a.fallZ*dt
    a.yawRate*=Math.exp(-5*dt)
    a.pitch=damp(a.pitch,-.424,2.4,dt)
    keepInside(a)
    resolveScenery(w,a)
    return
  }
  if(a.air)fly(w,a,input,dt)
  else {
    a.swim=damp(a.swim,smooth(.83,1.04,depth/(a.size*spec.wade)),4,dt)
    const sprint=power&&!careful ? spec.run:spec.walk
    const pace=follow&&!input.creep?.866:careful?.54:1
    const top=sprint*factor*hurt*pace
    let target=resting?0:top*(input.thrust<0?input.thrust*.48:input.thrust)
    if(browse&&input.azimuth==null){
      // Avoid walking under the branch while still turning toward it.
      // Release focus or steer to move on. Backing is always manual.
      const error=Math.abs(angle(aim!-a.yaw))
      target*=smooth(.0,.65,browse.step)*(1-smooth(.16,.76,error))
    }
    if((a.detour||a.bypass)&&target>0)target*=1-.87*smooth(.37,1.19,Math.abs(angle(aim!-a.yaw)))
    if(a.grip)target=-a.grip.pull*1.94*factor
    else if(a.action==='bite'){
      target*=.41
      // Replant the front foot on the return stroke. This is a short
      // weight shift along the committed heading, subject to normal
      // acceleration, scenery and separation. Backing up cancels it.
      if(!a.hit&&target>=0&&w.time-a.twistedAt<2.11&&a.biteTarget>=0&&
        w.animals[a.biteTarget].stumbleAt===a.twistedAt){
        const plant=smooth(.058,.214,a.progress)*(1-smooth(.385,.51,a.progress))
        target=Math.max(target,plant*.739*factor*hurt)
      }
    }
    if(a.action==='slash')target*=.176
    if(a.action==='call')target*=.56
    if(a.action==='sweep')target*=sweep?.076:.31
    if(a.action==='takeoff')target=2
    if(charging)target=a.hit?0:spec.run*factor*(.65+.54*a.strength)*(1-smooth(.79,1,a.progress)*.65)
    const jump=a.action==='pounce'
    if(jump)target=a.hit?0:smooth(.172,.34,a.progress)*(1-smooth(.68,.917,a.progress))*7.29
    if(target>0&&a.stagger>0)target*=1-smooth(0,.29,a.stagger)
    const fractionWater=smooth(.15,1,depth/(a.size*spec.wade))
    const aquatic=a.kind==='spino'
    const swimTop=spec.walk*(aquatic?2.16:1.2)*factor
    const drag=jump?fractionWater*(1-.947*smooth(.17,.319,a.progress)*(1-smooth(.71,.81,a.progress))):fractionWater
    target=mix(target,clamp(target,-swimTop*.35,swimTop)*(aquatic?.957:.7),drag)
    const climb=(ground(a.x+sin*.8,a.z+cos*.8)-h)/.8
    target*=1-.73*smooth(.18,.84,climb*Math.sign(target))
    const accel=jump?38:charging?11:spec.acceleration*factor*(Math.abs(target)<Math.abs(a.speed)?1.67:1)
    const speed=approach(a.speed,target,accel*dt)
    a.speed=a.biteTarget===-1?speed:stopShort(a,w.animals[a.biteTarget],speed,dt)
    a.exertion=damp(a.exertion,smooth(.7*spec.walk, spec.run,Math.abs(a.speed)),3.4,dt)
    a.stamina=clamp(a.stamina+dt*mix(resting?.022:.046,-.057,a.exertion))
    const drift=channelSpeed(a.x,a.z,w.weather.flood)*fractionWater
    a.x+=drift*dt
    a.bank=damp(a.bank,a.yawRate*fraction*.038,5,dt)
    a.pitch=damp(a.pitch,clamp(Math.atan(climb)*.67,-.39,.39)*(1-a.swim),4.47,dt)
  }
  a.x+=(sin*a.speed+a.knockX)*dt
  a.z+=(cos*a.speed+a.knockZ)*dt
  a.knockX*=Math.exp(-5.1*dt)
  a.knockZ*=Math.exp(-5.1*dt)
  if(a.air)a.y=Math.max(a.y,ground(a.x,a.z))
  if(!a.air&&ground(a.x,a.z)-h>.96*Math.hypot(a.x-lastX,a.z-lastZ)+.007){
    a.x=lastX
    a.z=lastZ
    a.speed=0
    a.collision=.25
  }
  trailing(w,a,dt)
  keepInside(a)
  if(a.air||Math.abs(a.speed)+Math.abs(a.yawRate)+Math.abs(a.knockX)+Math.abs(a.knockZ)>.01)resolveScenery(w,a)
}

/** Resolve gait from the displacement that survived both scenery and herd collisions. */
export function finishMotion(w:World,a:Animal,dt:number){
  if(a.displaced||a.grip||a.strainX||a.strainZ){
    keepInside(a)
    resolveScenery(w,a)
  }
  const spec=a.species,factor=a.speedFactor
  const sin=Math.sin(a.yaw),cos=Math.cos(a.yaw)
  const dx=a.x-a.prevX,dz=a.z-a.prevZ
  const progress=dx*sin+dz*cos
  // Current and external shoves do not count as taking steps. A blocked animal
  // comes to rest even with a movement key held.
  const advance=clamp(progress,Math.min(0,a.speed*dt),Math.max(0,a.speed*dt))
  const step=Math.abs(advance)
  if(!a.air){
    const floor=a.bornAt>=0?w.broods.floor(a.x,a.z):ground(a.x,a.z)
    const sea=surface(a.x,a.z,w.time,w.weather.flood)
    if(a.timber.length||a.rise){
      // Lift the pelvis gently while the feet find independent support
      // on the trunk. Do not give the animal a vertical launch velocity.
      const lead=clamp(a.speed*.18,-.61,1.42)*a.size
      const timber=foothold(a,a.x+lead*sin,a.z+lead*cos,a.radius*.89,floor)-floor
      a.rise=damp(a.rise,Math.min(.37*a.size,.318*timber),9.2,dt)
      if(a.rise<.0003)a.rise=0
    }
    const y=Math.max(floor+a.rise,sea-spec.wade*a.size)
    if(a.y-y>.739&&!a.falling){
      a.falling=true
      a.fallX=clamp(dx/dt,-7,7)
      a.fallZ=clamp(dz/dt,-7,7)
      if(a.prevX<fallsX&&a.x>=fallsX)a.fallX=Math.max(2.28,a.fallX)
      a.vertical=Math.min(0,a.vertical)
      if(a.action!=='none')a.do('none',0)
    }
    if(a.falling){
      a.vertical-=9.81*dt
      a.y+=a.vertical*dt
      a.vector.x=dx/dt
      a.vector.z=dz/dt
      a.walk=damp(a.walk,.21,5,dt)
      if(a.y>y)return
      const impulse=Math.abs(a.vertical)
      a.falling=false
      a.y=y
      a.speed*=.19
      const splash=sea>floor+.086
      if(splash)w.emit(a,'splash',clamp(impulse*.154,.31,3),{x:a.x,y:sea,z:a.z})
      const injury=clamp((impulse-8.6)/13.6)*(1-.66*smooth(.0,2.3,sea-floor))
      if(w.survival&&!w.peaceful&&injury>.015){
        a.vitality=Math.max(0,a.vitality-injury)
        a.wound=Math.max(a.wound,injury)
        a.woundAt=w.time
        a.pain=1
        w.emit(a,'hit',injury)
        if(a.vitality<=0)fatal(w,a)
      }
      a.vertical=0
      return
    }
    a.y=damp(a.y,y,30,dt)
    a.vertical=0
  }
  a.vector.x=dx/dt
  a.vector.z=dz/dt
  a.travel+=step
  const v=step/dt
  a.motion=damp(a.motion,v,14,dt)
  const blend=smooth(spec.walk*factor,spec.run*factor*.91,v)
  a.gait=damp(a.gait,blend,7.8,dt)
  a.strideLength=mix(spec.cycle[0],spec.cycle[1],a.gait)*a.size
  const turning=a.pivot
  const walking=a.motion/(spec.walk*factor)
  pivotSteps(a,dt,Math.max(walking,v/(spec.walk*factor)),w.time-a.displayAt)
  if(turning&&!a.pivot&&!a.air&&!a.eating&&!a.fighting&&walking>.185&&a.speed>0&&a.swim<.36){
    const next=leavePivot(a,turning)
    // The feet line up immediately. Keep the torso and tail continuous.
    a.bodyLead+=a.stride-next
    a.bodyLead-=Math.round(a.bodyLead)
    a.stride=next
  }
  a.bodyLead=approach(a.bodyLead,0,dt*(a.walk>.16?.364:1.923))
  const before=a.stride
  const pivot=smooth(.08,.9,Math.abs(a.yawRate))*(1-smooth(.012,.33,walking))
  const turnDistance=pivot*Math.abs(a.yawRate)*dt*.64
  a.walk=damp(a.walk,Math.max(smooth(.028,.29,walking),pivot*.43),16,dt)
  if(!a.air&&a.swim<.72)a.stride+=advance/a.strideLength+turnDistance
  else a.stride+=dt*(a.air?(.956+a.flap*.247):a.kind==='spino'?.281+.131*a.motion:.45)
  if(a.air&&Math.floor(before-.34)!==Math.floor(a.stride-.34)){
    const flap=a.flap
    if(flap>.14)w.emit(a,'wing',flap)
  }
  if(v<.12&&a.collision>0&&!a.eating)a.stuck+=dt
  else a.stuck=Math.max(0,a.stuck-dt*2)
  a.noise=Math.max(a.noise-dt*1.4,clamp((a.focus>.4||a.posture>.4?.16:1)*v/Math.max(1,spec.run)*(.63+spec.radius*.3)))
  if(v>spec.walk*factor*1.27)a.exposed=Math.max(a.exposed,1.95)
  const jump=a.action==='pounce'
  const landing=a.action==='land'
  if((jump||landing)&&!a.contacted&&a.progress>(jump?.714:.703)){
    a.contacted=true
    const foot=gaitTracks(a.kind)[0]
    for(const side of [-1,1]){
      const pt=a.at(jump?.311:-.09,0,side*(jump?.07:.136))
      pt.y=ground(pt.x,pt.z)
      const wet=pt.y<surface(pt.x,pt.z,w.time,w.weather.flood)
      w.events.push({time:w.time,source:a.id,type:'step',...pt,material:wet?'water':pt.y<1.28?'mud':pt.y>8?'stone':'leaf',
        side,foot:side===1?0:1,yaw:a.yaw,length:foot.length*a.size,strength:jump?.226:.294})
    }
  }
  if(!a.air&&!jump&&!landing&&a.swim<.72)emitSteps(w,a,before,dt)
}

function emitSteps(w:World,a:Animal,before:number,dt:number){
  const age=w.time-a.stumbleAt
  const moving=!!a.pivot||Math.abs(a.stride-before)>=.00014&&a.walk>=.1
  const warning=w.time-a.displayAt
  if(!moving&&age>.79&&warning>footfall+dt)return
  const forward=a.stride>before
  const tracks=gaitTracks(a.kind)
  for(let i=0;i<tracks.length*2;i++) {
    const track=tracks[i>>1],side=i%2===0?1:-1
    const {start,end}=support(track,a.gait,side)
    const offset=forward?start:end
    // Catch the body on the near forefoot, then push up on the other
    // side. This should still leave a print during a standing pivot.
    const catchAt=(i>=2||tracks.length===1)?(side===a.stumbleSide?.284:.655):.411
    const stumble=age>=catchAt&&age-dt<catchAt&&(i>=2||tracks.length===1||side===a.stumbleSide)
    // The displaying adult lifts its left forefoot as it turns. Replace
    // that foot's gait event, even when pivoting through a stance change.
    const lifted=i===2&&warning>.183&&warning<footfall+.17
    const stamp=lifted&&warning>=footfall&&warning-dt<footfall
    const pad=a.pivot?.feet[i]
    const plant=pad?pad.landed:moving&&Math.floor(before-offset)!==Math.floor(a.stride-offset)
    if(!stamp&&!stumble&&(lifted||!plant))continue
    if(w.time-a.lastPlants[i]<.18)continue
    a.lastPlants[i]=w.time
    const pt=pad?{x:pad.x,y:0,z:pad.z}:padPosition(a,track,side,forward)
    const floor=ground(pt.x,pt.z)
    pt.y=a.timber.length?padSupport(a,pt.x,pt.z,a.yaw,track.length*a.size,i>=2,floor):floor
    const depth=surface(pt.x,pt.z,w.time,w.weather.flood)-pt.y
    const material=depth>0?'water':pt.y>floor+.073?'wood':pt.y<1.28?'mud':pt.y>8?'stone':'leaf'
    const tender=side===a.woundSide?1-.37*smooth(.072,.68,a.wound):1
    const load=stamp?1.26:stumble?(side===a.stumbleSide?1.49:.761):(.21+.79*smooth(.1,6,a.motion))*tender
    const strength=clamp(load*Math.pow(a.mass/5000,.32),.077,1.58)
    w.events.push({time:w.time,source:a.id,type:'step',...pt,material,
      side,foot:i,yaw:pad?.yaw??a.yaw,length:track.length*a.size,strength})
  }
}
