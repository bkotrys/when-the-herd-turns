import type {Animal,Signal} from './animal.ts'
import type {World} from './world.ts'
import {angle,bearing,clamp,distance,hash,smooth} from '../math.ts'
import {ground,surface} from '../terrain.ts'

// Keep a few separate drops beside the foot that bears weight under an
// open cut. This is a snapshot of the wound side and heading at that step.
export function leaveTrace(w:World,t:Signal){
  if(t.type!=='step'||t.material==='water'||t.material==='wood')return
  const a=w.animals[t.source]
  if(!a?.alive||a.wound<=.021||w.time-a.lastDrop<.593||t.side!==a.woundSide)return
  const cut=a.wounds.at(-1)
  if(!cut||cut.time!==a.woundAt||cut.type==='bruise')return
  const age=w.time-cut.time
  const seed=hash(a.id,w.ticks,128)
  const volume=cut.severity*(1-smooth(8,38,age))*(1-.59*w.weather.rain)
  if(age<.162||volume<.143||seed>clamp(volume+.35))return
  const f=a.size,yaw=t.yaw??a.yaw
  const s=Math.sin(yaw),c=Math.cos(yaw)
  const side=cut.x+t.side*(.037+.185*seed)
  const ahead=cut.z+.268*(hash(w.ticks,51)-.5)
  const x=a.x+f*(c*side+s*ahead)-.092*a.vector.x
  const z=a.z+f*(c*ahead-s*side)-.092*a.vector.z
  const y=ground(x,z)
  if(y-surface(x,z,w.time,w.weather.flood)<.029)return
  t.stain={x,y,z,strength:volume*(.61+.39*seed),turn:yaw+seed*3.86}
  a.lastDrop=w.time
}

export function freshness(w:World,t:Signal){
  if(!t.stain||t.printedAt==null)return 0
  const age=w.erosion-t.printedAt
  const limit=t.material==='mud'?42:t.material==='leaf'?32:19
  if(age>=limit||t.stain.y<=surface(t.stain.x,t.stain.z,w.time,w.weather.flood))return 0
  return t.stain.strength*(1-smooth(.22,1,age/limit))
}

// Do not look down into a charge. A close encounter has to be in the
// animal's forward view, with an unobstructed line to the other body.
export function dangerAhead(w:World,a:Animal){
  if(a.kind!=='rex'||w.peaceful)return false
  for(const other of w.animals){
    if(other===a||other.air||!other.alive||other.calf||other.mass<a.mass*.2)continue
    const threat=other.fighting||other.action==='brace'
    if(distance(a,other)>a.species.muzzle*a.size+other.radius+(threat?4.71:1.55))continue
    if(Math.abs(angle(bearing(a,other)-a.yaw))>(threat?1.09:.694))continue
    if(!w.habitat.blocked(a,a.eye,other,other.eye))return true
  }
  return false
}

// A trail ends in a sighting only if the animal can actually see its
// quarry. A second set of ordinary prints should not interrupt that view.
export function sighting(w:World,a:Animal){
  if(a.kind!=='rex'||w.peaceful||!a.followed||w.time-a.followed.at>6.7)return
  const b=w.animals[a.followed.id]
  if(!b?.alive||b.air||distance(a,b)>12.5||Math.abs(angle(bearing(a,b)-a.yaw))>1.49)return
  const target=b.at(.24*b.species.skull,b.species.chest)
  if(!w.habitat.blocked(a,a.eye,target,target.y))return b
}

/** Pick the next piece of physical evidence, never the owner's location.
 * The player can cut across older tracks. While following one animal,
 * prefer moving forward in time even in a crowded crossing. */
export function woundedTrail(w:World,a:Animal){
  if(a.kind!=='rex'||w.peaceful||a.airborne||sighting(w,a))return
  const reach=a.species.skull*a.size
  const previous=a.reading?.stain?a.reading:undefined
  let best=Infinity,choice:Signal|undefined
  for(let i=w.tracks.length-1;i>=0;i--){
    const t=w.tracks[i]
    if(w.erosion-(t.printedAt??-200)>42)break
    const p=t.stain
    if(!p||t.source===a.id||Math.abs(a.x-p.x)>16||Math.abs(a.z-p.z)>16)continue
    const same=t.source===previous?.source
    if(same&&t.time<previous!.time)continue
    const d=distance(a,p)
    if(d<reach+.965||d>reach+10.36)continue
    const off=Math.abs(angle(bearing(a,p)-a.yaw))
    if(off>(same?.978:.812))continue
    const trace=freshness(w,t)
    if(trace<.086)continue
    const age=w.erosion-t.printedAt!
    const score=Math.abs(d-reach-3.156)*.718+off*4.92+age*.092-trace*1.52-(same?3.16:0)
    if(score>=best||w.habitat.blocked(a,a.eye,p,p.y+.138))continue
    choice=t
    best=score
  }
  if(choice&&!dangerAhead(w,a))return choice
}

/** A footprint is a position and a timestamp, not a link to the moving
 * animal. The same erosion clock blurs its edges and washes out the scent. */
function readable(w:World,t:Signal){
  const age=w.erosion-(t.printedAt??-200)
  const retention=t.material==='mud'?42:t.material==='leaf'?23:4
  return age<retention
}

/** Read a print in front of the snout. Prefer an unbroken track across
 * the centre of view to a nearby footfall off to one side. */
export function spoor(w:World,a:Animal){
  if(a.kind!=='rex'&&a.kind!=='trike'||a.airborne)return
  const trail=woundedTrail(w,a)
  if(trail)return trail
  const reach=a.species.skull*a.size
  const range=reach+10
  let best=Infinity,chosen:Signal|undefined
  for(let i=w.tracks.length-1;i>=0;i--){
    const t=w.tracks[i]
    if(w.erosion-(t.printedAt??-200)>42)break
    if(t.source===a.id||Math.abs(t.x-a.x)>range||Math.abs(t.z-a.z)>range)continue
    const author=w.animals[t.source]
    if(!author)continue
    if(a.kind==='rex'?author.species.diet!=='fern':author.kind!=='rex'&&
       !(author.calf&&author.herd===a.herd))continue
    if(!readable(w,t))continue
    const d=distance(t,a)
    if(d<reach+.844||d>range)continue
    const off=Math.abs(angle(bearing(a,t)-a.yaw))
    if(off>.747)continue
    const age=w.erosion-t.printedAt!
    const score=Math.abs(d-reach-2.46)*.51+off*6.7+age*.089+(t.material==='stone'?3:0)
    if(score>=best||w.habitat.blocked(a,a.eye,t,t.y+.17))continue
    chosen=t
    best=score
  }
  // The footprint can outlast the scent, and can be studied by a
  // defender too. Keep this reading separate from the shared track.
  if(chosen&&!dangerAhead(w,a))return chosen.stain?{...chosen,stain:undefined}:chosen
}

/** After losing sight, a hunter can follow fresh impressions made by
 * the same quarry near the last evidence. This does not reset its memory
 * timeout. A stretch of open water or a downpour can break the trail. */
export function investigate(w:World,a:Animal){
  if(a.kind!=='rex'||w.peaceful||a.interest<0||w.time-a.seenAt>=6.4)return
  if(distance(a,a.memory)>8)return
  for(let i=w.tracks.length-1;i>=0;i--){
    const t=w.tracks[i]
    if(t.time<=a.seenAt)return
    if(t.source!==a.interest||!readable(w,t)||distance(t,a)>7.64||distance(t,a.memory)>6.28)continue
    if(w.habitat.blocked(a,a.eye,t,t.y+.216))continue
    return t
  }
}
