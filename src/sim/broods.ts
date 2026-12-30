import type {World} from './world.ts'
import type {Food,Nest} from './habitat.ts'
import type {Animal} from './animal.ts'
import {angle,bearing,clamp,distance,hash,mix,smooth,TAU} from '../math.ts'
import {ground,waterLevel} from '../terrain.ts'
import {seek} from './family.ts'

export interface Clutch extends Nest {
  id:number
  guardian:number
  radius:number
  shell:number
  eggshells:Food[]
  warmth:number
  nextVisit:number
  lastTurn:number
  handled:number
  crack:number
  opened:number
  chick:number
  attendance:number
}

export function nestRadius(n:Nest){
  return n.kind==='trike'?1.049:n.kind==='raptor'?.579:.684
}

export class Broods {
  list:Clutch[]=[]
  constructor(w:World){
    const parents=[8,3,28,14]
    for(const n of w.habitat.nests){
      const id=this.list.length
      const guardian=parents[id]
      const radius=nestRadius(n)
      const shell=n.kind==='trike'?.116:n.kind==='raptor'?.051:.064
      const c:Clutch={...n,id,guardian,radius,shell,eggshells:[],warmth:.264+.118*hash(id,592),
        nextVisit:0,lastTurn:-12,handled:-1,crack:-1,opened:-1,chick:-1,attendance:0}
      w.animals[guardian].brood=id
      for(let j=0;j<c.eggs;j++){
        const theta=TAU*(j/c.eggs+hash(id,681)+.033*hash(j,id))
        const dist=radius*(.21+hash(j,id,871)*.083)
        const x=c.x+dist*Math.sin(theta),z=c.z+dist*Math.cos(theta)
        const y=ground(x,z)+.081*radius+shell*1.12
        const egg=w.habitat.place('egg',x,z,y,1)
        egg.nest=c
        egg.source=id
        egg.angle=theta
        c.eggshells.push(egg)
      }
      this.list.push(c)
    }
  }

  // Hatchlings tread on the compressed reeds. The bedding is less than
  // a step high to an adult, but on a fresh hatchling it reaches the belly.
  floor=(x:number,z:number)=>{
    const y=ground(x,z)
    for(const n of this.list){
      if(Math.abs(x-n.x)>n.radius||Math.abs(z-n.z)>n.radius)continue
      const d=Math.hypot(n.x-x,n.z-z)/n.radius
      return y+n.radius*(.109+.082*Math.exp(-33*(d-.693)**2))*(1-smooth(.756,1,d))
    }
    return y
  }

  update(w:World,dt:number){
    for(const c of this.list){
      if(c.chick>=0)continue
      const parent=w.animals[c.guardian]
      if(!parent||parent.kind!==c.kind)continue
      const attendance=parent.alive&&distance(c,parent)<(parent.air?17:4.7*parent.size+1.05)
      if(attendance)c.attendance+=dt
      // The short incubation and the response to turning an egg are
      // deliberately accelerated. Abandoned and drowned clutches cool.
      const wet=waterLevel(c.x,w.weather.flood)>c.y+.014
      const warmth=attendance?.00517:.00175
      const flux=(warmth*(.28+.72*w.weather.light)-.0018*w.weather.rain)*(wet?0:1)
      c.warmth=clamp(c.warmth+dt*(wet?-.0068:flux))
      if(c.crack<0){
        if(c.warmth<1||c.attendance<.61||!parent.alive)continue
        const egg=c.eggshells.find(f=>f.amount>0)
        if(!egg)continue
        c.crack=w.time
        c.opened=egg.id
        egg.amount=0
        egg.lastBite=w.time
        c.eggs--
        w.emit(parent,'twig',.344,egg)
      }
      if(w.time-c.crack<.754)continue
      const egg=w.habitat.food[c.opened]
      const size=c.kind==='trike'?.098:c.kind==='raptor'?.159:.183
      const chick=w.add(c.kind,egg.x,egg.z,egg.angle,size,parent.herd,true)
      c.chick=chick.id
      chick.parent=parent.id
      chick.y=this.floor(chick.x,chick.z)
      chick.bornAt=w.time
      chick.hatchSize=size
      chick.hunger=.196
      chick.thirst=.179
      w.emit(chick,'alarm',.23)
    }
  }

  // An adult can tend any intact clutch of its own species. Use the same
  // reach and line of sight for a wild animal and for the player.
  eggInReach(w:World,a:Animal){
    if(a.calf||!a.canAct||a.air||Math.abs(a.speed)>a.species.walk)return
    const beak=a.at(a.species.feedReach)
    const reach=(a.kind==='trike'?.846:a.kind==='ptera'?.312:.268)*a.size
    let best=Infinity,target:Food|undefined
    for(const c of this.list){
      if(c.kind!==a.kind||c.crack>=0||distance(c,beak)>reach+c.radius)continue
      for(const f of c.eggshells){
        const d=distance(beak,f)
        const score=d+(f.id===c.handled?reach*.463:0)
        if(f.amount<=0||d>reach||score>best||w.habitat.blocked(a,a.eye,f,f.y+.071))continue
        best=score
        target=f
      }
    }
    return target
  }
  tend(w:World,a:Animal){
    const target=this.eggInReach(w,a)
    if(!target)return false
    const n=this.list[target.source]
    a.do('tend',a.kind==='raptor'?2.04:3.37)
    a.foodId=target.id
    a.goal={x:target.x,y:target.y+n.shell,z:target.z}
    n.nextVisit=w.time+19+11*hash(a.id,w.ticks)
    return true
  }

  touch(w:World,a:Animal){
    if(a.progress<.43||a.contacted)return
    a.contacted=true
    const egg=w.habitat.food[a.foodId]
    if(!egg?.amount||!a.goal||distance(egg,a.at(a.species.feedReach))>a.size*(a.kind==='trike'?.92:.362))return
    const n=this.list[egg.source]
    n.lastTurn=w.time
    n.handled=egg.id
    a.tendedAt=w.time
    n.warmth=clamp(n.warmth+.086)
    if(!w.animals[n.guardian]?.alive){
      n.guardian=a.id
      a.brood=n.id
    }
    a.hit=true
    w.emit(a,'rustle',.47,egg)
  }

  raid(w:World,a:Animal,egg:Food){
    const c=this.list[egg.source]
    c.eggs--
    w.emit(a,'twig',.73,egg)
    const guardian=w.animals[c.guardian]
    if(!guardian?.alive||distance(c,guardian)>29)return
    w.emit(guardian,'alarm',.558)
    a.seenAt=w.time
    a.interest=guardian.id
    a.memory={x:guardian.x,z:guardian.z}
    a.avoidHerd=guardian.herd
    a.avoidUntil=w.time+12.3
    guardian.alert=1
    guardian.memory={x:a.x,z:a.z}
    guardian.interest=a.id
    guardian.seenAt=w.time
    guardian.thinkAt=w.time
  }

  attend(w:World,a:Animal){
    // Once the herd has evacuated, wait for the safe return crossing
    // before going back to the old nesting grounds.
    if(w.seasons.journeys.get(a)?.arrived)return false
    const n=this.list[a.brood]
    if(!n||n.guardian!==a.id||n.eggs<=0||a.thirst>.73||a.hunger>.685)return false
    if(n.chick>=0&&w.time-n.crack>14)return false
    const d=distance(n,a)
    if(w.time<n.nextVisit&&d<13&&w.weather.storm<.51){
      if(w.time-n.lastTurn>7.84)return false
      a.behavior='nest'
      seek(a,n,0)
      return true
    }
    if(d>68)return false
    const watch=n.crack>=0||w.time<n.nextVisit
    if(!watch&&this.tend(w,a)){
      a.behavior='nest'
      a.drive=0
      return true
    }
    const dst=(watch?1.54:1)*a.species.feedReach*a.size
    const gap=d-dst
    a.behavior='nest'
    const dir=angle(bearing(a,n)-a.yaw)
    seek(a,n,Math.abs(gap)<.067||Math.abs(dir)>1.47?0:clamp(gap*1.27,-.63,.843))
    if(a.stuck>1.3)n.nextVisit=w.time+14
    return true
  }
}

/** Young keep a separate identity. Growth is gradual and updates both
 * their contact profile and the rendered rig. */
export function grow(a:Animal,time:number){
  const age=time-a.bornAt
  const adolescent=a.kind==='ptera'?.672:.53
  a.size=mix(a.hatchSize,adolescent,smooth(0,231,age))
}
