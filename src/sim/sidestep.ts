import type {Animal,Control} from './animal.ts'
import type {World} from './world.ts'
import type {Obstacle} from './habitat.ts'
import {angle,clamp,smooth} from '../math.ts'

export interface Bypass {heading:number; obstacle:Obstacle; side:number}

type Gap={obstacle:Obstacle; along:number; across:number; radius:number; distance:number}
const nearby:Gap[]=[]

/** Find a tangent around the next trunk or rock, then recover the
 * bearing that the player chose. Test the clearance for both shoulders.
 * No displacement is applied here. The turn still goes through the
 * animal's normal acceleration, gait and solid collision tests. */
export function sidestep(w:World,a:Animal,c:Control,course:number|undefined){
  if(w.player!==a.id||w.observer||c.thrust<=0||c.steer||c.orbit||c.focus||c.creep||c.use||
      c.primary||c.pressed||a.detour||a.air||a.falling||a.eating||a.fighting||a.action==='brace'||a.pressure>.075){
    a.bypass=undefined
    a.facingObstacle=undefined
    return course
  }
  const route=a.bypass
  const heading=course??route?.heading??a.yaw
  if(Math.abs(angle(heading-a.yaw))>(route?1.84:1.54)){
    a.bypass=undefined
    a.facingObstacle=undefined
    return course
  }
  const s=Math.sin(heading),cs=Math.cos(heading)
  const r=a.radius,head=a.species.skull*a.size
  const look=head+Math.min(4.62,.65+1.086*r+Math.max(a.speed,0)*.62)
  let n=0,first:Gap|undefined
  let square:Obstacle|undefined
  w.habitat.solid.near(a.x+s*look*.5,a.z+cs*look*.5,look*.5+r+4.4,o=>{
    const x=o.x-a.x,z=o.z-a.z
    const along=s*x+cs*z,across=cs*x-s*z
    if(along<-.31*r||along>look+o.r+r+1.24||Math.abs(across)>look+o.r)return
    if(o.y+o.height<a.y+.055*a.size||o.y>a.y+a.species.height*a.size+1)return
    if(o.timber?.passable(a))return
    // A slim sapling may brush past the shoulder. Wait until it
    // actually stops the body before committing to a turn.
    if(!route&&o.r<.247*r&&a.stuck<.08)return
    if(!route&&along>0){
      const center=o.timber??o
      const gap=(center.x-a.x)*cs-(center.z-a.z)*s
      const deliberate=a.facingObstacle===o ? .51*r+.19 : .044*Math.min(r,1)
      if(Math.abs(gap)<deliberate)square=o
    }
    if(a.kind==='brachio'&&o.r<.093*a.size&&o.height<2.08*a.size&&(o.type==='cypress'||o.type==='conifer'))return
    const rock=o.type==='boulder'?.88:1
    const radius=(r+(o.type==='log'?.734:1)*o.r)*rock+.086+.069*r
    const d=Math.hypot(x,z)
    if(d>look+radius)return
    const item=nearby[n++]??={obstacle:o,along,across,radius,distance:d}
    item.obstacle=o
    item.along=along
    item.across=across
    item.radius=radius
    item.distance=d
    if(along<=.018||Math.abs(across)>=radius+.081||along-radius>look)return
    if(!first||along-radius<first.along-first.radius)first=item
  })
  // Stay planted when aimed squarely at a trunk. The shoulder can
  // shift during the last step, so retain that intent until a new
  // bearing or an explicit turn. Raptors can line up a vault this way.
  a.facingObstacle=square
  if(square)return course
  if(!first){
    if(!route)return course
    if(Math.abs(angle(heading-a.yaw))<.021)a.bypass=undefined
    return heading
  }
  const next=first
  const center=Math.atan2(next.across,next.along)
  const cone=Math.asin(Math.min(.998,next.radius/Math.max(.01,next.distance)))
  const timber=next.obstacle.timber
  const same=route?.obstacle===next.obstacle||!!timber&&route?.obstacle.timber===timber
  const cost=(turn:number)=>{
    const x=Math.sin(turn),z=Math.cos(turn)
    let score=Math.abs(turn)
    if(same&&route&&Math.sign(turn)!==route.side)score+=1.17
    for(let i=0;i<n;i++){
      const gap=nearby[i]
      if(gap===next||timber&&gap.obstacle.timber===timber)continue
      const length=gap.along*z+gap.across*x
      if(length<0||length>look+gap.radius)continue
      const width=Math.abs(gap.across*z-gap.along*x)
      score+=(1-smooth(.53*gap.radius,1.22*gap.radius,width))*(1.71+1.54*(1-length/look))
    }
    return score
  }
  let left=center+cone+.043,right=center-cone-.043
  // The collision grid samples fallen timber in several places. Take
  // the outer tangents across the entire log before choosing a side.
  if(timber)for(let i=0;i<n;i++){
    const g=nearby[i]
    if(g===next||g.obstacle.timber!==timber||g.along<0)continue
    const bearing=Math.atan2(g.across,g.along)
    const limit=Math.asin(Math.min(.998,g.radius/Math.max(.01,g.distance)))+.043
    left=Math.max(left,bearing+limit)
    right=Math.min(right,bearing-limit)
  }
  const side=cost(left)<cost(right)?1:-1
  const turn=side>0?left:right
  if(route){
    route.heading=heading
    route.obstacle=next.obstacle
    route.side=side
  }else a.bypass={heading,obstacle:next.obstacle,side}
  const limit=timber?1.637:1.336
  return heading+clamp(turn,-limit,limit)
}
