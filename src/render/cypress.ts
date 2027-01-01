import { clamp, random, TAU } from '../math.ts'
import { rosette } from './epiphytes.ts'
import { Branches, at, curved, pigment, polar, type Vec, type Tier } from './botany.ts'

/** Large buttresses break into rounded pneumatophores in the shallows.
 * The crown of a knee is closed. On a slope its buried root and the
 * visible tip receive the same displacement as the rest of the tree. */
export function floodRoots(wood:Branches,r:number,seed:number,tier:Tier){
  if(tier===2)return
  const fine=tier===0
  for(let i=0;i<9;i++){
    const u=random(seed*379+i)
    const a=TAU*(i+u()*.721)/9
    const radius=r*(3.28+u()*2.58)
    const twist=(u()-.5)*.597
    const thickness=r*(.81+.326*u())
    const tint=pigment(.751+.247*u(),.973,1.,.983)
    const height=r*(2.84+u()*3.04)
    const start=polar(a-.122,.741*r,height)
    const heel=polar(a+.08,1.48*r,.892*r)
    const elbow=polar(a+twist*.394,2.1*r,.452*r)
    const offset=(u()-.5)*.439
    const fork=polar(a+twist,radius*.739,r*(.089+offset))
    const joint=polar(a+twist*.662,radius*.861,r*.055)
    const tip=polar(a+twist*.861,radius,-.666*r)
    if(!fine){
      wood.limb([start,heel,fork,tip],[.218*r,.432*thickness,.254*r,.031*r],5,tint)
      continue
    }
    const root=at(start,heel,.489).add(polar(a,-.087*r))
    const riser=at(root,heel,.61).add(polar(a,-.06*r))
    const turn=at(elbow,fork,.531).add(polar(a+1.713,r*.146))
    wood.limb([start,root,riser,heel,elbow,turn,fork,joint,tip],
      [.088,.294,.437,.472,.412,.312,.277,.167,.016].map(t=>t*thickness),9,tint,.00041,.124)
    // Roots ramify around pockets of soil and return underground.
    const dest=polar(a+twist+.423,radius*.853,-.682*r)
    const spur=at(elbow,dest,.58).add(polar(a,.238*r,.124*r))
    wood.limb([elbow,at(elbow,spur,.471),spur,dest],[.297*r,.263*r,.217*r,.039*r],6,tint)
    if(u()>.685)continue
    for(let j=0;j<(i%3===0?2:1);j++){
      const anchor=j?dest:tip
      const scale=r*(.62+u()*.597)*(j?.61:1.)
      const high=scale*(.456+u()*.966)
      const yaw=a-.37+u()*.879
      const head=anchor.clone().add(polar(yaw,scale*.241,high-anchor.y))
      const neck=at(anchor,head,.524).add(polar(yaw+1.31,scale*.126))
      const top=head.clone()
      top.y+=.136*scale
      wood.limb([anchor,at(anchor,neck,.62),neck,at(neck,head,.674),head,at(head,top,.64),top],
        [.221,.278,.244,.191,.157,.102,.001].map(t=>t*scale),8,tint,.00041,.064,1.22)
    }
  }
}

// Sample the actual polygonal centreline. At a joint, there should never
// be a length of clean sky between a twig, its needles and hanging moss.
function on(path:Vec[],t:number){
  const u=clamp(t)*(path.length-1)
  return at(path[Math.floor(u)],path[Math.ceil(u)],u%1)
}

/** A terminal spray. New growth reaches for the light at the tip, but
 * the older pairs bow under their own weight on the flanks. Keep a single
 * growth pattern across distance, folding out the fine branchlets up close. */
function tassel(wood:Branches,green:Branches,p:Vec,yaw:number,reach:number,rise:number,
    light:number,seed:number,tier:Tier){
  const u=random(seed)
  const q=p.clone().add(polar(yaw,reach,rise))
  const side=polar(yaw+Math.PI*.5,1)
  const wide=reach*(.267+.158*u())+.215
  const sag=reach*(.058+u()*.135)
  const {chain,radii}=curved(p,q,tier===0?5:2,.036,.006,sag,.073)
  const amber=u()
  const tone=pigment(light,1.02+.212*amber,1.01,.935-.24*amber)
  const end=q.clone().add(polar(yaw,.62*wide,wide*(.247-.671*u())))
  if(tier===2){
    // Several metres of sprays collapse into two intersecting, tilted
    // sprays. The shaded skirt faces down and the upper fan catches light.
    const flip=u()>.5
    green.frond(1,p,end,2.38*wide,0,(u()-.5)*.8,tone,1,0,0,.00041,.048,flip)
    if(u()>.26){
      const pendant=at(q,end,.76)
      pendant.y-=.36*wide
      green.frond(1,p,pendant,1.68*wide,0,1.051+u()*.924,tone,1,0,0,.00041,.047,!flip)
    }
    return
  }
  if(tier===0)wood.limb(chain,radii,4,pigment(.719))
  else green.frond(1,p,q,wide*.934,sag,.117,tone,2,0,.117)
  const gravity=.17+u()*.56
  const arch=u()*.246+.124
  for(let i=0;i<6;i++){
    const t=.096+i*.144
    const base=on(chain,t)
    for(const dir of [-1,1]){
      const spread=wide*(.729+u()*.384)*(1.17-.762*t*t)
      const lower=u()>.36
      const length=spread*(.43+.837*u())
      const tip=base.clone().addScaledVector(side,spread*dir)
      const dip=(lower?-gravity-.291*u():.181+.52*u())+.34*t*t
      tip.add(polar(yaw,length,spread*dip))
      const width=(.712+.581*u())*spread
      const tint=tone.clone().multiplyScalar((.792+.296*u())*(.73+.37*t)*(lower?.917:1.074))
      const roll=dir*(.17+.943*u())
      const bend=arch*spread*(lower?1.13:.39)
      if(tier===1){
        if(i!==1&&i!==4)continue
        tip.add(polar(yaw,.217*spread))
        green.frond(1,base,tip,width*1.656,bend,roll,tint,2,0,.172,.00041,.063,dir>0)
      }else{
        green.frond(1,base,tip,width,bend,roll,tint,3,.136,dir*.413,.00041,.063,dir>0)
        if((i+dir+1)%3===0){
          const shoot=at(base,tip,.712)
          shoot.y+=(lower?.417:-.597)*spread
          green.frond(1,base,shoot,width*.77,-.085*spread,roll+1.26,tint,2,.154,-.317,.00041,.071,dir<0)
        }
      }
    }
  }
  const last=on(chain,.638)
  green.frond(1,last,end,wide*1.16,.192*wide,-.34,tone,tier===0?3:1,.188,.32,.00041,.067)
  if(tier===0)green.frond(1,last,end,wide*.931,.071,1.085,tone,2,.13,.242,.00041,.089,true)
}

function tresses(green:Branches,from:Vec,yaw:number,drop:number,width:number,seed:number,tier:Tier){
  const u=random(seed)
  const faded=pigment(1.037+.42*u(),1.019,1.024,.928)
  const tip=from.clone().add(polar(yaw,.051+u()*.184,-drop))
  green.frond(5,from,tip,width,.036,yaw,faded,tier===0?5:1,.154,.72,.00041,.124)
  if(tier===0){
    const strand=at(from,tip,.756)
    strand.x+=.14
    green.frond(5,from,strand,.76*width,.072,yaw+1.59,faded,4,.171,-.367,.00041,.169,true)
  }
}

/** Flood forest. Older trees spread like fans above the water, with a
 * leaning main stem, a few long overhanging arms and pendulous growth.
 * A younger crown still has competing vertical leaders. Leave gaps on
 * the lee side instead of filling a perfect cone around the stem. */
export function floodCrown(wood:Branches,green:Branches,axis:(t:number)=>Vec,
    draped:boolean,seed:number,tier:Tier,h:number){
  const u=random(seed+471)
  const wind=u()*TAU
  const lean=(draped?.24:.113)*(.337+u())
  const fine=tier===0,mid=tier===1
  const n=draped?6:7
  const wide=draped?4.32+u()*1.22:2.34+.846*u()
  const shade=pigment(.787,.991,.993,.974)
  const low=(draped?.297:.241)+u()*.091
  for(let i=0;i<=n;i++){
    const centre=i===n
    const yaw=wind+i*2.39+u()*.476
    const v=i/n
    const base=axis(centre?.6:low+.289*v+.061*u())
    const light=Math.cos(yaw-wind)
    const span=wide*(.748+.388*u())*(1+light*lean)*(1-(draped?.194:.457)*v)
    const high=h*(draped?.64+.173*v+.129*u():.593+.263*v+.116*u())
    const leader=centre?axis(1):polar(yaw,span,high-base.y).add(base)
    const width=centre?.145:.193+.071*u()-.075*v
    const path=curved(base,leader,fine?12:mid?6:3,width,.031,-.163*(high-base.y),.237)
    const m=path.chain.length-1
    const side=(u()-.5)*.963
    for(let k=1;k<m;k++){
      const bend=Math.sin(Math.PI*k/m)
      if(centre)path.chain[k]=axis(.6+.4*k/m)
      else path.chain[k].add(polar(yaw+side,bend*(draped?.189:.238)*span))
    }
    if(!centre)wood.limb(path.chain,path.radii,fine?9:mid?5:3,shade)
    if(!centre&&i%3===0){
      const p=on(path.chain,.294)
      p.y+=width*.687
      rosette(green,p,yaw-1.42,.823,seed*29+i,tier)
    }
    const count=centre?6:4
    for(let fan=0;fan<count;fan++){
      const id=seed*117+i*83+fan
      const turn=random(id)
      const t=fan===count-1?.968:(draped?.362:.261)+(fan+.217*turn())*(draped?.509:.641)/(count-1)
      const p=on(path.chain,t)
      const dir=fan%2===0?-1:1
      const heading=centre?yaw+fan*2.4:yaw+dir*(fan===count-1?.226:.573+turn()*.812)
      const length=(centre?1.63:1.08+turn()*.824)*(1.074-.273*t)
      const up=centre?.692:length*((draped?.284:.579)+.692*t+.601*(turn()-.55))
      const q=p.clone().add(polar(heading,length,up))
      const branch=curved(p,q,fine?5:mid?3:1,.103-.047*t,.018,-length*.195,.131)
      wood.limb(branch.chain,branch.radii,fine?6:3,shade)
      const exposure=.552+.343*v+.421*t+.292*turn()+.123*light
      const size=(centre?1.49:draped?2.36:2.071)*(1.163-.314*t)*(.719+.422*turn())
      for(let j=0;j<4;j++){
        const end=j===3
        const base=on(branch.chain,.109+.295*j)
        const az=heading+(end?.316*(turn()-.5):(j%2?1:-1)*(.57+turn()*.989))
        const len=size*(.711+.459*turn())
        const rise=len*((turn()-.72)*.725+.118*j-(draped?.125:.021))
        const tint=exposure*(.721+.376*turn()+.061*j)
        tassel(wood,green,base,az,len,rise,tint,id*17+j,tier)
      }
      if(!centre&&turn()<(draped?.891:.247)){
        const attach=on(branch.chain,.341+turn()*.593)
        const drop=Math.min(attach.y-1.837,1.23+turn()*(draped?3.63:1.88))
        if(drop>.537)tresses(green,attach,heading,drop,.556+turn()*.816,id,tier)
      }
    }
  }
}
