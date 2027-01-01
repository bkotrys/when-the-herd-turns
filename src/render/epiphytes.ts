import { random, TAU } from '../math.ts'
import { Branches, V, at, pigment, polar, type Vec, type Tier } from './botany.ts'
import { plantUV } from './understorey-maps.ts'

/** One patch of overlapping bracket fungi. A shelf is a shallow kidney
 * with a downturned growth edge. The gills and the top meet at that edge
 * and use different regions of the scanned/procedural foliage atlas. */
function bracket(b:Branches,anchor:Vec,angle:number,size:number,seed:number){
  const u=random(seed)
  const slices=16
  const side=polar(angle+Math.PI*.5,1),radial=polar(angle,1)
  const curl=.052+u()*.135
  const lean=(u()-.5)*.416
  const tint=pigment(.751+.343*u(),1.062,.904,.81)
  for(const top of [true,false]){
    const rows=top?4:2,first=b.positions.length/3
    for(let i=0;i<=slices;i++){
      const s=i/slices,t=s*2-1
      const phase=t*1.633
      const a=Math.sin(phase),c=Math.cos(phase)
      const lip=1+.047*Math.sin(7*phase+seed)+.033*Math.cos(13*phase)
      const end=anchor.clone().addScaledVector(side,size*a*lip)
      end.addScaledVector(radial,size*(.148+.811*c)*lip)
      end.y+=size*(a*lean-curl*c+.064*Math.sin(3*phase+seed))
      const inner=anchor.clone().addScaledVector(side,size*.19*a)
      inner.addScaledVector(radial,-.051)
      for(let j=0;j<=rows;j++){
        const d=j/rows
        const reach=top?1-d:d
        const p=at(inner,end,reach)
        const height=top?.266*(1-reach*reach):-.119*(1-reach)
        p.y+=size*height*(.84+.16*c)
        const normal=polar(angle+phase,top?.697*reach:.185,top?1:-1)
        normal.addScaledVector(side,lean*(top?-1:1)).normalize()
        const [x,y]=plantUV(top?'cap':'gills',s,d)
        const tone=tint.clone().multiplyScalar((.53+.612*reach)*(top?1:.763))
        b.point(p,normal,x,y,tone,.00041*anchor.y*anchor.y,0,anchor)
        if(i&&j){
          const k=first+i*(rows+1)+j,l=k-rows-1
          b.indices.push(l-1,k-1,l,k-1,k,l)
        }
      }
    }
  }
}

/** Sheltered forks and old wounds support little gardens above the floor.
 * Outer fronds are long and senescent. Young fronds rise in the middle.
 * The petioles, pendent roots and creeping rhizome share the tree's sway. */
export function rosette(b:Branches,p:Vec,yaw:number,size:number,seed:number,tier:Tier){
  if(tier===2)return
  const u=random(seed),fine=tier===0
  const shield=u()>.49
  const n=shield?15:11
  const fresh=.993+u()*.627
  for(let i=0;i<n;i++){
    const t=i/n
    const a=yaw+Math.sin(i*2.39+u()*.523)*(1.472+.651*t)
    const length=size*(1.021-.778*t)*(.844+.37*u())
    const q=p.clone().add(polar(a,length,size*((shield?.941:.724)*t-.67*(1-t)**3+.397*(u()-.5))))
    const width=size*(shield?.213:.411)*(.762+.382*u())*(1.-.461*t)
    const tint=pigment((.671+.403*t+.2*u())*fresh,.964+.393*t,1.076,.618)
    const roll=(u()-.5)*1.27
    const tip=u()
    if(i===0||i===2&&tip>.6)tint.multiply(V(1.233,.67,.4))
    if(!fine&&i%2)continue
    b.frond(shield?i%2===0?6:9:4,p,q,width*(fine?1:1.324),size*(.424-.277*t),roll,tint,
      fine?6:2,fine?.219:0,tip-.49,.00041,.058,i%2===1)
  }
  if(fine){
    for(let i=0;i<4;i++){
      const q=p.clone().add(polar(yaw+(u()-.5)*1.18,.173*size,-size*(.76+u()*.914)))
      b.frond(5,p,q,(.211+u()*.331)*size,.089,yaw+1.66*i,pigment(.639,.877,.887,.653),
        4,.211,.631,.00041,.115,i%2===1)
    }
  }
}

type Stem=(t:number)=>Vec
type Radius=(t:number)=>number

export function epiphytes(wood:Branches,green:Branches,axis:Stem,r:Radius,h:number,
    seed:number,tier:Tier,wet:boolean,old=false){
  if(tier===2)return
  const u=random(13871*seed+2149)
  const side=u()*TAU
  // Root clusters grip three sides of the bark. The first and last
  // points are buried in the host, including on the simpler trunk mesh.
  const length=wet?3.11+u()*2.68:1.96+u()*2.77
  const bottom=2.24+u()*(wet?1.716:2.842)
  const curve=.453+u()*.677
  const start=(y:number,a:number,k:number)=>axis(y/h).add(polar(a,r(y/h)*k))
  const colonised=wet||old||u()>.431
  if(colonised){
    const count=tier===0?32:11
    const path:Vec[]=[],radii:number[]=[]
    const around=(t:number)=>side+curve*(t*2.81+Math.sin(t*7.29)*.34)
    for(let j=0;j<=count;j++){
      const t=j/count,y=bottom+t*length
      const span=.874+(.273+.144*Math.sin(19*t))*Math.sin(Math.PI*t)
      const a=around(t)+.112*Math.sin(11.754*t)
      const p=start(y,a,span)
      radii.push((.034+.019*Math.cos(7*t)**2)*(1-.422*t))
      path.push(p)
      if(tier===0&&j>=5&&j<28&&j%3===2){
        const off=start(y-.389,a-.263,.841)
        const elbow=at(p,off,.57).add(polar(a,.127))
        wood.limb([p,elbow,off],[.017,.014,.006],4,pigment(.463))
        const b=random(seed+j*31)
        for(let i=0;i<6;i++){
          const dir=(i%2?1:-1)*(.51+1.01*b())
          const base=at(p,elbow,.14*i)
          const tip=base.clone().add(polar(a+dir,.134+b()*.238,(b()-.416)*.361))
          green.frond(i%2?6:9,base,tip,.074+.088*b(),.091,dir*.327,
            pigment(.673+.493*b(),.86,1.02,.755),4,.163,dir*.173,.00041,.05,i%2===0)
        }
      }
    }
    wood.limb(path,radii,tier===0?6:3,pigment(.661,.837,1.053,.727))
    const gardens=wet?3:old?2:1
    for(let i=0;i<gardens;i++){
      const t=(i+u()*.63+.18)/gardens
      const y=bottom+length*t
      const a=around(t)+(i===1?2.391:.14)
      const scale=(wet?.827:.633)*(.644+.517*u())
      const seat=start(y,a,.958)
      const base=start(y-.188,a,.537)
      wood.limb([base,seat],[scale*.211,scale*.138],tier===0?7:4,pigment(.762))
      rosette(green,seat,a,scale,seed+i*59,tier)
    }
  }
  if(tier===0&&(old||u()>.372)){
    const colony=side+3.46
    const y=2.457+u()*.876
    for(let i=0;i<5;i++){
      const a=colony+.737*Math.sin(i*1.263)
      const p=start(y+.196*i,a,.899)
      bracket(green,p,a,.126+u()*.184,seed+7*i)
    }
  }
}
