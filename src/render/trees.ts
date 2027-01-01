import { clamp, random, TAU } from '../math.ts'
import { Branches, V, at, curved, pigment, polar, type Vec, type Organ, type Tier } from './botany.ts'

import {treeFern} from './tree-fern.ts'

export type Form='spire'|'umbrella'|'fork'|'swamp'|'drape'|'fern'|'snag'
export const standard:Record<Form,[number,number]>={
  spire:[17,.508],umbrella:[17,.508],fork:[17,.56],swamp:[15,.51],
  drape:[15,.51],fern:[4.8,.237],snag:[6.5,.419]
}
const bark=pigment(.93,1.083,.926,.819)
const heart=pigment(.81,.914,.909,.91)
const silver=pigment(1.42,.88,.933,1.095)

function feet(b:Branches,u:()=>number,r:number,n:number,tier:Tier,swamp=false){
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
      if(swamp){
        const h=point.clone()
        h.y=r*(.37+u()*1.14)
        const cur=at(point,h,.83).add(polar(angle,.04))
        b.limb([point,cur,h],[.25*r,.115*r,.014*r],6,pigment(.774))
      }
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
  const sides=tier===0?14:7
  const width=r*(.323+u()*.29)
  const wood=bark.clone().multiplyScalar(.849+u()*.357)
  const collar=at(joint,elbow,.38)
  b.limb([from,joint,collar,elbow,tip],[2.29*r,1.553*r,1.046*r,.733*r,width],sides,wood)
  fracture(b,elbow,tip,sides,width,seed+63)
  if(tier===0&&reach>.47&&u()>.37){
    const twin=elbow.clone().add(polar(angle+.83,.286*reach,.187*reach))
    b.limb([elbow,twin],[r*.475,r*.244],5,wood)
    fracture(b,elbow,twin,5,r*.244,seed+182)
  }
}

function bow(wood:Branches,green:Branches,p:Vec,angle:number,l:number,dy:number,sag:number,r:number,
    slot:number,seed:number,tier:Tier,tone:number){
  const u=random(seed)
  const q=p.clone().add(polar(angle,l,dy))
  const needle=slot===0
  const k=needle?1:slot===1?.93:.61
  const side=polar(angle+Math.PI*.5,1)
  const lobes=slot===0?9:7
  const cuts=tier===0?7:3
  const {chain,radii}=curved(p,q,cuts,r,.009,sag,.083)
  const endWidth=needle?.29+.274*l:(.441+l*.246)*k
  const droop=needle?.17+.28*u():0
  if(tier<=1)wood.limb(chain,radii,tier===0?6:3,heart)
  const color=needle?pigment(tone,1.08,.898,.677):pigment(tone,1,1,.872)
  // Moss hangs from the crook, where a little rain collects. Keep its
  // anchoring point on the curved limb for each level of detail.
  if(needle&&l>1.82&&dy<.74&&u()<.236&&tier<2){
    const index=Math.ceil(cuts*.43)
    const from=chain[index]
    const end=from.clone().add(polar(angle+.73,.105+u()*.223,-(.543+u()*1.23)))
    green.frond(5,from,end,.271+.308*u(),.036,angle+u(),pigment(.861),tier===0?4:2,.047,.427,.00041,.192)
  }
  if(tier===2){
    const extent=(needle?.57:.341)*endWidth
    const top=q.clone().add(polar(angle,extent,needle?.051:.163))
    const near=at(p,q,.055)
    const breadth=Math.max(endWidth*(needle?2.667:2.319),l*.713)
    if(r>.052)wood.limb([p,at(p,q,.583)],[r,.021],3,heart)
    green.frond(slot,near,top,breadth,sag,.579*(u()-.5),color,1,0,.0)
    if(l>(needle?.975:1.3))green.frond(slot,near,top,breadth*(needle?.801:.911),sag,1.216+u()*.742,color,1,0,.0)
    return
  }
  const thick=tier===0
  for(let j=0;j<lobes;j++){
    const t=(needle?.197:.14)+j*(needle?.786:.841)/lobes
    const extend=(.71+.371*Math.sin(t*5.2))*(.791+u()*.391)*endWidth
    const pos=t*cuts
    const base=at(chain[Math.floor(pos)],chain[Math.ceil(pos)],pos%1)
    for(const sign of [-1,1]){
      const span=needle?extend*(.741+u()*.522):extend
      const head=base.clone().addScaledVector(side,span*sign)
      const angleY=angle+.138*(u()-.5)
      // New shoots turn upwards at the ends. Older fans hang below the
      // branch, exposing the bark between their scalloped edges.
      const rise=needle?span*(.594*(u()-.5)-droop+.53*t*t):(.67*u()-.3685)*extend+.11
      head.add(polar(angleY,extend*(.526+.481*u()),rise))
      const tint=color.clone().multiplyScalar((.736+.382*u())*(.693+.373*t))
      const width=needle?span*(.714+.384*u()):extend*(.86+.234*u())
      const roll=sign*(.056+u()*(needle?1.044:.734))
      const curve=needle?(.224*u()+.036)*span:(u()-.42)*.29*extend
      if(!thick&&j%3!==1)continue
      if(!thick){
        head.add(polar(angle,.27*extend))
        green.frond(slot,base,head,width*1.638,curve,roll,tint,2,0,.13,.00041,.068,sign>0)
      }else{
        green.frond(slot,base,head,width,curve,roll,tint,3,.183,.183,.00041,.061,sign>0)
        if(j%2===0){
          const tip=at(base,head,.651)
          tip.y+=extend*(needle?j%4===0?-.292:.268:.32)
          green.frond(slot,base,tip,width*.872,curve*.151,roll+.96,tint,2,.141,-.182,.00041,.083,sign<0)
        }
      }
    }
  }
  const stem=at(p,q,.741)
  stem.y+=Math.sin(.741*Math.PI)*sag
  const tip=q.clone().add(polar(angle,endWidth*(needle?.667:.511),needle?.052+.118*u():.226))
  for(let i=0;i<2;i++){
    green.frond(slot,stem,tip,endWidth*(i?.69:.911),.066,i*1.46-.13,color,thick?3:1,.17,.171)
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
  const lower=wide?.49+.157*u():fork?.355:.196+u()*.223
  const tints=.96+u()*.35
  // Consume the same age and branch lengths on the simplified crown.
  // Skipping a draw must not change the seed of the next living limb.
  for(let i=0;i<18;i++){
    const t=.047+lower*(i+.411*u())/18
    const l=.174+u()*.48+(i/18)**3*.94,r=.063+.047*u()
    if(!simple&&i%3!==1)scar(wood,axis(t),radius(t),i*2.41,l*.429,r*.87,tier,seed*29+i)
  }
  // Light-seeking crowns grow on one side of the trunk. A band of old
  // branches shares its age, exposure and reach. Use one seed per limb so
  // discarding wood at distance cannot change where the new growth is.
  function leader(skeleton:(t:number)=>Vec,low:number,reach:number,total:number,randomSeed:number){
    const roll=random(randomSeed)
    const start=roll()*TAU
    const bands=wide?9:fork?12:14+Math.floor(roll()*4)
    const skirt=roll()
    const taper=wide?.29:.48+.27*skirt
    const exposed=wide?.307:.121+.13*roll()
    const dip=wide?.06:.17+.192*roll()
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
      // An old umbrella opens into a flat, spreading crown. The young
      // spires still have long, pendant lateral branches down the stem.
      const size=wide?Math.pow(.192+Math.sin(.36+2.641*v),.58):Math.pow(1.047-v,taper)
      const length=reach*size*(.711+.464*roll())*band.size*spread
      const slope=wide?.218+.205*v:-dip+.857*v*v
      const y=length*(slope+band.lift+.294*(roll()-.5))
      const sag=length*(wide?-.239+roll()*.193:-.213+roll()*.273)
      const r0=(.033+.028*length)*(.891+.284*roll())
      const intensity=(.643+.629*v+.312*roll())*tints*(1+.124*sun)
      const shed=!wide&&v<.435&&roll()<.306-.563*v
      if(shed){
        if(!simple)broken(wood,p,theta,length*.628,r0,tier,heart)
        continue
      }
      if(simple&&i%(wide?3:5)===1&&v<.87)continue
      bow(wood,green,p,theta,length,y,sag,r0,0,randomSeed*121+i*3,tier,intensity)
    }
    const tip=skeleton(.935)
    for(let i=0;i<4;i++){
      const a=i*2.39+start
      const top=skeleton(wide?1.013:1.04).add(polar(a,(wide?.74:.248)*roll(),-.231*roll()))
      green.frond(0,tip,top,.547+roll()*.323,.011,a,pigment(1.452,1.14,.984,.774),simple?1:3)
    }
  }
  leader(axis,lower,(wide?4.387:fork?2.978:3.323)*(.963+u()*.23),wide?55:73,seed+7)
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
  const u=random(seed)
  const [h,r]=standard[form]
  const draped=form==='drape'
  const axis=(t:number)=>V((Math.sin(t*7.12+seed)+.12)*.641*t,t*h,(Math.cos(t*9.33)+.61)*t*.623)
  const chain=[V(0,-2.61,0)],rs=[r*1.728]
  const n=tier===0?22:tier===1?10:5
  for(let i=0;i<=n;i++){
    const t=i/n
    chain.push(axis(t))
    rs.push(r*(1.106-.961*t+.508*Math.exp(-t*18)))
  }
  wood.limb(chain,rs,tier===0?19:tier===1?11:5,heart,.00042,.628)
  feet(wood,random(seed*13),r,10,tier,true)
  const phase=u()*TAU
  const spread=draped?4.01:3.64
  const fine=tier===0,mid=tier===1
  // Buttressed trunks break into several competing leaders. The old
  // limbs turn up into light, then support finer, drooping branchlets.
  // Interpolate on the drawn segments, including the coarse canopy.
  function on(path:Vec[],t:number){
    const atStep=t*(path.length-1)
    return at(path[Math.floor(atStep)],path[Math.ceil(atStep)],atStep%1)
  }
  for(let i=0;i<6;i++){
    const a=phase+i*2.39+u()*.43
    const t=.249+i*.076+.047*u()
    const base=axis(t)
    const length=spread*(1.171-.528*t)*(.748+.51*u())
    const high=h*(.663+.18*u()+.023*i)
    const leader=polar(a,length,high-base.y).add(base)
    const yoke=curved(base,leader,fine?12:mid?6:3,.254-.118*t,.034,-.151*(high-base.y),.287)
    // The branch traces a crooked elbow out from the bole before
    // turning upwards. Horn and foot clearance still use the same trunk.
    for(let k=1;k<yoke.chain.length-1;k++){
      const bend=Math.sin(Math.PI*k/(yoke.chain.length-1))
      yoke.chain[k].add(polar(a+.293,bend*.253*length))
    }
    wood.limb(yoke.chain,yoke.radii,fine?10:mid?6:4,heart,.00042,.126)
    const turn=random(seed*37+i)
    const fans=i%2===0?4:3
    for(let fan=0;fan<fans;fan++){
      const progress=(fan+.254+.176*turn())/(fans-.412)
      const p=on(yoke.chain,progress)
      const heading=a+.96*(fan%2===0?1:-1)*(.672+.86*turn())
      const reach=(.927+.979*turn())*(1.-.174*progress)
      const dy=reach*(.313+.821*progress+.346*(turn()-.5))
      const q=polar(heading,reach,dy).add(p)
      const branch=curved(p,q,fine?5:mid?3:2,.091-.028*progress,.016,-.228*reach,.172)
      wood.limb(branch.chain,branch.radii,fine?7:mid?4:3,heart,.00042)
      const twig=random(113*seed+17*i+fan)
      const brightness=.659+.413*t+.367*progress+turn()*.23
      for(let j=0;j<4;j++){
        const start=on(branch.chain,.14+.251*j)
        const az=heading+(j%2?1:-1)*(.311+twig()*.918)
        const len=(1.237+1.084*twig())*(1.-.327*progress+.117*turn())
        const up=len*(.683*(twig()-.681)+.171*progress)
        const lift=.167+.417*twig()
        const intensity=brightness*(.751+.312*twig()+.043*j)
        const m=seed*319+i*29+fan*4+j
        if(tier===2){
          const top=start.clone().add(polar(az,len+.357,up+.065))
          green.frond(1,start,top,len*1.231,lift,az*.71,pigment(intensity),1)
        }else bow(wood,green,start,az,len,up,lift,.052,1,m,tier,intensity)
        if((draped&&j===0)||twig()>.819){
          const atBase=.391+twig()*.39
          const end=polar(az,len*atBase,up*atBase+Math.sin(atBase*Math.PI)*lift).add(start)
          const shroud=V(.053+.067*twig(),-(.649+twig()*(draped?2.54:1.55)),-.021).add(end)
          const width=.381+.378*twig()
          green.frond(5,end,shroud,width,.061,az,pigment(.886),fine?4:1,.17,.192,.00041,.169)
          if(fine)green.frond(5,end,shroud,width*.651,.171,az+1.55,pigment(.81),3,.14,.217,.00041,.192,true)
        }
      }
    }
    if(tier<2){
      const o=on(yoke.chain,.139)
      broken(wood,o,a-.89,.74+.68*u(),.074,tier,heart)
    }else u()
  }
  for(let i=0;i<6;i++){
    const p=axis(.844+.029*i)
    bow(wood,green,p,.528+i*2.43,1.688,1.49-.177*i,.297,.056,1,seed*83+i*91,tier,1.238)
  }

}

function snag(wood:Branches,green:Branches,seed:number,tier:Tier){
  const u=random(seed)
  const h=6.5
  const q=polar(seed*.945,u()*.86+.129,h)
  const {chain,radii}=curved(V(0,-1.417,0),q,11,.521,.169,.0,.231)
  chain.push(q.clone().add(V(.073,.286,.042)))
  radii.push(.147)
  const sides=tier===0?13:7
  wood.limb(chain,radii,sides,silver,.00013,.29,1.83)
  fracture(wood,q,chain[chain.length-1],sides,.147,seed*103,.00013)
  feet(wood,random(seed),.47,6,tier)
  for(let i=0;i<7;i++){
    const p=chain[4+i]
    const length=1.27*u()+.48
    const heading=seed+i*2.319
    const tip=p.clone().add(polar(heading,length,2.423*u()))
    const limb=curved(p,tip,5,.138,.047,-.348,.191)
    const count=tier===0?7:4
    wood.limb(limb.chain,limb.radii,count,silver)
    fracture(wood,limb.chain[limb.chain.length-2],tip,count,.047,seed+19*i)
    broken(wood,limb.chain[3],heading+1.675,.713,.082,tier,silver)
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
