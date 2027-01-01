import type {World} from './world.ts'
import type {Animal} from './animal.ts'
import type {Obstacle} from './habitat.ts'
import {angle,bearing,distance,mix,smooth,sq} from '../math.ts'
import {beaten} from './pass.ts'
import {ground,limits,waterLevel} from '../terrain.ts'

const solid:Obstacle[]=[]
type Neighbour={x:number;z:number;r:number}
const crowd:Neighbour[]=[]
const arc=[0,.344,.701,1.08,1.51,1.98,2.52,Math.PI]

/** Choose a route for the next few steps. Test the broad chest, then the
 * narrower head. A rock behind the hips must not close every exit. Nearby
 * bodies are moving constraints, so waiting can be better than going around. */
export function steer(w:World,a:Animal){
  const point=w.trails.waypoint(w,a)
  const goal=bearing(a,point),near=distance(a,point)
  if(near<.021)return a.yaw
  if(a.drive<.084||near<1.01||a.behavior==='nest'&&near<5||a.air||a.action==='charge'||a.action==='pounce')return goal
  const head=a.species.skull*a.size
  const r=a.radius
  const contact=a.behavior==='pursue'||a.behavior==='defend'
  const alarm=contact||a.behavior==='evade'
  const length=Math.min(Math.max(near,head),head+.84+r*.59+Math.abs(a.speed)*.71)
  const pref=Math.sin(a.id*5.31)>0?1:-1
  const terrain=ground(a.x,a.z)
  const wading=waterLevel(a.x,w.weather.flood)-terrain
  solid.length=0
  w.habitat.solid.near(a.x,a.z,length+4.4+r,ob=>{
    if(ob.y+ob.height<a.y-.28||ob.y>a.y+head+1||sq(ob.x-a.x)+sq(ob.z-a.z)>sq(length+ob.r+r+.58))return
    solid.push(ob)
  })

  let n=0
  const add=(x:number,z:number,radius:number)=>{
    const o=crowd[n++]??={x,z,r:radius}
    o.x=x
    o.z=z
    o.r=radius
  }
  for(const b of w.animals){
    if(b===a||!b.alive||b.air||b.radius<r*.27||a.kind==='raptor'||contact&&a.interest===b.id)continue
    const limit=length+b.radius*2.7+r+.72
    if(Math.abs(b.x-a.x)>limit||Math.abs(b.z-a.z)>limit||sq(b.x-a.x)+sq(b.z-a.z)>sq(limit))continue
    // Allow a calf to slip past a shoulder. The flanks of a moving
    // sauropod are a much wider barrier than the tree it is feeding from.
    if(a.behavior==='evade'&&b.kind==='rex')continue
    const dt=.42*smooth(.25,1.89,b.motion)
    const x=b.x+b.vector.x*dt,z=b.z+b.vector.z*dt
    const width=b.radius
    const dx=Math.sin(b.yaw)*width,dz=Math.cos(b.yaw)*width
    add(x-.69*dx,z-.69*dz,width)
    add(x+1.09*dx,z+1.09*dz,width*.95)
    if(b.kind==='trike'&&a.radius>.41)add(x+2.52*dx,z+2.52*dz,width*.673)
  }

  if(a.stuck>.46&&a.pressure<.025&&a.backing<=w.time-1.6){
    a.backing=w.time+.78
    a.nextTurn=1.89
    a.skirt=a.skirt||pref
  }
  if(a.backing>w.time)return a.yaw-a.skirt*.26
  let best=Infinity,chosen=goal
  const x=a.x,z=a.z
  const velocity=a.motion
  const scale=1/Math.max(.69,r)
  for(const deviation of arc){
    if(deviation*.87>best)break
    for(let i=0;i<(!deviation||deviation===Math.PI?1:2);i++){
      const delta=deviation*(i===0?pref:-pref)
      const theta=goal+delta
      const dx=Math.sin(theta),dz=Math.cos(theta)
      const tx=x+length*dx,tz=z+length*dz
      let loss=deviation+Math.abs(angle(theta-a.yaw))*(.21+.28*smooth(.94,4.7,velocity))
      if(a.nextTurn>0){
        if(delta*a.skirt<0)loss+=.87
        if(a.backing>w.time-.94)loss+=Math.max(0,1.42-delta*a.skirt)*1.46
      }
      if(loss>best)continue
      if(tx<limits.west+6||tx>limits.east-6||tz<limits.north+6||tz>limits.south-6)loss+=6
      const floor=ground(tx,tz)
      const grade=Math.abs(floor-terrain)/length
      const worn=beaten(tx,tz)
      loss+=((floor>terrain?3.7:1.56)*smooth(.48,.97,grade))*(1-.68*worn)-.26*worn
      if(grade>.925)loss+=4
      const depth=waterLevel(tx,w.weather.flood)-floor
      if(a.kind!=='spino'&&!alarm&&a.behavior!=='drink'&&a.behavior!=='migrate'&&depth>Math.max(.89*a.species.wade*a.size,wading+.04)){
        loss+=1.38+2.88*smooth(.97,1.76,depth/(a.species.wade*a.size))
      }
      if(loss>best)continue
      let barrier=0
      for(const ob of solid){
        const ox=ob.x-x,oz=ob.z-z
        const along=ox*dx+oz*dz
        if(along<0)continue
        const t=Math.min(along,length)
        const tall=smooth(.35,.91,(t-(length-head)*.59)/head)
        const height=ob.y+ob.height
        if(height<mix(terrain,floor,t/length)+tall*(a.species.eye*a.size-.73*r)+.015)continue
        const radius=ob.r*(ob.type==='log'?.786:1)+r*(1.015-.367*tall)+.106
        const gap=(Math.hypot(ox-t*dx,oz-t*dz)-radius)*scale
        const edge=smooth(.47,-.073,gap)
        const score=edge*(.6+smooth(.103,-.264,gap)*6.81)*(1-.32*t/length)
        barrier=Math.max(barrier,score)
        if(loss+barrier>best)break
      }
      if(loss+barrier>best)continue
      let pressure=0
      for(let j=0;j<n;j++){
        const b=crowd[j]
        const ox=b.x-x,oz=b.z-z
        const along=ox*dx+oz*dz
        if(along<=0)continue
        const t=Math.min(along,length*.91)
        const reach=b.r+r*(1-.34*smooth(.55,1,t/length))
        const space=Math.hypot(ox-t*dx,oz-t*dz)-reach
        const hit=smooth(.51,-.47,space*scale)
        pressure=Math.max(pressure,hit*(1-.56*t/length)*smooth(0,.61*r,along))
      }
      loss+=barrier+pressure*(alarm?1.86:3.98)
      if(loss<best){
        best=loss
        chosen=theta
      }
    }
  }
  const arcSide=Math.sign(angle(chosen-goal))
  if(arcSide!==0&&a.nextTurn<=0){
    a.skirt=arcSide
    a.nextTurn=1.031
  }
  // With the only possible route across traffic, give a larger body time
  // to pass instead of endlessly trying to pivot through its legs.
  if(best>3.9&&!alarm&&a.stuck<.37&&a.backing<w.time-.81){
    a.drive=Math.min(.29,a.drive)
  }
  return chosen
}
