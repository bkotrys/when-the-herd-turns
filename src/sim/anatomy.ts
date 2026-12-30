import type { Animal, Aim } from './animal.ts'
import type { Kind } from './species.ts'
import { clamp, mix, smooth } from '../math.ts'

/** Approximate the torso, neck, skull and upper leg separately. The last
 * coordinate is the solid core. The outer envelope can be grazed or bitten.
 * Points are measured along +Z from the rig origin, before pitch and scale. */
type Section = readonly [forward:number, height:number, radius:number, solid:number]
const shapes:Record<Kind,Section[]> = {
  rex:[
    [-1.57,3.2,.83,.68],[-.32,3.16,1.15,.97],[1.13,3.39,1.15,.95],
    [2.28,3.96,.79,.63],[3.25,4.67,.68,.51],[4.02,4.82,.54,.42],
    [.33,1.81,.69,.58],[.09,.73,.46,.39]
  ],
  trike:[
    [-1.47,2,.81,.65],[-.14,2.1,1.12,.98],[1.08,2.11,1.09,.97],
    [2.03,2.69,1.03,.83],[2.67,2.26,.66,.55],[3.19,1.97,.45,.4],
    [-.68,.78,.62,.48],[1.29,.89,.62,.56]
  ],
  brachio:[
    [-2.7,4.35,1.58,1.34],[-.73,4.55,2.19,1.89],[1.37,4.87,1.86,1.68],
    [2.06,2.46,1.21,.97],[-1.85,2,1.14,1.03],[3.41,6.53,1.09,.87],
    [4.23,8.15,.87,.61],[5.16,9.91,.73,.56],[6.02,11.3,.57,.45]
  ],
  anky:[
    [-1.33,1.04,.71,.64],[0,1.04,1.053,.961],[1.13,.97,.78,.712],[1.84,.93,.488,.424],[2.43,.963,.434,.375],
    [-.86,.426,.639,.533],[.887,.427,.676,.56]
  ],
  para:[
    [-1.63,2.74,.65,.567],[-.43,2.51,.946,.849],[.86,2.48,.88,.772],[1.81,2.848,.653,.572],
    [2.41,3.351,.418,.381],[3.3,3.731,.432,.367],[3.778,3.538,.295,.25],[-.781,1.48,.645,.565],
    [-.791,.66,.484,.443],[1.33,1.18,.514,.447]
  ],
  stego:[
    [-1.7,2.431,.713,.62],[-.618,2.394,.967,.85],[.564,2.291,.909,.79],[1.513,2.019,.725,.624],
    [2.347,1.694,.456,.343],[3.218,1.528,.361,.313],[-.881,1.075,.627,.574],[1.124,.898,.621,.51]
  ],
  spino:[
    [-1.587,3.41,.84,.71],[-.267,3.508,1.17,1.018],[1.132,3.51,1.037,.98],[2.253,3.766,.883,.759],
    [3.21,4.41,.678,.571],[4.398,4.947,.621,.549],[5.49,4.644,.431,.384],
    [.293,2.09,.77,.618],[.333,.874,.539,.478]
  ],
  raptor:[[-.23,.57,.142,.118],[0,.58,.178,.147],[.25,.68,.155,.132],[.56,.91,.105,.087]],
  ptera:[[0,.87,.31,.25],[.32,1.03,.21,.15],[.63,1.24,.15,.1]]
}
export interface Volume extends Aim {
  r:number
  core:number
}

export function body(a:Animal,into:Volume[]=[]){
  const src=shapes[a.kind]
  const scale=a.size
  const dx=Math.sin(a.yaw)*scale,dz=Math.cos(a.yaw)*scale
  const incline=Math.sin(a.pitch)
  const low=a.posture*(a.kind==='raptor'?.13:.052)*a.species.chest
  const guard=a.kind==='trike'&&(a.action==='brace'||a.action==='charge')
  const bite=a.action==='bite'?smooth(.28,.44,a.progress)*(1-smooth(.64,.93,a.progress)):0
  for(let i=0;i<src.length;i++){
    let [z,y,r,solid]=src[i]
    if(guard&&i>=3&&i<=5)y-=.51
    if(a.kind==='anky'&&a.action==='brace'&&i<5)y-=.31*smooth(.06,.74,a.elapsed)
    if(a.kind==='rex'&&i>=3&&i<=5){
      const f=(i-2)/3
      solid*=1-bite*.79*f
      z+=bite*.97*f
      y-=bite*(2.03+a.dip)*f
    }
    const p=into[i]??(into[i]={x:0,y:0,z:0,r:0,core:0})
    p.x=a.x+dx*z
    p.y=a.y+(y+z*incline-low)*scale+a.spring
    p.z=a.z+dz*z
    p.r=scale*r
    p.core=scale*solid
  }
  into.length=src.length
  return into
}

export function socket(a:Animal,forward:number,high:number,side=0):Aim {
  return a.at(forward,high+Math.sin(a.pitch)*forward,side)
}

// End of the middle claw measured from the two sweeps in the rig. The
// sharp change in speed at the wrist is appreciable inside a single tick.
const hands=[
  [[1.16,4.42,3.62],[1.09,4.32,3.77],[.97,4.02,4],[.80,3.55,4.19],[.61,2.99,4.25],
   [.43,2.43,4.12],[.28,1.99,3.88],[.18,1.71,3.63],[.15,1.59,3.50],[.14,1.53,3.44],[.14,1.52,3.44]],
  [[-1.36,3.78,3.62],[-1.27,3.81,3.69],[-1.15,3.69,3.84],[-1.01,3.47,4.01],[-.81,3.08,4.15],
   [-.62,2.61,4.16],[-.42,2.14,4.02],[-.28,1.81,3.79],[-.18,1.61,3.57],[-.15,1.54,3.47],[-.14,1.51,3.43]]
]

/** The jaw travels downward, then forward as the lower mandible closes. */
export function strikePoint(a:Animal,side=0) {
  const t=a.progress
  switch(a.action) {
    case 'bite':{
      const opening=smooth(.321,.442,t),close=smooth(.43,.48,t)
      return socket(a,4.22+.56*opening+.32*close-.28*a.dip,3.49-1.11*opening+.09*close-a.dip)
    }
    case 'slash':{
      const later=t>.407
      const table=hands[later?1:0]
      const u=clamp(t*100-(later?49:26),0,10)
      const i=Math.min(9,Math.floor(u))
      const [x,y,z]=table[i],[dx,dy,dz]=table[i+1]
      return socket(a,mix(z,dz,u-i),mix(y,dy,u-i),mix(x,dx,u-i))
    }
    case 'toss':{
      const rise=smooth(.282,.455,t)
      return socket(a,3.62+.42*Math.sin(rise*Math.PI)-.17*rise,.97+3.32*rise,side*.341-.21*rise)
    }
    case 'charge':case 'brace':return socket(a,a.calf?3.34:4.031,1.91,side*.338)
    case 'pounce':{
      const descent=smooth(.596,.714,t)
      return socket(a,.731-.386*descent,.713-.654*descent+a.spring/a.size,side*.071)
    }
    case 'sweep':return tailPoint(a,1)
    case 'fish':return a.at(.907-.07*a.dip,.078-.089*a.dip,a.scoop)
    default:return socket(a,a.species.muzzle,a.species.eye*.86)
  }
}

// Samples of the actual distal tail through its fast sweep. Interpolating
// independent joints keeps the swept arc curved instead of cutting the corner.
const sweep=[
  [.24,1.67,-5.80,2.84,-6.69,5.52,-7.54],
  [.32,1.31,-5.99,2.36,-7.02,4.96,-8.07],
  [.36,-.18,-6.49,-.13,-8,.75,-10.61],
  [.40,-1.73,-5.79,-2.78,-6.85,-4.43,-9.18],
  [.45,-2.38,-5.18,-3.86,-5.35,-6.66,-4.71],
  [.5,-2.38,-5.17,-3.88,-5.23,-6.25,-3.7],
  [.6,-2.13,-5.43,-3.6,-5.73,-6.16,-4.56],
  [.69,-1.32,-5.99,-2.4,-7.08,-5.1,-7.68],
  [.8,-.25,-6.28,-.48,-7.69,-1.2,-10.35]
]
export function tailPoint(a:Animal,i:number){
  const t=a.progress
  let k=1
  while(k<sweep.length-1&&t>sweep[k][0])k++
  const prev=sweep[k-1],next=sweep[k]
  const u=clamp((t-prev[0])/(next[0]-prev[0]))
  const x=mix(prev[1+i*2],next[1+i*2],u)
  const z=mix(prev[2+i*2],next[2+i*2],u)
  return socket(a,z,3.67-i*.46,x)
}

const scratch:Volume[][]=[]
/** Symmetric solver. Resolve only the most penetrating sections of each pair
 * once per pass so overlapping pieces of one skeleton cannot compound a shove. */
export function separate(animals:Animal[]) {
  for(const a of animals){
    if(a.alive)body(a,scratch[a.id]??=[])
  }
  for(let i=1;i<animals.length;i++){
    const a=animals[i]
    if(!a.alive)continue
    for(let j=0;j<i;j++){
      const b=animals[j]
      if(!b.alive)continue
      const dx=a.x-b.x,dz=a.z-b.z
      const reach=a.species.muzzle*a.size+b.species.muzzle*b.size+1.6
      if(Math.abs(dx)>reach||Math.abs(dz)>reach||a.y>b.eye+1||b.y>a.eye+1)continue
      let gap=0,nx=0,nz=0
      for(const ca of scratch[i])for(const cb of scratch[j]){
        const r=ca.core+cb.core
        const dy=ca.y-cb.y
        if(Math.abs(dy)>r)continue
        const x=ca.x-cb.x,z=ca.z-cb.z
        const d2=x*x+z*z
        const max=r*r-dy*dy
        if(d2>=max)continue
        const d=Math.sqrt(d2)
        const penetration=Math.sqrt(max)-d
        if(penetration<=gap)continue
        gap=penetration
        nx=d>.001?x/d:1
        nz=d>.001?z/d:0
      }
      if(gap<=0)continue
      const wa=a.mass*(a.action==='brace'?4:1),wb=b.mass*(b.action==='brace'?4:1)
      const push=Math.min(gap+.002,.18)
      const shiftA=wb/(wa+wb)*push,shiftB=push-shiftA
      a.x+=nx*shiftA;a.z+=nz*shiftA
      b.x-=nx*shiftB;b.z-=nz*shiftB
      body(a,scratch[i])
      body(b,scratch[j])
      const limit=(v:Animal,dot:number)=>{
        if(dot*Math.sign(v.speed)>.48&&Math.abs(v.speed)>.1){
          v.speed*=.46
          v.collision=.095
        }
      }
      limit(a,-Math.sin(a.yaw)*nx-Math.cos(a.yaw)*nz)
      limit(b,Math.sin(b.yaw)*nx+Math.cos(b.yaw)*nz)
    }
  }
}
