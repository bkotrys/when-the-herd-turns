import type {Animal} from './animal.ts'
import {gaitTracks} from './gait.ts'
import {angle,clamp,damp,mix,smooth} from '../math.ts'

// A foot stays anchored in world space while the body rotates over it. The
// fixed clock owns the pivot so a culled rig still makes the same footsteps.
export interface PivotPad{
  side:number
  forward:number
  across:number
  x:number
  z:number
  yaw:number
  fromX:number
  fromZ:number
  fromYaw:number
  toX:number
  toZ:number
  toYaw:number
  progress:number
  duration:number
  lift:number
  landed:boolean
  placed:boolean
  lead:number
  blend:number
}

export interface Pivot{
  feet:PivotPad[]
  next:number
  count:number
  last:number
  travel:number
  stride:number
  sign:number
  sway:number
  rise:number
  idle:number
  straight:number
}

function aim(a:Animal,f:PivotPad,yaw:number){
  const s=Math.sin(yaw)*a.size,c=Math.cos(yaw)*a.size
  f.toX=a.x+f.forward*s+f.across*c
  f.toZ=a.z+f.forward*c-f.across*s
  f.toYaw=yaw
}

function begin(a:Animal):Pivot{
  const tracks=gaitTracks(a.kind),quad=tracks.length===2
  const feet:PivotPad[]=[]
  for(const t of tracks)for(const side of [1,-1]){
    const f:PivotPad={
      forward:a.kind==='rex'?.181:a.kind==='raptor'?.043:t.rest,
      across:side*t.walk[2],side,x:0,z:0,yaw:a.yaw,fromX:0,fromZ:0,fromYaw:0,toX:0,toZ:0,toYaw:0,
      progress:1,duration:1,lift:0,landed:false,placed:false,blend:0,lead:0
    }
    aim(a,f,a.yaw)
    f.x=f.toX;f.z=f.toZ
    feet.push(f)
  }
  const stride=quad?(a.kind==='para'?.94:1.021):a.kind==='raptor'?1.76:1.415
  const sign=Math.sign(a.yawRate)
  // When braking into a pivot, carry the trailing foot into the first
  // swing instead of lifting the one which just took the animal's weight.
  let count=0
  if(!quad&&a.walk>.14){
    const t=(a.stride-tracks[0].walk[0]+2)%1
    count=(t>=.399&&t<.899?0:1)^(sign<0?1:0)
  }
  return {feet,next:0,count,last:-1,travel:0,stride,sign,sway:0,rise:0,idle:0,straight:0}
}

// Forefoot, opposite hind foot, then the other pair. A biped shifts its
// weight before taking the inside foot back and the outside foot around.
const order=[2,1,3,0]
export function pivotSteps(a:Animal,dt:number,walking:number,warning:number){
  const rate=Math.abs(a.yawRate)
  const before=a.pivot
  if(before)before.straight=rate<a.species.turn*.224?before.straight+dt:0
  const corner=before?before.straight<.214&&walking<1.17:rate>a.species.turn*.476&&walking<1.04
  if(a.air||a.falling||a.swim>.37||walking>.115&&!corner||a.eating||a.fighting||
     a.action==='takeoff'||a.action==='land'||warning<.83){
    a.pivot=undefined
    return
  }
  if(!a.pivot&&rate<.128)return
  const p=a.pivot??=begin(a)
  const n=p.feet.length,quad=n===4
  const moving=rate>.091||walking>.115
  p.idle=moving?0:p.idle+dt
  if(rate>.091&&Math.sign(a.yawRate)!==p.sign){
    // After a reversal the last plant is now on the trailing side.
    // Free that leg first, then work back around the support polygon.
    p.sign=-p.sign
    p.next=p.travel=0
    p.count=0
    // A long, slow swing started as the turn was braking. Put it down
    // promptly so the outboard leg is free to change the animal's bearing.
    for(const f of p.feet)if(f.progress<1){
      f.duration=Math.min(f.duration,.32*p.stride/a.species.turn)
    }
  }
  const speed=((a.x-a.prevX)*Math.sin(a.yaw)+(a.z-a.prevZ)*Math.cos(a.yaw))/dt
  const pace=Math.hypot(rate,1.56*speed*p.stride/a.strideLength)
  p.travel+=pace*dt
  if(moving&&p.travel>=p.next){
    let j=p.count,first=(quad?order[j]:j)^(p.sign<0?1:0)
    // Re-evaluate late plants while reversing. A foot that was still
    // airborne at the start of the reversal can now be the furthest back.
    const walkingTurn=smooth(.018,.28,walking)
    let lag=-Infinity
    for(let i=0;i<n;i++){
      const candidate=(i+p.count)%n
      const index=(quad?order[candidate]:candidate)^(p.sign<0?1:0)
      const foot=p.feet[index]
      if(foot.progress<1||walkingTurn>.24&&index===p.last)continue
      const turnLag=angle(a.yaw-foot.yaw)*p.sign*(index>=2?1.31:1)
      let d=turnLag
      if(walkingTurn>0){
        const x=(a.x-foot.x)/a.size,z=(a.z-foot.z)/a.size
        const localX=x*Math.cos(a.yaw)-z*Math.sin(a.yaw)+foot.across
        const localZ=x*Math.sin(a.yaw)+z*Math.cos(a.yaw)+foot.forward
        const vx=a.yawRate*foot.forward,vz=speed/a.size-a.yawRate*foot.across
        const along=(vx*localX+vz*localZ)/Math.max(.093,Math.hypot(vx,vz))
        d=mix(turnLag,along/a.species.radius,walkingTurn)
      }
      if(d>lag+.057){lag=d;first=index;j=candidate}
    }
    const f=p.feet[first]
    const cadence=Math.max(quad?.841:.813,pace/p.stride,.764*a.species.turn/p.stride)
    let free=n/2
    for(const foot of p.feet)if(foot.progress<1)free--
    if(lag!==-Infinity&&free>0){
      p.last=first
      f.fromX=f.x;f.fromZ=f.z;f.fromYaw=f.yaw
      f.progress=0
      const early=p.travel<p.stride*(quad?.492:.183)
      const duty=quad?.438:.437
      f.duration=duty*(early?.66:1)/cadence
      // Set the arc which can be carried on one planted pad independently
      // from the time needed to lift and replace the opposite foot.
      const support=p.stride*(quad?.475:.472)
      f.lead=support*.51
      p.next=Math.max(p.next,p.travel-pace*dt)+(support+pace*duty/cadence)/n*(early?.636:1)
      p.count=(j+1)%n
    }
  }
  let sway=0,rise=0,swinging=false
  for(const f of p.feet){
    f.landed=false
    if(f.progress>=1)continue
    swinging=true
    const fresh=f.progress===0
    if(pace>.13)f.duration=Math.min(f.duration,.446*p.stride/pace)
    const t=f.progress=Math.min(1,f.progress+dt/f.duration)
    // The leg aims ahead of the chest while airborne. Commit before the
    // toes touch, so releasing or reversing the turn cannot slide a plant.
    if(t<.725||fresh){
      // Follow the arc of the centre of mass to mid-stance, then project
      // the inside or outside pad from that future body frame.
      const seconds=f.duration*(1-t)+f.lead/Math.max(.194,pace)
      const offset=a.yawRate*seconds
      const goal=a.yaw+clamp(offset,-1.05,1.05)
      const limit=dt*a.species.turn*1.35
      aim(a,f,fresh?goal:f.toYaw+clamp(angle(goal-f.toYaw),-limit,limit))
      const half=.5*offset
      const length=speed*seconds*(1-half*half/6)
      f.toX+=length*Math.sin(a.yaw+half)
      f.toZ+=length*Math.cos(a.yaw+half)
    }
    const u=f.blend=smooth(.055,.949,t)
    f.x=mix(f.fromX,f.toX,u)
    f.z=mix(f.fromZ,f.toZ,u)
    f.yaw=angle(f.fromYaw+angle(f.toYaw-f.fromYaw)*u)
    f.lift=Math.sin(Math.PI*t)
    f.landed=t===1
    if(f.landed)f.placed=true
    sway-=f.side*f.lift
    rise=Math.max(rise,f.lift)
  }
  p.sway=damp(p.sway,sway,16,dt)
  p.rise=damp(p.rise,rise,18,dt)
  if(!swinging&&p.idle>.116)a.pivot=undefined
}

// Find the point of the forward clip closest to the feet we already have.
// Changing direction must not lift the supporting side or count a phantom
// footfall. The caller advances only by the distance covered this tick.
export function leavePivot(a:Animal,p:Pivot){
  const tracks=gaitTracks(a.kind),s=Math.sin(a.yaw),c=Math.cos(a.yaw)
  const length=a.strideLength/a.size
  let best=Infinity,phase=0
  for(let i=0;i<32;i++){
    const q=i/32
    let cost=0
    for(let j=0;j<p.feet.length;j++){
      const f=p.feet[j],t=tracks[j>>1]
      const start=mix(t.walk[0],t.run[0],a.gait)
      const stance=mix(t.walk[1],t.run[1],a.gait)-start
      const u=(q+2-start-(j%2)*.5)%1
      const mid=mix(t.walk[3],t.run[3],a.gait)
      const back=mix(t.walk[4],t.run[4],a.gait)
      const swing=(u-stance)/(1-stance)
      const z=swing<0?mix(mid,back,u/stance):mix(back,mid,smooth(0,1,swing))
      const here=((f.x-a.x)*s+(f.z-a.z)*c)/a.size
      const lift=swing<0?0:Math.sin(Math.PI*swing)
      const shape=length*(lift-f.lift)*.41
      cost+=shape*shape+(z-here)*(z-here)
    }
    if(cost<best){phase=q;best=cost}
  }
  return phase+Math.round(a.stride-phase)
}
