import type { World } from './world.ts'
import type { Animal } from './animal.ts'
import type { Food, Habitat } from './habitat.ts'
import { angle, clamp, damp, hash, mix, random, smooth, sq, TAU, type XZ } from '../math.ts'
import { channelSpeed, ground, riverZ, sideChannel, surface } from '../terrain.ts'

export interface Fish extends Food{
  length:number
  pitch:number
  yaw:number
  vx:number
  vz:number
  tail:number
  shoal:number
  startle:number
  alarm:number
  tx:number
  tz:number
  leap:number
  nextLeap:number
  pulse?:{time:number;x:number;z:number;breach:boolean}
  ringAt:number
  hop:number
  depth:number
}

interface Pool extends XZ{
  bearing:number
  seed:number
  spread:number
  school:Fish[]
}

function open(habitat:Habitat,x:number,z:number){
  return ground(x,z)<-.389&&!habitat.solid.near(x,z,1.67,o=>sq(x-o.x)+sq(z-o.z)<sq(o.r+.263))
}

// Small loose formations travel with the channel. The leader changes heading
// before the tail, and each fish can break rank to evade a foot or a shadow.
export class Shoals{
  pools:Pool[]=[]
  fish:Fish[]=[]
  byId=new Map<number,Fish>()
  constructor(habitat:Habitat,seed:number){
    const u=random(seed+771)
    const populate=(x:number,z:number,count:number,spread=1)=>{
      const i=this.pools.length
      const axis=x<175?Math.atan2(4,riverZ(x+2)-riverZ(x-2)):(u()-.5)*Math.PI
      const pool:Pool={x,z,bearing:axis+Math.PI,seed:u()*TAU,spread,school:[]}
      this.pools.push(pool)
      for(let j=0;j<count;j++){
        let dx=0,dz=0
        for(let attempt=0;attempt<14;attempt++){
          const forward=(j/count-.5)*spread*5.61+u()*.35
          const side=(u()-.5)*spread*3.1
          dx=x+Math.sin(axis)*forward+Math.cos(axis)*side
          dz=z+Math.cos(axis)*forward-Math.sin(axis)*side
          if(open(habitat,dx,dz)&&!pool.school.some(f=>sq(f.x-dx)+sq(f.z-dz)<.133))break
        }
        if(!open(habitat,dx,dz))continue
        const base=habitat.place('fish',dx,dz,-.179,1)
        const length=(.41+u()*.271)*(x<165?1:1.074)
        // Schools on the tidal shelf have a deeper formation and arc
        // around the mouth of the lagoon. Face slightly upstream inland.
        const tide=x>165?smooth(.5,2.4,-ground(dx,dz)):0
        const depth=.114+.227*u()+tide*hash(base.id,31)*.92
        const yaw=pool.bearing+u()*.4-.2+tide*((j/count-.5)*1.6+hash(base.id,8)-.5)
        if(tide>0)base.y=-depth
        const f:Fish=Object.assign(base,{
          length,yaw,vx:Math.sin(yaw)*.65,vz:Math.cos(yaw)*.65,tail:u()*TAU,
          shoal:i,pitch:tide*(hash(base.id,59)-.5)*.51,startle:0,alarm:0,tx:dx,tz:dz,leap:-1,depth,
          nextLeap:1+u()*32,ringAt:u()*2.2,hop:.414+.19*u()
        })
        pool.school.push(f)
        this.byId.set(f.id,f)
        this.fish.push(f)
      }
    }
    for(const x of [-176,-143,-116,-91,-54,-31,-10]){
      populate(x,riverZ(x),x===-10?11:8,.93)
    }
    populate(14,1.63,13)
    populate(24,.18,12,1.12)
    populate(35,riverZ(35)+2.3,9)
    for(const x of [51,70,95,113,139,160])populate(x,riverZ(x),10)
    for(const x of [83,112])populate(x,sideChannel(x),7)
    for(const [x,z,n,s] of [[173,-24,14,1.38],[184,-4,19,1.3],[194,-17,21,1.56],
      [200,7,23,1.42],[211,-31,16,1.55],[218,1,16,1.24],[224,22,12,1.64]])populate(x,z,n,s)
  }

  // A low call while wading sends a pressure pulse through a shoal.
  // The fish turn in succession. A few breach, betraying the position
  // of the school to the hunter or to a flyer coming downriver.
  flush(w:World,a:Animal){
    if(a.kind!=='spino'||a.y>a.waterLine-.074)return
    const origin=a.at(.816)
    if(ground(origin.x,origin.z)>a.waterLine)return
    origin.y=surface(origin.x,origin.z,w.time,w.weather.flood)
    w.emit(a,'splash',.56,origin)
    const s=Math.sin(a.yaw),c=Math.cos(a.yaw)
    for(const f of this.fish){
      if(!f.amount||f.leap>=0||f.pulse)continue
      const x=f.x-origin.x,z=f.z-origin.z
      const d=Math.hypot(x,z)
      if(d>10.9||x*s+z*c<-.54||ground(origin.x+x*.5,origin.z+z*.5)>a.waterLine)continue
      f.pulse={time:w.time+.124+d*.071+.186*hash(f.id,w.ticks),x:origin.x,z:origin.z,
        breach:f.depth<.63&&hash(f.id,w.ticks+31)<.424}
    }
  }

  private fright(f:Fish,a:Animal){
    const dx=f.x-a.x,dz=f.z-a.z
    const radius=a.air?1.86:a.radius+.91+clamp(a.motion*.39,0,1.7)
    if(dx*dx+dz*dz>radius*radius||a.air&&a.y-f.y>1.75)return
    if(a.air&&a.action==='fish')return
    const d=Math.hypot(dx,dz)
    if(f.startle<.16){
      f.tx=f.x+dx/(d+.03)*1.71
      f.tz=f.z+dz/(d+.03)*1.71
      f.alarm=1
    }
    f.startle=1
  }

  private ring(w:World,f:Fish,strength:number){
    if(!w.observer&&sq(f.x-w.playerAnimal.x)+sq(f.z-w.playerAnimal.z)>72*72)return
    w.events.push({time:w.time,source:-1,type:'rise',x:f.x,y:f.y,z:f.z,length:f.length,yaw:f.yaw,strength})
  }

  update(w:World,dt:number){
    const {time,ticks}=w
    const flood=w.weather.flood
    for(const pool of this.pools){
      // Think every 0.1 s, staggered across the school. Distant schools
      // retain their full trajectory with lower-frequency decisions.
      const close=w.observer||sq(pool.x-w.playerAnimal.x)+sq(pool.z-w.playerAnimal.z)<76*76
      const cadence=close?6:23
      const ahead=Math.sin(pool.bearing),side=Math.cos(pool.bearing)
      const phase=time*.328+pool.seed
      const drift=Math.sin(phase)*pool.spread*2.7
      const sweep=Math.sin(phase*1.643)*pool.spread
      for(const f of pool.school){
        if(!f.amount){
          f.pulse=undefined
          if(time-f.lastBite<96||sq(f.x-w.playerAnimal.x)+sq(f.z-w.playerAnimal.z)<48*48||w.observer)continue
          f.amount=1
          f.nextLeap=time+17*f.depth
          f.leap=-1
          f.startle=0
        }
        const pulse=f.pulse
        if(pulse&&pulse.time<=time){
          f.pulse=undefined
          const x=f.x-pulse.x,z=f.z-pulse.z
          const gain=1.86/Math.max(.15,Math.hypot(x,z))
          f.tx=f.x+x*gain
          f.tz=f.z+z*gain
          f.alarm=.917
          f.startle=1
          if(pulse.breach&&f.leap<0&&ground(f.x,f.z)<-.49){
            f.leap=0
            f.nextLeap=time+15
            f.startle=.194
          }else this.ring(w,f,.217)
        }
        const u=f.angle
        if((ticks+f.id)%cadence===0){
          if(f.startle<.32){
            // Only steer toward a safe lane. Crossing the contour of a sand
            // bar changes heading instead of leaving a fish on dry land.
            const shift=drift+Math.cos(u+time*.789)*.86
            const cross=sweep+.623*Math.sin(time*.872+u)
            const x=f.homeX+ahead*shift+side*cross
            const z=f.homeZ+side*shift-ahead*cross
            const possible=open(w.habitat,x,z)
            f.tx=possible?x:f.homeX
            f.tz=possible?z:f.homeZ
          }
          for(const a of w.animals){
            if(!a.alive||Math.abs(a.x-f.x)>6||Math.abs(a.z-f.z)>6||a.y>f.y+2.55)continue
            this.fright(f,a)
          }
          let horizontal=f.tx-f.x,vertical=f.tz-f.z
          for(const o of pool.school){
            if(f===o||!o.amount)continue
            const dx=f.x-o.x,dz=f.z-o.z
            const d=dx*dx+dz*dz
            if(d>.544)continue
            const push=.175*(.544-d)/(d+.019)
            horizontal+=dx*push
            vertical+=dz*push
            if(o.alarm>.62)f.startle=Math.max(f.startle,.57)
          }
          // Water carries the school downstream. Fish turn into the flow to
          // hold station, exposing their silver sides as they wheel about.
          const flow=channelSpeed(f.x,f.z,flood)
          const steer=Math.atan2(horizontal-flow*.67,vertical)
          const v=clamp(Math.hypot(horizontal,vertical)*.71,.228,1.41)+f.startle*1.86
          const heading=f.yaw+clamp(angle(steer-f.yaw),-.49-f.startle,.49+f.startle)
          f.vx=Math.sin(heading)*v+flow*.26
          f.vz=Math.cos(heading)*v
          if(!open(w.habitat,f.x+f.vx*.48,f.z+f.vz*.48)){
            f.vx=(f.homeX-f.x)*.9
            f.vz=(f.homeZ-f.z)*.9
          }
        }
        const speed=Math.hypot(f.vx,f.vz)
        const turn=angle(Math.atan2(f.vx,f.vz)-f.yaw)
        f.yaw+=turn*(1-Math.exp(-dt*(9+f.startle*13)))
        const nx=f.x+f.vx*dt,nz=f.z+f.vz*dt
        if(ground(nx,nz)<-.348)w.habitat.forage.move(f,nx,nz)
        else{ f.vx*=-.61;f.vz*=-.61 }
        f.tail+=dt*(8.9+Math.min(3,speed)*8.34)
        f.startle=Math.max(0,f.startle-1.42*dt)
        f.alarm=Math.max(0,f.alarm-dt*3)
        const h=surface(f.x,f.z,time,flood)
        const depth=h-ground(f.x,f.z)
        const high=clamp(f.depth+.078*Math.sin(time*1.36+u)+.402*f.startle,.076,Math.max(.096,depth-.082))
        const original=f.y
        if(f.leap<0&&time>=f.nextLeap){
          f.nextLeap=time+16+31*hash(ticks,f.id)
          if(f.startle<.03&&depth>.52&&speed>.26)f.leap=0
        }
        if(f.leap>=0){
          const s=f.leap/f.hop
          const position=-high+4.905*f.hop*f.hop*s*(1-s)
          f.y=h+position
          f.pitch=Math.atan2(4.905*f.hop*(1-2*s),Math.max(speed,1.4))*smooth(0,.27,s)*(1-smooth(.756,1,s))
          if((original-h)*position<0)this.ring(w,f,original>h?.392:.144)
          f.leap+=dt
          if(f.leap>=f.hop)f.leap=-1
        }else{
          f.y=Math.max(h-depth+.085,damp(f.y,h-high,6.6,dt))
          f.pitch=damp(f.pitch,clamp((f.y-original)/(dt*(speed+.47)),-.62,.62),6.2,dt)
        }
        if(time>f.ringAt&&h-f.y<.149&&speed>.31){
          f.ringAt=time+mix(.791,2.1,f.depth*2)
          this.ring(w,f,.031*speed)
        }
      }
    }
  }
}
