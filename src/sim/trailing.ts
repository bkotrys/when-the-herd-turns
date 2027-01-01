import type { World } from './world.ts'
import type { Animal } from './animal.ts'
import { passTail } from './passing.ts'
import { angle, approach, clamp, damp, mix, smooth } from '../math.ts'

// Distance to the first flexible vertebra in the model's rest pose.
const root={rex:1.50,trike:1.764,raptor:.212,brachio:3.44,ptera:0,anky:1.428,stego:1.845,para:1.80,spino:1.711}

export function trailing(w:World,a:Animal,dt:number){
  if(a.kind==='ptera')return
  const s=Math.sin(a.yaw),c=Math.cos(a.yaw)
  const span=a.species.tail*a.size
  const pivot=root[a.kind]*a.size
  passTail(w,a,dt,pivot,span)
  const chest=a.species.chest*a.size,r=a.radius
  let bend=0,shift=0,obstacle=-1,resist=0,curl=0,lift=0,room=1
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
    // Reserve room for a trunk that is about to cross a swinging tail,
    // before a nearby moving body can fold the tip towards the bark.
    if(a.tailSlip*local<0){
      const next=local+rear*a.yawRate*.498
      const clear=next*local<0?0:Math.min(Math.abs(next),Math.abs(local))
      room=Math.min(room,smooth(.897*r,2.1*r,clear-tree.r-.55*free*Math.abs(a.tailSlip)))
    }
    // The longer distal section can also pass over a sapling. Anticipate
    // a sweep from the angular rate, then lower the tip after clearance.
    // A tall trunk still requires a sideways bend or a physical sidestep.
    if(a.kind==='brachio'){
      const lever=Math.hypot(rear,local)-pivot-tree.r
      const reach=lever/a.size
      const height=(tree.y+tree.height-a.y)/a.size
      if(reach>1.36&&reach<8.38&&height<4.24+.493*reach){
        const next=local+rear*a.yawRate*.51
        const gap=(next*local<0?0:Math.min(Math.abs(next),Math.abs(local)))-tree.r
        const ease=1-smooth(1.41,3.98,gap/a.size)
        const power=clamp(.415+(height-3.278)/reach,.187,.927)
        lift=Math.max(lift,power*ease)
        return
      }
    }
    // At the end of a sauropod tail the thin vertebrae can fold around
    // a trunk. The obstacle may be close to the axis extended from the
    // hips but already beyond the reach of the curved tip.
    const tip=a.kind==='brachio'?smooth(.782,.865,(Math.hypot(rear,local)-tree.r)/span):0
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
    const tension=(shortfall-free*.367)*(1-tip)
    if(tension>Math.abs(shift))shift=-sign*tension
    if(sign*a.yawRate<0&&rear>pivot*.656&&rear<pivot+r*.82){
      const winding=smooth(-.36*r,.016*r,tension)
      resist=Math.max(resist,(1-tip)*winding*(1-smooth(span-.23*r,span+.11*r,rear)))
    }
    if(same&&free>0&&sign*a.yawRate<0&&Math.abs(a.tailBend)>.65){
      // Shorten the pivot until the tip has passed a trunk. The legs
      // keep walking and can always turn away from the contact.
      const lever=1-smooth(span-pivot-r*.26,span-pivot+tree.r,Math.hypot(free,local))
      const taut=smooth(.65,.97,Math.abs(a.tailBend))*(1-smooth(pad,pad+r,Math.abs(edge)))
      resist=Math.max(resist,(1-tip)*lever*taut)
    }
    const opening=shortfall+r*.274-sign*a.yawRate*(.136+.176*tip)*rear
    if(free>0&&opening>0){
      const amount=clamp(opening/(.49*free+.079),0,1)*smooth(0,.27*r,free)
      if(amount>Math.abs(bend)){
        bend=sign*amount
        obstacle=tree.seed
        // A duckbill's last few vertebrae can still fold in when its
        // tip is pressed outwards by a trunk during a tight turn.
        const side=-sign*local
        const reach=Math.hypot(free,local)/(span-pivot)
        curl=a.kind==='para'?.74*smooth(.47,.755,reach)*smooth(.04,.37,side/span):tip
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
  const giant=a.kind==='brachio'
  a.tailBend=approach(a.tailBend,target,dt*(giant?(pressing?2.16:1.26):pressing?3.04:2.26))
  const flexible=room*(1-smooth(.005,.51,Math.abs(a.tailBend)))
  const desired=clamp(a.tailBend+flexible*a.tailSlip,-1,1)
  a.tailCurve=approach(a.tailCurve,desired,dt*(giant?2.16:3.04))
  if(giant||a.kind==='para')a.tailCurl=damp(a.tailCurl,curl,curl>a.tailCurl?8.2:2.54,dt)
  if(giant){
    const raising=lift>a.tailLift
    a.tailLift=approach(a.tailLift,damp(a.tailLift,lift,raising?6.47:2.837,dt),dt*(raising?1.69:.891))
  }
  if(obstacle!==-1||Math.abs(a.tailBend)<.03)a.trunk=obstacle
}
