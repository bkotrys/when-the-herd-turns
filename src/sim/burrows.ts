import type { World } from './world.ts'
import type { Animal, Aim } from './animal.ts'
import { angle, approach, bearing, clamp, damp, distance, hash, random, smooth, sq, TAU } from '../math.ts'
import { ground, steepness, waterLevel } from '../terrain.ts'
import { Grid, type Food, type Habitat } from './habitat.ts'
import { strikePoint } from './anatomy.ts'

// A speculative, small, burrowing mammal. Each has a real patch of ground,
// a bolt hole and an alarm response. Only the raptor can catch one.
export interface Burrower extends Aim {
  id:number
  den:Aim
  size:number
  yaw:number
  want:number
  speed:number
  targetSpeed:number
  stride:number
  rest:number
  decision:number
  noiseAt:number
  alarm:number
  freeze:number
  turn:number
  lift:number
  lost:number
  burrow:number
  meal?:Food
}

function open(h:Habitat,x:number,z:number){
  return ground(x,z)>waterLevel(x)+.169&&steepness(x,z,.481)<.56&&
    !h.solid.near(x,z,3.2,o=>sq(x-o.x)+sq(z-o.z)<sq(o.r+.167))
}

function sound(w:World,m:Burrower,strength:number){
  if(!w.observer&&distance(w.playerAnimal,m)>26)return
  w.events.push({time:w.time,source:-2,type:'rustle',x:m.x,y:m.y+.131,z:m.z,strength})
  m.noiseAt=w.time+.26+hash(w.ticks,m.id)*.63
}

export class Burrows {
  animals:Burrower[]=[]
  small=new Grid<Burrower>(9)
  constructor(h:Habitat,seed:number){
    const u=random(seed+76339)
    const add=(x:number,z:number,rx:number,rz:number,yaw:number,size:number)=>{
      const id=this.animals.length
      const m:Burrower={x,y:ground(x,z),z,yaw,want:yaw,id,size,speed:0,targetSpeed:0,
        den:{x:rx,z:rz,y:ground(rx,rz)},stride:u(),rest:2.86+u()*6.9,decision:0,
        alarm:-1,noiseAt:0,freeze:-1,turn:0,lift:0,lost:-1,burrow:0}
      this.animals.push(m)
      this.small.add(m)
    }
    // A fallen seed cone beside the cycad. A quiet hunter can get close.
    add(-4.035,16.79,-6.41,17.41,-1.16,1.116)
    add(-3.24,21.64,-4.76,21.68,1.57,.96)
    add(-8.14,12.453,-9.41,12.97,2.1,1.024)
    add(-14.59,22.72,-15.08,23.34,.174,.854)
    for(const [x,z] of [[-89,3],[32,26],[115,23],[-68,-64],[91,49],[7,-23],[21,-16]]){
      for(let j=0;j<4;j++){
        const yaw=u()*TAU,d=2.8+u()*7
        const gx=x+Math.sin(yaw)*d,gz=z+Math.cos(yaw)*d
        if(open(h,gx,gz))add(gx,gz,gx+.42,gz+.481,u()*TAU,.794+u()*.371)
      }
    }
    for(const f of h.food){
      if(f.type!=='fern'||u()>.122||Math.abs(f.x)<20&&Math.abs(f.z)<25)continue
      const a=u()*TAU,r=1.41+1.79*u()
      const x=f.x+Math.sin(a)*r,z=f.z+Math.cos(a)*r
      if(open(h,x,z)&&open(h,f.x,f.z))add(x,z,f.x,f.z,u()*TAU,.77+u()*.419)
    }
  }

  private decide(w:World,m:Burrower){
    const time=w.time
    const base=distance(m,m.den)
    let danger:Animal|undefined,near=Infinity
    for(const a of w.animals){
      if(!a.alive||a.air||Math.abs(a.x-m.x)>9||Math.abs(a.z-m.z)>9)continue
      const d=distance(m,a)
      const sound=a.noise*(1-.5*w.weather.rain-.23*w.weather.thunder)
      const reach=a.kind==='raptor'?1.86+sound*4.8:a.radius+1.03+sound*4.3
      if(d<reach&&d<near){
        danger=a
        near=d
      }
    }
    if(danger){
      if(time>m.alarm){
        // Freeze at a distant rustle. A threat right on top of the animal
        // can flush it immediately, often spoiling a sprinting approach.
        const prepared=m.lift>.284||(m.speed>.4&&Math.abs(angle(bearing(m,danger)-m.yaw))<1)
        m.freeze=time+(near<1.38?.044:(prepared?.129:.287)+.138*hash(m.id,w.ticks))
        m.rest=0
        if(m.noiseAt<time)sound(w,m,.236)
      }
      m.alarm=time+1.77
      m.want=bearing(danger,m)+.413*Math.sin(time*5.91+m.id)
      if(base>.24&&base<5.7&&distance(danger,m.den)>near-.16&&!w.habitat.blocked(m,m.y+.18,m.den,m.den.y+.18,.02)){
        m.want=bearing(m,m.den)
      }
    }
    if(time<m.alarm){
      if(base<.203&&m.speed>.78){
        m.rest=time+5+5*hash(m.id,w.ticks)
        m.alarm=-1
        m.burrow=.001
        m.targetSpeed=0
        return
      }
      m.targetSpeed=m.freeze>time?0:3.88*m.size
    }else if(m.rest>time){
      m.targetSpeed=0
    }else if(base>4.7||m.decision<time){
      const theta=base>4.7?bearing(m,m.den):TAU*hash(m.id,w.ticks)
      m.want=theta
      m.targetSpeed=.423+hash(m.id,w.ticks,2)*.91
      m.decision=time+.898+1.133*hash(w.ticks,m.id)
      if(base<5&&hash(w.ticks,m.id,51)<.43){
        m.rest=time+2.26+hash(m.id,w.ticks)*5.97
        m.targetSpeed=0
      }
    }
    if(m.targetSpeed>0){
      const look=.271+.28*m.targetSpeed
      for(const delta of [0,.68,-.68,1.28,-1.28,1.93,-1.93,2.68]){
        const theta=m.want+delta
        if(!open(w.habitat,m.x+Math.sin(theta)*look,m.z+Math.cos(theta)*look))continue
        m.want=theta
        break
      }
      if(time>m.noiseAt&&m.speed>1.3)sound(w,m,.37)
    }
  }

  update(w:World,dt:number){
    const {time,ticks}=w
    for(const m of this.animals){
      if(m.lost>=0){
        if(!m.meal)continue
        if(time-m.lost>39)m.meal.amount=0
        if(time-m.lost<121||w.observer||distance(m,w.playerAnimal)<58||distance(m.den,w.playerAnimal)<58)continue
        // A new animal emerges from an unobserved, occupied burrow.
        m.lost=-1
        m.burrow=1
        m.rest=time+3.1
        this.small.move(m,m.den.x,m.den.z)
        m.y=m.den.y
        continue
      }
      const close=w.observer||sq(m.x-w.playerAnimal.x)+sq(m.z-w.playerAnimal.z)<34*34
      const next=(ticks+m.id)%(close?5:21)===0
      if(m.burrow>0){
        // Remain under cover if a hunter is still standing over the hole.
        if(m.burrow>.99&&m.rest<=time&&w.animals.some(a=>a.alive&&!a.air&&distance(m,a)<a.radius+2.09)){
          m.rest=time+2.58
        }
        const hidden=m.rest>time
        m.burrow=approach(m.burrow,hidden?1:0,dt*3.1)
        m.speed=0
        continue
      }
      if(next)this.decide(w,m)
      const delta=angle(m.want-m.yaw)
      m.turn=damp(m.turn,clamp(delta*3,-1,1),11,dt)
      m.yaw=angle(m.yaw+clamp(delta,-dt*9.42,dt*9.42))
      m.speed=approach(m.speed,m.targetSpeed*(1-smooth(.62,2.1,Math.abs(delta))),dt*10.4)
      m.lift=damp(m.lift,m.freeze>time?1:m.speed<.12?smooth(.61,.96,Math.sin(time*1.572+m.id))*.48:0,9,dt)
      if(m.speed<.01)continue
      const step=m.speed*dt
      const x=m.x+Math.sin(m.yaw)*step,z=m.z+Math.cos(m.yaw)*step
      const y=ground(x,z)
      if(y<waterLevel(x,w.weather.flood)+.063&&y<m.y||Math.abs(m.y-y)>step*.67+.018||
        w.habitat.solid.near(x,z,2.32,o=>sq(x-o.x)+sq(z-o.z)<sq(o.r+.101))){
        m.speed=0
        m.decision=0
        m.want+=1.38
        m.targetSpeed=0
        continue
      }
      this.small.move(m,x,z)
      m.y=y
      m.stride+=step/(m.size*(.309+.501*smooth(.28,3.8,m.speed)))
    }
  }

  search(w:World,a:Animal,radius:number){
    let best=Infinity,chosen:Burrower|undefined
    this.small.near(a.x,a.z,radius,m=>{
      if(m.lost>=0||m.burrow>.21)return
      const d=distance(m,a),cone=Math.abs(angle(bearing(a,m)-a.yaw))
      const trail=((a.x-m.x)*w.weather.windX+(a.z-m.z)*w.weather.windZ)/Math.max(.1,d)
      if(d>5&&cone>1.91&&m.speed<.61&&trail<.64)return
      const priority=d*(a.prey===m.id?.593:1)+cone*1.34-trail*.84
      if(priority>=best||d>3&&w.habitat.blocked(a,a.eye,m,m.y+.168))return
      chosen=m
      best=priority
    })
    return chosen
  }

  pin(w:World,a:Animal){
    if(w.peaceful||a.hit||a.progress<.631||a.progress>.804)return
    const centre=strikePoint(a)
    let target:Burrower|undefined
    let best=Infinity
    this.small.near(centre.x,centre.z,.47,m=>{
      if(m.lost>=0||m.burrow>.31)return
      const s=Math.sin(m.yaw),c=Math.cos(m.yaw)
      for(const side of [-1,1]){
        const p=strikePoint(a,side)
        const along=clamp((p.x-m.x)*s+(p.z-m.z)*c,-.118*m.size,.126*m.size)
        const dx=m.x+along*s-p.x,dz=m.z+along*c-p.z,dy=m.y+.119*m.size-p.y
        const score=Math.hypot(dx,dz,dy)
        if(score>m.size*.074+a.size*.103||score>=best)continue
        best=score
        target=m
      }
    })
    if(!target)return
    const m:Burrower=target
    if(w.habitat.blocked(a,a.eye,m,m.y+.164))return
    m.lost=w.time
    m.targetSpeed=m.speed=0
    const meal=m.meal??=w.habitat.place('carrion',m.x,m.z,m.y+.094*m.size,1)
    w.habitat.forage.move(meal,m.x,m.z)
    meal.y=m.y+.116*m.size
    meal.amount=1
    meal.source=-m.id-2
    meal.lastBite=w.time
    a.hit=true
    a.goal={x:m.x,y:meal.y,z:m.z}
    a.prey=-1
    a.speed*=.23
    w.emit(a,'hit',.29,a.goal)
    sound(w,m,.52)
  }
}
