import type {Animal,Signal} from './animal.ts'
import type {World} from './world.ts'
import {angle,bearing,distance} from '../math.ts'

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
  return chosen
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
