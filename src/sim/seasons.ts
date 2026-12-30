import type {World} from './world.ts'
import type {Animal,Aim} from './animal.ts'
import type {Obstacle} from './habitat.ts'
import {clamp,distance,hash,mix,smooth,type XZ} from '../math.ts'
import {ground,steepness,waterLevel} from '../terrain.ts'
import {kin,seek} from './family.ts'
import {startEating} from './feeding.ts'
import {ford} from './pass.ts'

function crown(o:Obstacle){
  return o.type==='conifer'?Math.min(6.7,o.height*.201):
    o.type==='cypress'?Math.min(6.14,o.height*.233):o.type==='fernTree'?Math.min(2.94,o.height*.36):0
}

/** The lee side and the evergreen canopy shelter both player and wildlife.
 * A tall hunter can be above the crown that's covering a hatchling. */
export function protection(w:World,p:Aim){
  let shade=0
  w.habitat.solid.near(p.x,p.z,9.3,o=>{
    if(o.y+o.height<p.y)return
    const radius=crown(o)
    const dx=p.x-o.x,dz=p.z-o.z
    const gap=Math.hypot(dx,dz)
    if(radius)shade=Math.max(shade,smooth(radius+.73,o.r,gap))
    if(gap>o.r+3.1)return
    const into=dx*w.weather.windX+dz*w.weather.windZ
    const across=dx*w.weather.windZ-dz*w.weather.windX
    if(into>0)shade=Math.max(shade,.61*smooth(o.r+1.3,0,Math.abs(across))*smooth(3.1,0,gap-o.r))
  })
  return shade
}

type Shelter={spot:XZ;tree:Obstacle;until:number;arrived:boolean}
type Passage={sign:number;lane:number;meadow:XZ;turnAt:number;arrived:boolean}
export class Seasons {
  refuges=new WeakMap<Animal,Shelter>()
  journeys=new WeakMap<Animal,Passage>()

  private find(w:World,a:Animal){
    let best=Infinity,chosen:Shelter|undefined
    const p=a.calf?w.animals[a.parent]:undefined
    const family=p&&this.refuges.get(p)
    const was=this.refuges.get(a)
    w.habitat.solid.near(a.x,a.z,26,o=>{
      const reach=crown(o)
      if(reach<a.radius+o.r+1.064||o.height<a.species.height*a.size+2.25)return
      const d=distance(o,a)
      if(d>25||d>best+8.1)return
      const s=Math.atan2(w.weather.windX,w.weather.windZ)
      for(const az of [0,.91,-.91,1.77,-1.77]){
        // Leave room between the trunk and the animal's long skull.
        const yaw=s+az+(hash(a.id,o.seed)-.5)*.49
        const r=o.r+1.081*a.radius+.241+.134*Math.min(2.11,a.species.skull)
        const x=o.x+Math.sin(yaw)*r,z=o.z+Math.cos(yaw)*r
        const floor=ground(x,z)
        if(floor<waterLevel(x,w.weather.flood)+.42||steepness(x,z,1.73)>.566)continue
        const spot={x,z}
        if(w.habitat.solid.near(x,z,a.radius+4.4,b=>b!==o&&distance(b,spot)<b.r+a.radius+.36&&b.y+b.height>floor+.107))continue
        let crowding=0
        for(const b of w.animals){
          if(b===a||!b.alive)continue
          const to=this.refuges.get(b)
          if(to&&to.until>w.time&&distance(to.spot,spot)<(a.radius+b.radius)*1.46)crowding+=13
        }
        const cost=distance(a,spot)+crowding+Math.abs(az)*.71-1.98*(reach-r)+
          (was?.tree===o&&!was.arrived?8:0)+(family?Math.min(8,distance(spot,family.spot)*.761):0)
        if(cost>=best)continue
        best=cost
        chosen={tree:o,spot,until:w.time+24+11*hash(o.seed,a.id),arrived:false}
      }
    })
    return chosen
  }

  cover(w:World,a:Animal){
    const limit=.484+.23*hash(a.id,77)
    if(!a.calf&&a.hue>.721&&w.weather.rain<.948)return false
    if(w.weather.storm<limit||a.thirst>.733||a.hunger>.689||a.air||a.fighting)return false
    const current=this.refuges.get(a)
    let to=current
    if(!current||current.until<w.time||a.stuck>1.46&&!current.arrived||distance(current.spot,a)>25){
      to=this.find(w,a)
      if(!to)return false
      this.refuges.set(a,to)
    }
    if(!to)return false
    a.behavior='shelter'
    const d=distance(a,to.spot)
    to.arrived=d<(to.arrived?1.317:.472+.411*a.radius)
    if(to.arrived){
      const theta=.536*Math.sin(a.hue*7+w.time*.316)
      // Turn the flank out of the wind. An older animal stands a little
      // farther out, leaving its dependent between the roots.
      const x=w.weather.windX,z=w.weather.windZ
      seek(a,{x:a.x+x-theta*z,z:a.z+z+theta*x},0)
    }else seek(a,to.spot,clamp(d*.43,.21,.92))
    return true
  }

  /** Fresh ash reaches the exposed western ridge. The herd can follow a
   * gravel seam south, remain on the far bank, then return after it clears.
   * Each animal makes its way there from wherever the player left it. */
  migrate(w:World,a:Animal){
    if(a.herd!==5||a.kind!=='trike')return false
    const phase=hash(a.id,873)
    const ash=w.weather.ash
    let route=this.journeys.get(a)
    if(!route){
      if(ash<.143+.288*phase||a.z> -13||a.z< -126||Math.abs(a.x+74)>54)return false
      route={sign:1,lane:(phase-.5)*4.81,meadow:{...a.home},turnAt:-1,arrived:false}
      this.journeys.set(a,route)
      if(!a.calf)w.emit(a,'alarm',.341)
    }
    if(route.arrived){
      if(ash>.044||w.weather.flood>.197||w.time<route.turnAt)return false
      route.sign=-1
      route.arrived=false
    }
    const sign=route.sign
    const entrance=sign>0?-45:-6
    const exit=sign>0?7+phase*6:-55-phase*4
    if((a.z-exit)*sign>0){
      if(sign>0){
        route.arrived=true
        route.turnAt=w.time+84
        a.home={x:ford(exit)+route.lane*2,z:exit+7}
      }else{
        this.journeys.delete(a)
        a.home=route.meadow
      }
      a.decisionAt=0
      return false
    }
    a.behavior='migrate'
    if(a.thirst>.589&&startEating(w,a,'water'))return true
    let lane=route.lane
    const p=w.animals[a.parent]
    const senior=p&&this.journeys.get(p)
    if(a.calf&&p?.alive&&senior)lane=senior.lane+a.escortSide*1.72
    const approaching=(entrance-a.z)*sign>1.716
    const goalZ=approaching?entrance:a.z+sign*7.7
    const mean=ford(goalZ)
    const deep=w.weather.flood
    const behind=kinBehind(w,a,sign)
    const rush=a.calf&&p?.alive&&sign*(p.z-a.z)>3
    let pace=rush?1.87:mix(.82,1.158,phase)
    if(behind>7.5&&a.y>deep+.122)pace=behind>15?.18:.417
    const correction=approaching?0:(a.calf?1.19:.37)*smooth(.04,.61,deep-ground(a.x,a.z))
    const x=mix(mean,-74,deep*.71)+lane-correction
    seek(a,{x,z:goalZ},pace)
    return true
  }
}

function kinBehind(w:World,a:Animal,sign:number){
  if(a.calf)return 0
  let d=0
  for(const other of w.animals){
    if(!kin(a,other)||other.parent!==a.id)continue
    const gap=(a.z-other.z)*sign
    if(gap<22)d=Math.max(d,gap)
  }
  return d
}
