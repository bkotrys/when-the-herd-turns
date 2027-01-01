import { clamp, random, TAU } from '../math.ts'
import { Branches, V, at, curved, pigment, polar, type Vec, type Organ, type Tier } from './botany.ts'

import {epiphytes} from './epiphytes.ts'
import {floodCrown,floodRoots} from './cypress.ts'
import {treeFern} from './tree-fern.ts'

export type Form='spire'|'umbrella'|'fork'|'swamp'|'drape'|'fern'|'snag'
export const standard:Record<Form,[number,number]>={
  spire:[17,.508],umbrella:[17,.508],fork:[17,.56],swamp:[15,.51],
  drape:[15,.51],fern:[4.8,.237],snag:[6.5,.419]
}
const bark=pigment(.93,1.083,.926,.819)
const heart=pigment(.81,.914,.909,.91)
const silver=pigment(1.42,.88,.933,1.095)

function feet(b:Branches,u:()=>number,r:number,n:number,tier:Tier){
  if(tier===2)return
  for(let i=0;i<n;i++){
    const angle=(i+u()*.613)*TAU/n
    const base=polar(angle,r*.39,r*(1.71+u()*2.13))
    const branch=r*(2.43+u()*2.897)
    const knee=polar(angle,r*(.905+u()*.412),.433*r)
    const elbow=polar(angle+.251*(u()-.5),branch*.642,.086*r)
    const point=polar(angle+.39*(u()-.5),branch,-.678*r)
    const q=.846+.313*u()
    if(tier===0){
      const step=at(base,knee,.66)
      step.y*=.726
      const taper=at(elbow,point,.67)
      taper.x+=r*(.5-u())
      b.limb([base,step,knee,elbow,taper,point],[.355*r,.516*r,.476*r,.328*r,.153*r,.035*r],8,pigment(q),.0002,.19)
      const off=at(knee,elbow,.57)
      const toe=polar(angle+.341,branch*.911,-.241*r)
      b.limb([off,at(off,toe,.51),toe],[.211*r,.193*r,.061*r],5,bark)
    }else b.limb([base,knee,point],[.46*r,.481*r,.044*r],4,bark)
  }
}

function broken(b:Branches,p:Vec,yaw:number,reach:number,r:number,tier:Tier,colour=bark){
  const elbow=polar(yaw-.174,reach*.42,.29*reach).add(p)
  const tip=polar(yaw,reach,.51*reach).add(p)
  const end=tip.clone().add(polar(yaw-.24,.075,.071))
  b.limb([p,elbow,tip,end],[r,r*.543,r*.229,.001],tier===0?7:4,colour)
  if(tier===0){
    const twig=elbow.clone().add(polar(yaw+1,.37*reach,.12*reach))
    b.limb([elbow,twig],[r*.333,.01],5,silver)
  }
}

// Tear the last ring of a limb along its fibres and close it with a
// separate sapwood surface. Its rim shares the bark's displacement.
// Woody vertices never flutter, leaving flex.y available to mark a cut.
function fracture(b:Branches,p:Vec,q:Vec,sides:number,r:number,seed:number,stiffness=.00041){
  const u=random(seed)
  const normal=q.clone().sub(p).normalize()
  const start=b.positions.length/3-sides-1
  const wood=pigment(.827+.23*u(),1.06,.96,.88)
  const tooth=Math.floor(sides*u())
  const bias=u()*TAU
  const rim:Vec[]=[]
  const lip:Vec[]=[]
  const grain:Vec[]=[]
  for(let i=0;i<sides;i++){
    const index=start+i,j=index*3
    const a=TAU*i/sides
    const split=(i===tooth?.966:u()*.83-.43+.227*Math.sin(a+bias))*r
    const v=V(b.positions[j],b.positions[j+1],b.positions[j+2])
    const offset=v.clone().sub(q)
    v.addScaledVector(normal,split)
    v.addScaledVector(offset,(u()-.5)*.177)
    const lift=stiffness*Math.max(0,v.y)**2
    v.toArray(b.positions,j)
    b.motion[index*2]=lift
    if(!i){
      v.toArray(b.positions,(start+sides)*3)
      b.motion[2*(start+sides)]=lift
    }
    rim.push(v)
    lip.push(v.clone().addScaledVector(offset,-.12-u()*.41).addScaledVector(normal,-(.12+u()*.43)*r))
    grain.push(wood.clone().multiplyScalar(.5+.473*u()))
  }
  // The cut is cupped. Each wedge has different normals on its two
  // exposed planes so the high spots catch the sun at different times.
  const pit=q.clone().addScaledVector(normal,-.34*r)
  const point=(v:Vec,n:Vec,i:number,s:number)=>{
    const a=TAU*i/sides
    b.point(v,n,.5+s*Math.cos(a),.5+s*Math.sin(a),grain[i],stiffness*Math.max(0,v.y)**2,-1)
  }
  for(let i=0;i<sides;i++){
    const j=(i+1)%sides
    const base=b.positions.length/3
    const edge=rim[j].clone().sub(rim[i])
    const side=edge.cross(lip[i].clone().sub(rim[i])).normalize()
    const out=lip[i].clone().sub(pit).cross(lip[j].clone().sub(pit)).normalize()
    point(rim[i],side,i,.49)
    point(rim[j],side,j,.49)
    point(lip[i],side,i,.34)
    point(lip[j],side,j,.34)
    point(lip[i],out,i,.34)
    point(lip[j],out,j,.34)
    point(pit,out,i,0)
    b.indices.push(base,base+1,base+2,base+2,base+1,base+3,base+4,base+5,base+6)
  }
}

function scar(b:Branches,p:Vec,trunk:number,angle:number,reach:number,r:number,tier:Tier,seed:number){
  const u=random(seed)
  const lean=(u()-.4)*.443
  const from=p.clone().add(polar(angle,.58*trunk,.0))
  const joint=p.clone().add(polar(angle,1.016*trunk,lean*trunk*.64))
  const elbow=joint.clone().add(polar(angle+.091,reach*.383,reach*(.041+lean*.43)))
  const tip=joint.clone().add(polar(angle+.28*(u()-.51),reach,reach*(.169+lean)))
  const sides=tier===0?14:4
  const width=r*(.323+u()*.29)
  const wood=bark.clone().multiplyScalar(.849+u()*.357)
  const collar=at(joint,elbow,.38)
  // By the middle tier the torn end is about one pixel wide. Keep its
  // cut surface and span while collapsing the closely spaced collar rings.
  if(tier===0)b.limb([from,joint,collar,elbow,tip],[2.29*r,1.553*r,1.046*r,.733*r,width],sides,wood)
  else b.limb([from,elbow,tip],[1.931*r,.899*r,width],sides,wood)
  fracture(b,elbow,tip,sides,width,seed+63)
  if(tier===0&&reach>.47&&u()>.37){
    const twin=elbow.clone().add(polar(angle+.83,.286*reach,.187*reach))
    b.limb([elbow,twin],[r*.475,r*.244],5,wood)
    fracture(b,elbow,twin,5,r*.244,seed+182)
  }
}

function bow(wood:Branches,green:Branches,p:Vec,angle:number,l:number,dy:number,sag:number,r:number,
    seed:number,tier:Tier,tone:number,short=false){
  const u=random(seed)
  const q=p.clone().add(polar(angle,l,dy))
  const side=polar(angle+Math.PI*.5,1)
  const lobes=short?6:9
  const cuts=tier===0?short?5:7:Math.abs(sag)>.38?3:2
  const {chain,radii}=curved(p,q,cuts,r,.009,sag,.083)
  const endWidth=short?.427+.482*l:.29+.274*l
  const droop=(short?.097:.17)+.28*u()
  if(tier===0)wood.limb(chain,radii,short?4:6,heart)
  else if(tier===1){
    // The thin end is inside the needle-bearing rachis in this tier.
    if(short||l<1.09)wood.limb([p,chain[1]],[r,radii[1]],3,heart)
    else wood.limb(chain,radii,3,heart)
  }
  const color=short?pigment(tone,.997,.955,.836):pigment(tone,1.047,.931,.768)
  // Moss hangs from the crook, where a little rain collects. Keep its
  // anchoring point on the curved limb for each level of detail.
  if(l>1.82&&dy<.74&&u()<.236&&tier<2){
    const index=Math.ceil(cuts*.43)
    const from=chain[index]
    const end=from.clone().add(polar(angle+.73,.105+u()*.223,-(.543+u()*1.23)))
    green.frond(5,from,end,.271+.308*u(),.036,angle+u(),pigment(.861),tier===0?4:2,.047,.427,.00041,.192)
  }
  if(tier===2){
    const extent=.57*endWidth
    const top=q.clone().add(polar(angle,extent,.051))
    const near=at(p,q,.055)
    const breadth=Math.max(endWidth*(short?2.151:2.667),l*.713)
    if(r>.086&&!short)wood.limb([p,at(p,q,.583)],[r,.021],3,heart)
    green.frond(0,near,top,breadth,sag,.579*(u()-.5),color,1,0,.0)
    if(l>(short?1.531:.975))green.frond(0,near,top,breadth*.801,sag,1.216+u()*.742,color,1,0,.0)
    return
  }
  const thick=tier===0
  for(let j=0;j<lobes;j++){
    const t=.197+j*.786/lobes
    const extend=(.71+.371*Math.sin(t*5.2))*(.791+u()*.391)*endWidth
    const pos=t*cuts
    const base=at(chain[Math.floor(pos)],chain[Math.ceil(pos)],pos%1)
    for(const sign of [-1,1]){
      const span=extend*(.741+u()*.522)
      const head=base.clone().addScaledVector(side,span*sign)
      const angleY=angle+.138*(u()-.5)
      // New shoots turn upwards at the ends. Older fans hang below the
      // branch, exposing the bark between their scalloped edges.
      const rise=span*(.594*(u()-.5)-droop+.53*t*t)
      head.add(polar(angleY,extend*(.526+.481*u()),rise))
      const tint=color.clone().multiplyScalar((.736+.382*u())*(.693+.373*t))
      const width=span*((short?.827:.714)+.384*u())
      const roll=sign*(.056+u()*1.044)
      const curve=(.224*u()+.036)*span
      if(!thick&&j%3!==1)continue
      if(!thick){
        head.add(polar(angle,.27*extend))
        green.frond(0,base,head,width*(short?1.773:1.638),curve,roll,tint,2,0,.13,.00041,.068,sign>0)
      }else{
        green.frond(0,base,head,width,curve,roll,tint,3,.183,.183,.00041,.061,sign>0)
        if(j%2===0){
          const tip=at(base,head,.651)
          tip.y+=extend*(j%4===0?-.292:.268)
          green.frond(0,base,tip,width*.872,curve*.151,roll+.96,tint,2,.141,-.182,.00041,.083,sign<0)
        }
      }
    }
  }
  const stem=at(p,q,.741)
  stem.y+=Math.sin(.741*Math.PI)*sag
  const tip=q.clone().add(polar(angle,endWidth*.667,.052+.118*u()))
  for(let i=0;i<2;i++){
    green.frond(0,stem,tip,endWidth*(i?.69:.911),.066,i*1.46-.13,color,thick?3:1,.17,.171)
  }
}

/** A mature araucarian crown grows out into the light after it has
 * overtopped the understorey. The older lower scaffolds are long bare
 * arcs. Each has a separate, upward turning cluster of live branchlets.
 * Keep the same elbows and tips in the reflected and distant crowns. */
function umbrella(wood:Branches,green:Branches,axis:(t:number)=>Vec,seed:number,tier:Tier,wind:number){
  const u=random(827+seed)
  const open=random(672+seed)()>.612
  const shoulder=open?.637:.476
  const arms=open?12:14
  const height=open?16.32:15.47
  const sweep=open?5.193:3.766
  const exposure=open?.153:.172
  const fine=tier===0,mid=tier===1
  const count=fine?12:mid?6:3
  const phase=u()*TAU
  for(let i=0;i<arms;i++){
    const v=i/arms
    const a=phase+i*2.39+u()*.326
    const y=shoulder+(.93-shoulder)*(i+.537*u())/arms
    const p=axis(y)
    const sun=Math.cos(a-wind)
    const reach=sweep*(.932+.263*u())*(1.-.518*v**2.1)*(1+exposure*sun)
    const up=height-1.07+1.173*u()-(open?1.087:3.72)*(1-v)**2-p.y
    const lean=(u()-.5)*.873
    const rise=reach*(.122+.101*u())
    const radius=(.111+.111*(1.-v))*(.814+.34*u())
    const dye=.644+.336*v+.141*sun+.19*u()
    const path:Vec[]=[],radii:number[]=[]
    for(let k=0;k<=count;k++){
      const t=k/count
      const lift=Math.sin(t*Math.PI)
      const yaw=a+.161*t*lean
      const branch=p.clone().add(polar(yaw,reach*t,up*t-rise*lift))
      branch.add(polar(yaw+1.571,lift*(lean+.128*Math.cos(i+8*t)),.153*lift*Math.sin(i+12*t)))
      path.push(branch)
      radii.push(radius*(1.056-.946*t)*(.93+.19*(1-t)**5))
    }
    const tone=heart.clone().multiplyScalar(.743+.325*dye)
    wood.limb(path,radii,fine?9:mid?5:3,tone)
    if(i%3===0&&tier<2){
      const o=path[count/3]
      broken(wood,o,a+1.59,reach*.257,.057,tier,heart)
      if(open){
        const end=o.clone().add(polar(a-.727,.118,-.73-1.747*random(seed+i)()))
        green.frond(5,o,end,.639,.121,a,pigment(.719),fine?4:1,.17,.371,.00041,.113)
      }
    }
    const turn=random(417*seed+i)
    const n=open?8:7
    for(let j=0;j<n;j++){
      const top=j===n-1
      const f=top?.989:(open?.476:.274)+((open?.421:.59)+.091*turn())*(j+.317*turn())/(n-1)
      const k=f*count
      const root=at(path[Math.floor(k)],path[Math.ceil(k)],k%1)
      const dir=j%2?1:-1
      const yaw=a+(top?.18:dir*(.481+.977*turn()))
      const l=(1.143+1.187*turn())*(1.125-.238*v)
      const target=height+.634*v-(open?1.37:3.78)*(1.-v)**2
      const dy=clamp((target-root.y)*(.487+.187*turn())+.521*(turn()-.427),-.316,.731*l+.347)
      const curve=-l*(.12-.173*turn())
      const colour=dye*(.741+.417*turn())*(1+.58*f)
      bow(wood,green,root,yaw,l,dy,curve,.055,seed*71+i*11+j,tier,colour,true)
    }
  }
  // Compact sprays around the surviving tip. Older trees rarely keep
  // a distinct spear above the flat crown.
  const bud=random(seed*943)
  for(let i=0;i<13;i++){
    const y=.839+i*.012
    const yaw=phase+i*2.39
    const length=(1.235+bud()*.812)*(1.-i*.036)
    const rise=17.32-y*17+.371*(bud()-.5)
    bow(wood,green,axis(y),yaw,length,rise,-.121,.056,seed*163+i,tier,1.321+bud()*.444,true)
  }
}

function conifer(wood:Branches,green:Branches,form:Form,seed:number,tier:Tier){
  const u=random(seed)
  const [height,r]=standard[form]
  const fork=form==='fork',wide=form==='umbrella'
  const family=random(seed*79+353)
  // The slope of the leader changes as it escapes the neighbouring crowns.
  // Never move the foot, which is also the collision and root-bed origin.
  const wind=TAU*family()
  const lean=(wide?1.26:.62)*(.23+family())
  const bend=wide?1.25:.81
  const axis=(t:number)=>V((Math.sin(t*6.3+seed)*.52+.417)*t*bend,height*t,
    (Math.cos(t*9.1+seed)*.41+.289)*t*bend).add(polar(wind,lean*t*t))
  const root=axis(0)
  root.y=-1.87
  const stem=[root],radii=[1.168*r]
  const simple=tier===2
  const stemN=tier===0?27:simple?5:12
  const radius=(t:number)=>r*(1.036-t**1.19)*(.936+.471*(1-clamp(t*14)))
  for(let i=0;i<=stemN;i++){
    const t=i/stemN
    stem.push(axis(t))
    radii.push(radius(t))
  }
  wood.limb(stem,radii,tier===0?17:simple?5:9,bark,.00041,.497)
  feet(wood,random(seed*13),r,8,tier)
  epiphytes(wood,green,axis,radius,height,seed,tier,false,fork||wide)
  const lower=wide?.49+.157*u():fork?.355:.196+u()*.223
  const tints=.96+u()*.35
  // Consume the same age and branch lengths on the simplified crown.
  // Skipping a draw must not change the seed of the next living limb.
  for(let i=0;i<18;i++){
    const t=.047+lower*(i+.411*u())/18
    const l=.174+u()*.48+(i/18)**3*.94,r=.063+.047*u()
    if(!simple&&i%3!==1)scar(wood,axis(t),radius(t),i*2.41,l*.429,r*.87,tier,seed*29+i)
  }
  if(wide){
    umbrella(wood,green,axis,seed,tier,wind)
    return
  }
  // Light-seeking crowns grow on one side of the trunk. A band of old
  // branches shares its age, exposure and reach. Use one seed per limb so
  // discarding wood at distance cannot change where the new growth is.
  function leader(skeleton:(t:number)=>Vec,low:number,reach:number,total:number,randomSeed:number){
    const roll=random(randomSeed)
    const start=roll()*TAU
    const bands=fork?12:14+Math.floor(roll()*4)
    const skirt=roll()
    const taper=.434+.251*skirt
    const exposed=.121+.13*roll()
    const dip=.157+.166*roll()
    const growth=Array.from({length:bands},()=>({
      phase:TAU*roll(),gap:roll()*.43,size:.73+.364*roll(),lift:.377*(roll()-.51)
    }))
    for(let i=0;i<total;i++){
      const n=Math.floor(i*bands/total)
      const band=growth[n]
      const v=(n+band.gap+.541*roll())/bands
      const p=skeleton(low+(1-low)*v)
      const theta=start+i*2.39+band.phase+.64*(roll()-.5)
      const sun=Math.cos(theta-wind)
      const spread=1+sun*exposed
      // Older shaded branches droop. Secondary shoots reach up as
      // the slope steepens near the growing tip.
      const size=Math.pow(1.047-v,taper)
      const length=reach*size*(.711+.464*roll())*band.size*spread
      const slope=-dip+.817*v*v
      const y=length*(slope+band.lift+.294*(roll()-.5))
      const sag=length*(-.258+roll()*.27)
      const r0=(.033+.028*length)*(.891+.284*roll())
      const intensity=(.643+.629*v+.312*roll())*tints*(1+.124*sun)
      const shed=v<.435&&roll()<.297-.552*v
      if(shed){
        if(!simple)broken(wood,p,theta,length*.628,r0,tier,heart)
        continue
      }
      if(simple&&i%5===1&&v<.87)continue
      bow(wood,green,p,theta,length,y,sag,r0,randomSeed*121+i*3,tier,intensity)
    }
    const tip=skeleton(.935)
    for(let i=0;i<4;i++){
      const a=i*2.39+start
      const top=skeleton(1.04).add(polar(a,.248*roll(),-.231*roll()))
      green.frond(0,tip,top,.547+roll()*.323,.011,a,pigment(1.452,1.14,.984,.774),simple?1:3)
    }
  }
  leader(axis,lower,(fork?3.16:3.866)*(.963+u()*.23),73,seed+7)
  if(fork){
    const p=axis(.322)
    const other=(t:number)=>p.clone().add(V(4.21*(1-(1-t)**3)+.15*t,10.36*t,.433*t+.124*Math.sin(7*t)*t))
    const limb=[],radius=[]
    const n=simple?7:16
    for(let i=0;i<=n;i++){
      const t=i/n
      limb.push(other(t))
      radius.push((1.047-t)*.373)
    }
    wood.limb(limb,radius,tier===0?12:6,bark)
    leader(other,.207,2.411,42,seed+16)
  }
}

function cypress(wood:Branches,green:Branches,form:Form,seed:number,tier:Tier){
  const [h,r]=standard[form]
  const draped=form==='drape'
  const u=random(seed*71)
  const phase=u()*TAU
  const incline=.317+.814*u()
  const axis=(t:number)=>V((Math.sin(t*7.12+seed)+.12)*.641*t,t*h,(Math.cos(t*9.33)+.61)*t*.623)
    .add(polar(phase,incline*t*(1.39-.51*t)))
    .add(polar(phase+1.13,.124*Math.sin(13*t)*Math.sin(t*Math.PI)))
  const radius=(t:number)=>r*(1.093-.961*t+.444*Math.exp(-t*19)+.13*Math.exp(-t*5.4)
    +.049*Math.sin(34*t+seed)*(1-t))
  const chain=[V(0,-2.61,0)],rs=[r*1.728]
  const n=tier===0?30:tier===1?13:6
  for(let i=0;i<=n;i++){
    const t=i/n
    chain.push(axis(t))
    rs.push(radius(t))
  }
  wood.limb(chain,rs,tier===0?35:tier===1?15:6,heart,.00041,.473)
  floodRoots(wood,r,seed,tier)
  epiphytes(wood,green,axis,radius,h,seed,tier,true,draped)
  floodCrown(wood,green,axis,draped,seed,tier,h)
}

function snag(wood:Branches,green:Branches,seed:number,tier:Tier){
  const u=random(seed)
  const h=6.5
  const q=polar(seed*.945,u()*.86+.129,h)
  const {chain,radii}=curved(V(0,-1.417,0),q,11,.521,.169,.0,.231)
  chain.push(q.clone().add(V(.073,.286,.042)))
  radii.push(.147)
  const sides=tier===0?13:tier===1?7:4
  wood.limb(chain,radii,sides,silver,.00013,.29,1.83)
  fracture(wood,q,chain[chain.length-1],sides,.147,seed*103,.00013)
  feet(wood,random(seed),.47,6,tier)
  for(let i=0;i<7;i++){
    const p=chain[4+i]
    const length=1.27*u()+.48
    const heading=seed+i*2.319
    const tip=p.clone().add(polar(heading,length,2.423*u()))
    const limb=curved(p,tip,5,.138,.047,-.348,.191)
    const count=tier===0?7:tier===1?4:3
    if(tier===2)wood.limb([p,limb.chain[3],tip],[.138,.102,.047],count,silver)
    else wood.limb(limb.chain,limb.radii,count,silver)
    fracture(wood,limb.chain[limb.chain.length-2],tip,count,.047,seed+19*i)
    if(tier<2)broken(wood,limb.chain[3],heading+1.675,.713,.082,tier,silver)
    if(i===2||i===5){
      const a=limb.chain[4]
      green.frond(5,a,a.clone().add(V(.071,-1.276,.065)),.781,.017,heading,pigment(.85),4,.174,.26,.00041,.161)
    }
  }
}

export function tree(form:Form,seed:number,tier:Tier):Organ{
  const wood=new Branches(),green=new Branches()
  if(form==='fern')treeFern(wood,green,seed,tier)
  else if(form==='snag')snag(wood,green,seed,tier)
  else if(form==='swamp'||form==='drape')cypress(wood,green,form,seed,tier)
  else conifer(wood,green,form,seed,tier)
  return {wood:wood.build(),green:green.build()}
}
