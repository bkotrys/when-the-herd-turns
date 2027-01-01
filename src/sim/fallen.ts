import type {Animal,Control} from './animal.ts'
import type {Kind} from './species.ts'
import type {Volume} from './anatomy.ts'
import {angle,clamp,smooth} from '../math.ts'

// Vertical distance from the underside of the trunk to the lowest animated
// point in the uncorrected final pose. In three rigs that point was the tail.
export const restDepth={rex:.586,trike:.014,raptor:.204,brachio:.357,ptera:.165,anky:-.081,para:.148,stego:.624,spino:1.074}
export function restIncline(a:Animal,elevation:(x:number,z:number)=>number){
  const span=.84*a.radius
  const sample=(d:number,s:number)=>{
    const p=a.at(d/a.size,0,s/a.size)
    return elevation(p.x,p.z)
  }
  const pitch=Math.atan2(sample(span,0)-sample(-span,0),2*span)
  const roll=Math.atan2(sample(0,span)-sample(0,-span),2*span)
  return {pitch:-clamp(pitch,-.62,.62),roll:clamp(roll,-.487,.487)}
}

// Positions across, up and along the animal at the end of its authored
// fall, followed by the core radius. The neck rolls away from the hips.
// Leave toes, feathers, the thin tail tip and horns free of solid volumes.
type Section=readonly [number,number,number,number]
const resting:Record<Kind,Section[]>={
  rex:[[-.33,.81,-2.36,.636],[-.33,1.04,-1.34,.922],[-.29,1.05,-.13,1.05],[-.27,1.04,1.12,.969],
    [-.86,.94,2.13,.809],[-1.59,.841,3.15,.773],[-1.55,.604,3.93,.493],
    [1.01,.917,.22,.673],[1.84,.77,.294,.533],[2.5,.638,.935,.536]],
  trike:[[.188,.407,-3.39,.26],[.023,.557,-2.671,.399],[-.16,.71,-1.91,.612],[-.25,.931,-.97,.944],[-.17,.947,.16,.985],[-.124,1.,1.26,.993],
    [-.31,.937,2.27,.877],[-.1,.619,3.034,.414],[-1.17,1.26,1.947,.51],
    [.986,.85,-.618,.52],[1.636,.701,-.51,.523],[1,.81,1.077,.542],[1.724,.711,1.168,.527]],
  brachio:[[.12,1.17,-4.24,1.082],[-.43,1.622,-2.86,1.512],[-.62,1.79,-.914,1.941],
    [-1.174,1.88,1.09,1.932],[-2.08,1.59,2.73,1.204],[-3.29,1.27,3.82,.898],
    [-4.47,1.04,4.77,.739],[-5.688,.919,5.48,.629],[-6.74,.787,5.94,.681],
    [1.74,1.25,1.32,1.01],[3.14,1.22,1.77,.997],[1.61,1.31,-1.47,.986],[3.114,1.316,-1.312,.94]],
  spino:[[-.41,.84,-2.91,.582],[-.384,.98,-1.78,.815],[-.313,1.05,-.573,1.029],[-.31,1.08,.7,1.078],
    [-.463,1.088,1.93,.992],[-.87,1.01,2.93,.722],[-1.46,.86,4.072,.637],[-1.24,.519,5.137,.421],
    [-1.22,1.46,.11,.866],[-2.331,1.31,.04,.624],[1.32,.81,.39,.721],[2.065,.81,.63,.617],
    [2.77,.77,1.257,.506],[1.23,.99,2.669,.537],[1.76,.947,3.11,.374]],
  // The overturned clubtail is tall but narrow. Keep a gap between
  // its four folded legs for a low head approaching the exposed side.
  anky:[[-.18,.88,-1.51,.49],[-.24,.634,-.701,.56],[-.25,.78,.024,.604],[-.24,.623,.715,.56],[-.19,.87,1.43,.523],
    [-.215,1.572,-.75,.544],[-.26,1.853,-.062,.608],[-.189,1.66,.711,.516],[-.11,.717,1.949,.45],
    [.585,.468,-.799,.23],[.578,.424,.839,.23],[.589,1.63,-.69,.195],[.604,1.494,.863,.212]],
  para:[[-.246,.761,-1.88,.591],[-.278,.826,-.787,.803],[-.164,.902,.273,.886],[-.158,.851,1.314,.737],
    [-.569,.746,2.193,.54],[-1.04,.571,3.12,.484],[-1.67,1.112,2.44,.362],
    [.94,.64,-.51,.461],[1.811,.622,-.408,.493],[1.114,.758,1.156,.408],[1.926,.638,1.364,.426]],
  stego:[[-.112,.698,-1.85,.682],[-.226,.872,-.79,.815],[-.06,.888,.243,.922],[.275,.734,1.302,.749],
    [.734,.59,2.24,.481],[1.022,.398,2.963,.337],
    [1.041,.858,-.724,.556],[1.741,.706,-.545,.489],[1.125,.82,1.095,.523],[1.84,.706,1.127,.493]],
  raptor:[[-.058,.132,-.184,.134],[-.051,.131,.03,.146],[-.089,.128,.241,.124],[.205,.108,.086,.114],[.387,.091,.153,.092]],
  ptera:[[-.166,.26,-.176,.227],[-.264,.293,.154,.231],[-.523,.279,.523,.188],[.169,.234,.058,.203],[-.182,.434,-.479,.174]]
}

export function fallen(a:Animal,into:Volume[]=[],predict=false){
  const sections=resting[a.kind],s=Math.sin(a.yaw)*a.size,c=Math.cos(a.yaw)*a.size
  const settle=predict?1:smooth(.443,.695,a.progress)
  const scale=(1-.154*a.scavenged)*a.size
  for(let i=0;i<sections.length;i++){
    const [across,up,along,r]=sections[i]
    const v=into[i]??(into[i]={x:0,y:0,z:0,r:0,core:0})
    v.x=a.x+along*s+across*c*settle
    v.z=a.z+along*c-across*s*settle
    v.y=a.y+up*scale
    v.r=r*scale
    v.core=v.r*(.36+.64*settle)
  }
  into.length=sections.length
  return into
}

// A sprint commits early. A walk stays straight until the muzzle reaches
// the body, while looking around or creeping lets the player get close.
// Aim along the nearer tangent of the whole length, not just the first rib.
// Keep the intended heading throughout the turn to rejoin it on the far side.
const scratch:Volume[]=[]
export function passBody(animals:Animal[],a:Animal,control:Control,enabled:boolean){
  if(!enabled||control.use||control.thrust<=0||control.steer||control.orbit||control.creep||control.focus||
      a.air||a.falling||a.eating||a.fighting){
    a.detour=undefined
    return control.azimuth
  }
  const route=a.detour
  const heading=control.azimuth??route?.heading??a.yaw
  const s=Math.sin(heading),c=Math.cos(heading)
  const look=control.run||route?3.72*a.radius+Math.max(a.speed*.98,3.54):a.species.feedReach*a.size*.44
  const width=a.radius*1.168+.141
  let nearest=Infinity,turn=0,id=-1
  for(const b of animals){
    if(b.alive||b.action!=='die'||b.retired||b.radius<.238*a.radius)continue
    const reach=look+b.species.muzzle*b.size+width
    if(Math.abs(b.x-a.x)>reach||Math.abs(b.z-a.z)>reach)continue
    let low=Infinity,high=-Infinity,first=Infinity
    for(const p of fallen(b,scratch,true)){
      if(p.y+p.core<a.y+.06*a.size||p.y-p.core>a.eye)continue
      const x=p.x-a.x,z=p.z-a.z
      const ahead=x*s+z*c
      if(ahead<=0)continue
      const cross=x*c-z*s
      const r=width+p.r
      if(Math.abs(cross)<r)first=Math.min(first,ahead-r)
      const mid=Math.atan2(cross,ahead),half=Math.asin(Math.min(1,r/Math.hypot(x,z)))
      low=Math.min(low,mid-half)
      high=Math.max(high,mid+half)
    }
    if(first>look||first>=nearest)continue
    nearest=first
    id=b.id
    // A skimming contact with the next section should not swap sides.
    const side=route?.id===id?route.side:high<=-low?1:-1
    turn=side>0?high:low
  }
  if(id<0){
    if(!route)return control.azimuth
    if(Math.abs(angle(heading-a.yaw))<.021)a.detour=undefined
    return heading
  }
  const side=Math.sign(turn)
  if(route){route.heading=heading;route.id=id;route.side=side}
  else a.detour={heading,id,side}
  return heading+clamp(turn+side*.046,-1.47,1.47)
}
