import type { World } from './world.ts'
import type { Animal } from './animal.ts'
import { angle, approach, clamp, damp, mix, smooth } from '../math.ts'

// Distance to the first flexible vertebra in the model's rest pose.
const root={rex:1.50,trike:1.764,raptor:.212,brachio:3.44,ptera:0,anky:1.428,stego:1.845,para:1.80,spino:1.711}

export function trailing(w:World,a:Animal,dt:number){
  if(a.kind==='ptera')return
  const s=Math.sin(a.yaw),c=Math.cos(a.yaw)
  const span=a.species.tail*a.size
  const pivot=root[a.kind]*a.size
  const chest=a.species.chest*a.size,r=a.radius
  let bend=0,shift=0,obstacle=-1,resist=0
  const x=a.x-s*span*.54,z=a.z-c*span*.54
  w.habitat.solid.near(x,z,span*.53+r+2.25,tree=>{
    if(tree.type==='log'||tree.type==='stump'||tree.type==='boulder')return
    const dx=tree.x-a.x,dz=tree.z-a.z
    const rear=-dx*s-dz*c
    if(rear<r*.42||rear>span+tree.r+.66*r)return
    if(tree.y+tree.height<a.y+chest*.66||tree.y>a.y+1.23*chest)return
    const free=Math.max(0,rear-pivot)
    const t=clamp(free/(span-pivot))
    const local=dx*c-dz*s
    const pad=tree.r+r*mix(.83,.169,t)+.076
    const padding=pad*(1-smooth(span+tree.r*.23,span+tree.r+.66*r,rear))
    // Measure clearance perpendicular to the bent tail. A linear lateral
    // offset changes sides too early as the turn approaches a right angle.
    const same=tree.seed===a.trunk
    const flex=same?a.tailBend*mix(.59,.972,smooth(0,.61,t)):0
    const edge=local*Math.cos(flex)+free*Math.sin(flex)
    const sign=Math.sign(edge||1)
    // The thin end can bend, the sacrum cannot. Give the hips room
    // using the same lateral clearance regardless of turn direction.
    const shortfall=padding-sign*local
    const tension=shortfall-free*.367
    if(tension>Math.abs(shift))shift=-sign*tension
    if(sign*a.yawRate<0&&rear>pivot*.656&&rear<pivot+r*.82){
      const winding=smooth(-.36*r,.016*r,tension)
      resist=Math.max(resist,winding*(1-smooth(span-.23*r,span+.11*r,rear)))
    }
    if(same&&free>0&&sign*a.yawRate<0&&Math.abs(a.tailBend)>.65){
      // Shorten the pivot until the tip has passed a trunk. The legs
      // keep walking and can always turn away from the contact.
      const lever=1-smooth(span-pivot-r*.26,span-pivot+tree.r,Math.hypot(free,local))
      const taut=smooth(.65,.97,Math.abs(a.tailBend))*(1-smooth(pad,pad+r,Math.abs(edge)))
      resist=Math.max(resist,lever*taut)
    }
    const opening=shortfall+r*.274-sign*a.yawRate*.136*rear
    if(free>0&&opening>0){
      const amount=clamp(opening/(.49*free+.079),0,1)*smooth(0,.27*r,free)
      if(amount>Math.abs(bend)){
        bend=sign*amount
        obstacle=tree.seed
      }
    }
  })
  if(resist>0&&a.action!=='pounce'&&a.action!=='sweep'){
    const recover=a.yawRate*resist*.41
    a.yaw=angle(a.yaw-recover*dt)
    a.yawRate-=recover*.41
  }
  if(shift&&a.action!=='pounce'&&a.action!=='sweep'){
    const limit=dt*Math.min(3.12,Math.abs(a.yawRate)*pivot+.36*a.motion+.28*r)
    const amount=clamp(shift,-limit,limit)
    a.x+=amount*c
    a.z-=amount*s
  }
  a.tailLag=damp(a.tailLag,clamp(a.yawRate,-1.7,1.7),6.83,dt)
  const pressing=Math.abs(bend)>Math.abs(a.tailBend)
  const target=damp(a.tailBend,bend,pressing?16:6.1,dt)
  a.tailBend=approach(a.tailBend,target,dt*(pressing?3.04:2.26))
  if(obstacle!==-1||Math.abs(a.tailBend)<.03)a.trunk=obstacle
}
