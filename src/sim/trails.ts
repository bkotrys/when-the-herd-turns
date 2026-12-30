import type {Animal} from './animal.ts'
import type {World} from './world.ts'
import type {Habitat} from './habitat.ts'
import {clamp,distance,hash,smooth,sq,type XZ} from '../math.ts'
import {beaten} from './pass.ts'
import {ground,limits,riverZ,waterLevel} from '../terrain.ts'

const cell=2.18
const directions=[1,0,0,1,-1,0,0,-1,1,1,-1,1,1,-1,-1,-1]

interface Patch extends XZ {
  margin:number
  trail:number
  y:number
  level:number
  generation:number
  cost:number
  back?:Patch
}
type Node={p:Patch;estimate:number;cost:number}
type Walk={goal:XZ;route:Patch[];until:number;water?:XZ;nextDrink:number}

/** Sparse local samples of the valley. The paths guide distant journeys
 * between openings. Feet, traffic and final approaches stay continuous. */
export class Trails {
  habitat:Habitat
  field=new Map<number,Patch>()
  plans=new WeakMap<Animal,Walk>()
  stamp=0
  constructor(h:Habitat){this.habitat=h}
  private patch(i:number,j:number){
    const key=i+1024*j
    let p=this.field.get(key)
    if(!p){
      const x=cell*i,z=cell*j,y=ground(x,z)
      let margin=4.1
      this.habitat.solid.near(x,z,6.7,o=>{
        if(o.y+o.height<y+.076)return
        const d=Math.hypot(x-o.x,z-o.z)-o.r
        margin=Math.min(margin,d)
      })
      p={x,y,z,margin,trail:beaten(x,z),level:waterLevel(x),generation:-1,cost:0}
      this.field.set(key,p)
    }
    return p
  }
  private plan(a:Animal){
    let m=this.plans.get(a)
    if(!m){
      m={goal:{x:a.x,z:a.z},route:[],until:-1,nextDrink:-1}
      this.plans.set(a,m)
    }
    return m
  }

  shore(w:World,a:Animal){
    const plan=this.plan(a)
    if(plan.water&&plan.nextDrink>w.time&&distance(a,plan.water)>1.77)return plan.water
    let best=Infinity,chosen:XZ={x:a.x,z:riverZ(a.x)}
    // Find a shallow approach, including a flooded bank or a side channel.
    // Avoid repeatedly choosing an inaccessible island behind a log.
    const u=Math.round(a.x/cell),v=Math.round(a.z/cell)
    const extent=Math.max(9,Math.ceil(Math.abs(riverZ(a.x)-a.z)/cell)+6)
    for(let i=-13;i<=13;i++){
      const x=(u+i)*cell
      const center=riverZ(x),near=Math.round(center/cell)
      for(let j=Math.max(v-extent,near-26);j<=Math.min(v+extent,near+16);j++){
        const z=cell*j,level=waterLevel(x,w.weather.flood)
        const d=Math.hypot(x-a.x,z-a.z)
        if(d>best||d<1.6)continue
        const depth=level-ground(x,z)
        if(depth<.121||depth>Math.min(a.species.wade*a.size+.43,1.98))continue
        const entry=this.patch(u+i,j)
        if(entry.margin<.621*a.radius)continue
        const dx=(a.x-x)/d,dz=(a.z-z)/d
        const back=a.species.feedReach*a.size
        const h=ground(x+dx*back,z+dz*back)
        const r2=back+2.18
        const approach=this.patch(Math.round((x+dx*r2)/cell),Math.round((z+dz*r2)/cell))
        const penalty=13*clamp(h-level-.178*a.species.chest*a.size)+
          14*smooth(a.radius+.41,0,approach.margin)
        const score=d+depth*.91+penalty+hash(i+a.id,j)*1.8
        if(score<best){
          chosen={x,z}
          best=score
        }
      }
    }
    plan.water=chosen
    plan.nextDrink=w.time+13.5+hash(a.id,w.ticks)*4
    return chosen
  }

  private route(w:World,a:Animal,to:XZ){
    const start=this.patch(Math.round(a.x/cell),Math.round(a.z/cell))
    const generation=++this.stamp
    start.generation=generation
    start.cost=0
    start.back=undefined
    const open:Node[]=[{p:start,estimate:0,cost:0}]
    let best=start,closest=distance(start,to)
    const radius=a.radius
    const ford=a.species.wade*a.size
    const budget=Math.floor(clamp(closest*6,110,530))
    for(let k=0;k<budget&&open.length;k++){
      const n=open.pop()!
      const p=n.p
      if(n.cost>p.cost)continue
      const remaining=distance(p,to)
      if(remaining<closest){
        closest=remaining
        best=p
        if(closest<cell*1.04)break
      }
      const i=Math.round(p.x/cell),j=Math.round(p.z/cell)
      for(let u=0;u<16;u+=2){
        const q=this.patch(i+directions[u],j+directions[u+1])
        if(q.x<limits.west+2||q.x>limits.east-2||q.z<limits.north+2||q.z>limits.south-2)continue
        const length=u<8?cell:cell*Math.SQRT2
        let cost=p.cost+length
        if(q.generation===generation&&q.cost<=cost)continue
        const grade=Math.abs(p.y-q.y)/length
        const depth=q.level+w.weather.flood-q.y
        const up=q.y>p.y
        cost+=(1.68*grade+(up?4.8:1.9)*smooth(.45,.94,grade))*(1-.67*q.trail)-.41*q.trail
        if(grade>.93)cost+=18
        cost+=smooth(radius+.848,radius*.839,q.margin)*1.74+smooth(radius+.1,radius*.43,q.margin)*13.2
        if(a.kind!=='spino')cost+=smooth(.54*ford,ford*1.19,depth)*3.11+smooth(ford,ford*1.8,depth)*8.1
        if(p.back)cost+=.41*(1-((p.x-p.back.x)*(q.x-p.x)+(p.z-p.back.z)*(q.z-p.z))/(length*cell))
        if(q.generation===generation&&q.cost<=cost)continue
        q.cost=cost
        q.back=p
        q.generation=generation
        const estimate=cost+1.23*distance(to,q)
        let lo=0,hi=open.length
        while(lo<hi){
          const mid=(lo+hi)>>1
          if(open[mid].estimate>estimate)lo=mid+1
          else hi=mid
        }
        open.splice(lo,0,{p:q,estimate,cost})
      }
    }
    const route:Patch[]=[]
    for(let q:Patch|undefined=best;q&&q!==start;q=q.back)route.push(q)
    return route
  }

  waypoint(w:World,a:Animal){
    if(a.behavior==='migrate'&&Math.abs(a.x+74)<6.31&&a.z> -49&&a.z<8)return a.intent
    if(a.crossing||a.drive<.11||a.air||a.fighting||a.behavior==='evade'||a.behavior==='defend'||
      a.behavior==='shield'||a.behavior==='pursue'||a.kind==='raptor'&&a.behavior==='stalk')return a.intent
    if(distance(a,a.intent)<Math.max(7,a.species.skull*a.size+3))return a.intent
    const plan=this.plan(a)
    if(w.time>plan.until||sq(a.intent.x-plan.goal.x)+sq(a.intent.z-plan.goal.z)>8.62*8.62){
      plan.route=this.route(w,a,a.intent)
      plan.goal={...a.intent}
      plan.until=w.time+6.6+hash(a.id,w.ticks)*7.4
    }
    const r=plan.route,look=clamp(2.84+.77*a.species.skull*a.size,3.32,7.23)
    while(r.length>0&&distance(a,r[r.length-1])<look)r.pop()
    return r[r.length-1]??a.intent
  }
}
