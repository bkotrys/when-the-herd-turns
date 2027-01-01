import {restIncline,restDepth} from './fallen.ts'
import flanks from './flanks.json' with {type:'json'}
import type { World } from './world.ts'
import type { Food } from './habitat.ts'
import type { Animal, Aim } from './animal.ts'
import { angle, bearing, clamp, distance, mix, smooth } from '../math.ts'
import { ground, surface, waterLevel } from '../terrain.ts'

export function compatible(a:Animal,f:Food) {
  if(f.type==='egg')return f.amount>=1&&a.kind==='raptor'&&a.kind!==f.nest?.kind
  // A tiny catch under planted talons is below the bite of a large scavenger.
  if(f.type==='carrion'&&f.source< -1&&a.kind!=='raptor')return false
  return f.amount>=1 && (a.species.diet==='meat'?f.type==='carrion':a.species.diet===f.type)
}

const dist3=(a:Aim,b:Aim)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)

// Measure from the base of the neck as well as the mouth. A crown
// directly overhead can be too close for a long neck to fold under.
function reachesCrown(a:Animal,f:Food,x:number,y:number,z:number,yaw:number){
  const s=Math.sin(yaw),c=Math.cos(yaw)
  const dx=(f.x-x)/a.size,dz=(f.z-z)/a.size,dy=(f.y-y)/a.size
  const forward=s*dx+c*dz,side=c*dx-s*dz
  const reach=Math.hypot(forward-2.84,side,dy-6.53)
  return reach<=6.91&&reach>=4.06&&dy>=4.94&&Math.abs(Math.atan2(side,forward))<=.49&&
    Math.hypot(forward-a.species.feedReach,side)<=2.8
}

/** When the player holds focus, look for a visible, edible branch and
 * a reachable stance along that bearing. A tree trunk is not a meal.
 * The player still chooses how to turn and when to step or bite. */
export function findBranch(w:World,a:Animal){
  if(a.kind!=='brachio'||a.eating||a.fighting)return
  let choice:Animal['branch'],best=Infinity
  w.habitat.forage.near(a.x,a.z,28,f=>{
    if(f.type!=='crown'||!compatible(a,f))return
    const d=distance(a,f)
    if(d>28||d<1||w.habitat.blocked(a,a.eye,f,f.y+.24))return
    const yaw=bearing(a,f)
    if(reachesCrown(a,f,a.x,a.y,a.z,a.yaw)){
      const score=-3+Math.abs(angle(yaw-a.yaw))
      if(score<best){
        best=score
        choice={id:f.id,step:0,point:f}
      }
      return
    }
    const turn=Math.abs(angle(yaw-a.yaw))
    const bias=turn*3.47-(a.branch?.id===f.id?2.36:0)
    if(bias>best)return
    for(const range of [d/a.size,7.23,7.86,8.48,6.65,5.83,9.12,5.03]){
      const step=d-range*a.size
      const score=bias+Math.abs(step)*(step<0?1.67:1)+.227*Math.abs(range-7.5)
      if(score>=best)continue
      const x=a.x+step*Math.sin(yaw),z=a.z+step*Math.cos(yaw)
      const y=ground(x,z)
      if(!reachesCrown(a,f,x,y,z,yaw))continue
      const stance={x,z}
      if(w.habitat.blocked(stance,y+(a.eye-a.y),f,f.y+.24)||
        w.habitat.blocked(a,a.y+a.radius*1.25,stance,y+a.radius*1.25,a.radius*.67))continue
      best=score
      choice={id:f.id,step,point:f}
    }
  })
  return choice
}

// tools/art/flanks.mjs samples cross sections of each resting body.
// Fit those points to the same slope used by the visible pose. Food
// selection still works when neither animal is being rendered.
function exposed(a:Animal,b:Animal,p:Aim,target:Aim){
  const small=a.kind==='raptor'
  const section=flanks[b.kind]
  const s=Math.sin(b.yaw),c=Math.cos(b.yaw)
  const u=Math.sin(a.yaw),v=Math.cos(a.yaw)
  const scale=b.size*.01,inv=1/a.size
  const tilt=restIncline(b,ground)
  const cr=Math.cos(tilt.roll),sr=Math.sin(tilt.roll)
  const cp=Math.cos(tilt.pitch),sp=Math.sin(tilt.pitch)
  const base=restDepth[b.kind]*b.size
  // On an uphill approach the tilted trunk carries the shoulders
  // back over the hind feet. Keep enough reach for the final tug.
  const recoil=Math.max(0,Math.sin(a.pitch))*a.species.chest
  const reach=a.species.feedReach
  let best=Infinity,choice:Aim|undefined
  for(let i=0;i<section.length;i+=3){
    const X=section[i]*scale,Y=section[i+1]*scale*(1-.15*b.scavenged)+base,Z=section[i+2]*scale
    const across=cr*X-sr*Y,lift=sr*X+cr*Y,along=cp*Z+sp*lift
    const x=b.x+c*across+s*along,z=b.z+c*along-s*across
    const y=b.y-base+cp*lift-sp*Z
    const dx=(x-p.x)*inv,dz=(z-p.z)*inv,h=(y-a.y)*inv
    const d=dx*dx+dz*dz,fwd=dx*u+dz*v
    if(h<.085||h>a.species.eye*.77)continue
    if(small){
      if(d>.445**2||fwd>.168+.182*h||(dx+reach*u)**2+(dz+reach*v)**2+(h-.55)**2>.821**2)continue
    }else if(d>1.668**2||fwd+.107*(d-fwd*fwd)>Math.min(1.095,.312+.377*h)-recoil)continue
    const err=((x-target.x)**2+(z-target.z)**2+(y-target.y)**2)*inv*inv
    const score=small?d+.083*err+(h-.51)**2:err+.12*d
    if(score>=best)continue
    choice={x,y,z}
    best=score
  }
  return choice
}

function rib(w:World,a:Animal,f:Food) {
  const b=w.animals[f.source]
  const p=a.at(a.species.feedReach)
  if(!b)return {x:f.x,y:f.y,z:f.z}
  const dx=p.x-b.x,dz=p.z-b.z
  const forward=(dx*Math.sin(b.yaw)+dz*Math.cos(b.yaw))/b.size
  const length=b.kind==='trike'?1.29:b.kind==='rex'?1.49:b.kind==='brachio'?2.43:.126
  const span=b.kind==='brachio'?-1:b.kind==='trike'?-.2:b.kind==='rex'?-.29:-.114
  // The rib cage has rolled onto its side by the end of the fall.
  const centre=b.at(clamp(forward,-length*.83,length),0,span)
  const t=clamp(b.radius*.86/Math.max(.001,distance(p,centre)))
  const height=Math.min(b.radius*1.22,a.size*(a.kind==='raptor'?.48:1.55))
  const point={x:mix(centre.x,p.x,t),z:mix(centre.z,p.z,t),y:b.y+height}
  if(a.kind==='rex'&&f.initial>=3){
    // Work along the ribs toward the middle of the trunk. Keep the
    // original reach test even if another scavenger just took a share.
    const d=distance(point,p),r=a.size
    const bearing=(point.x-p.x)*Math.sin(a.yaw)+(point.z-p.z)*Math.cos(a.yaw)
    const allowance=Math.max(0,Math.min(1.64*r-d,.394*r+.48*(point.y-a.y)-bearing))
    const offset=Math.min(.92*b.radius,Math.abs(forward)*b.size,.111*r+
      .12*r*Math.min(6,b.portions.length)+.228*b.eaten*b.radius)
    const move=Math.min(offset,allowance)*Math.sign(forward)
    point.x-=Math.sin(b.yaw)*move
    point.z-=Math.cos(b.yaw)*move
  }
  const skin=exposed(a,b,p,point)
  return skin&&a.kind==='rex'&&dist3(point,skin)<.36*a.size?point:skin
}

export function biteLocation(w:World,a:Animal,f:Food):Aim|undefined {
  // A long-snouted fisher must actually land a moving fish in the
  // jaws. Neither a drink nor a stationary forage can remove one.
  if(!compatible(a,f)||a.kind==='spino'&&f.type==='fish')return
  const p=a.at(a.species.feedReach)
  let goal:Aim
  if(f.type==='crown'){
    if(!reachesCrown(a,f,a.x,a.y,a.z,a.yaw))return
    goal={x:f.x,y:f.y,z:f.z}
  }else if(f.type==='fern'){
    // A frond can be cropped anywhere within its diminishing crown.
    const left=.238+.762*f.amount/f.initial
    // A higher frond meets a straighter neck. Low, short-necked grazers
    // can take the near or far edge of the same shrinking crown.
    if(a.kind==='anky'||a.kind==='stego'){
      const extra=(a.kind==='anky'?.218:.442)*clamp((f.y-a.y)/a.size,0,.81)*left
      p.x+=Math.sin(a.yaw)*extra*a.size
      p.z+=Math.cos(a.yaw)*extra*a.size
    }
    const t=clamp(.54*left/Math.max(.001,distance(f,p)))
    const floor=ground(f.x,f.z)
    goal={x:mix(f.x,p.x,t),z:mix(f.z,p.z,t),y:mix(floor,f.y,left)}
  }else if(f.type==='carrion'){
    const body=w.animals[f.source]
    if(body&&!body.landed)return
    const flesh=rib(w,a,f)
    if(!flesh)return
    if(body&&a.kind==='raptor')return w.habitat.blocked(a,a.eye,flesh,flesh.y+.24)?undefined:flesh
    goal=flesh
  }else{
    if(w.peaceful)return
    goal={x:f.x,y:f.y,z:f.z}
  }
  if(f.type!=='crown'){
    const r=distance(p,goal)/a.size
    const forward=((goal.x-p.x)*Math.sin(a.yaw)+(goal.z-p.z)*Math.cos(a.yaw))/a.size
    const high=(goal.y-a.y)/a.size
    const grazes=a.species.diet==='fern'
    const reach=a.kind==='rex'?1.71:grazes?(a.kind==='anky'?.666:1.03):a.kind==='ptera'?.379:.307
    const over=a.kind==='rex'?.455+.48*high:grazes?.506+.387*high:a.kind==='ptera'?.213:.135+.22*high
    if(r>reach||forward>over||high<-.136*a.species.chest||high>a.species.eye*.77)return
  }
  if(w.habitat.blocked(a,a.eye,goal,goal.y+.24))return
  return goal
}

export function findMeal(w:World,a:Animal){
  const reach=a.species.feedReach*a.size
  const p=a.at(a.species.feedReach)
  let result:Food|undefined
  let score=Infinity
  w.habitat.forage.near(a.x,a.z,reach+5.6,f=>{
    if(!compatible(a,f))return
    const err=distance(p,f)
    if(err>=score||!biteLocation(w,a,f))return
    result=f
    score=err
  })
  return result
}

export function sipAt(w:World,a:Animal){
  const p=a.at(a.species.feedReach)
  const level=waterLevel(p.x,w.weather.flood)
  // The tip must be above real water, even if the hind feet are submerged.
  if(ground(p.x,p.z)>level-.018||a.y-level>a.species.chest*.182*a.size)return
  p.y=surface(p.x,p.z,w.time,w.weather.flood)+.009
  if(w.habitat.blocked(a,a.eye,p,p.y+.13))return
  return p
}

// Selection is read-only so a control hint and the next E use exactly the
// same diet, height, sightline and drinking priority.
export function mealInReach(w:World,a:Animal,preference:'either'|'water'|'food'='either'){
  if(!a.canAct||a.air||Math.abs(a.speed)>a.species.walk*1.24)return
  let f=preference==='water'?undefined:findMeal(w,a)
  const water=preference==='food'?undefined:sipAt(w,a)
  if(water&&a.thirst>.82&&a.thirst>a.hunger)f=undefined
  if(f){
    const goal=biteLocation(w,a,f)
    if(goal)return {kind:'eat' as const,food:f,goal}
  }else if(water)return {kind:'drink' as const,goal:water}
}

export function startEating(w:World,a:Animal,preference:'either'|'water'|'food'='either'){
  const meal=mealInReach(w,a,preference)
  if(!meal)return false
  if(meal.kind==='eat'){
    a.do('eat',a.kind==='raptor'?1.68:3.35)
    a.foodId=meal.food.id
  }else{
    const duration={brachio:5,rex:4.29,trike:3.23,ptera:2.55,raptor:1.87,anky:2.94,para:3.28,stego:3.76,spino:3.88}
    a.do('drink',duration[a.kind])
  }
  a.goal=meal.goal
  return true
}

export function feed(w:World,a:Animal){
  if(a.action==='tend'){w.broods.touch(w,a);return}
  const t=a.progress
  const food=w.habitat.food[a.foodId]
  if(a.action==='drink'){
    // Lower the head with the swell. A shove back onto land can interrupt
    // a drink, even after the initial approach succeeded.
    const water=sipAt(w,a)
    if(water)a.goal=water
    else if(!a.contacted)return
  }
  if(!a.goal)return
  if(food?.type==='crown'){
    const weight=smooth(.304,.451,t)*(1-smooth(.557,.713,t))*Math.min(1,a.size)
    food.y=a.goal.y=food.homeY-.633*weight
    food.x=a.goal.x=food.homeX-.363*Math.sin(a.yaw)*weight
    food.z=a.goal.z=food.homeZ-.363*Math.cos(a.yaw)*weight
  }
  if(a.contacted&&food?.type==='carrion'){
    const latest=w.animals[food.source]?.portions.at(-1)
    if(latest&&latest.point===a.goal)latest.heldUntil=w.time
  }
  if(a.contacted||t<.42)return
  a.contacted=true
  if(a.action==='drink'){
    a.thirst=clamp(a.thirst-.67)
    a.stamina=clamp(a.stamina+.13)
    if(a.kind!=='trike')a.residue*=.12
    w.emit(a,'drink',.72,a.goal)
  }else{
    if(!food||!compatible(a,food))return
    if(food.type!=='crown'){
      const point=biteLocation(w,a,food)
      if(!point||dist3(point,a.goal)>.43*a.size)return
    }else if(distance(a,a.goal)>9.86*a.size)return
    food.amount=Math.max(0,food.amount-1)
    food.lastBite=w.time
    if(food.type==='egg')w.broods.raid(w,a,food)
    a.hunger=clamp(a.hunger-.37)
    a.vitality=clamp(a.vitality+.022)
    const carcass=w.animals[food.source]
    if(food.type==='carrion'){
      if(carcass){
        carcass.eaten=1-food.amount/food.initial
        carcass.portions.push({point:a.goal,yaw:a.yaw,time:w.time,
          duration:a.duration,heldUntil:w.time,leverage:Math.min(1.46,Math.sqrt(a.mass/carcass.mass)),
          radius:Math.min(.59*carcass.species.radius,.753*a.radius/carcass.size)})
      }
      a.residueSide=0
      a.residue=Math.max(.768,a.residue)
    }
    w.emit(a,'eat',.81,a.goal)
  }
  a.hit=true
}
