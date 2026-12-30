import { clamp, random, TAU } from '../math.ts'
import { Branches, V, at, curved, pigment, polar, type Vec, type Organ, type Tier } from './botany.ts'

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
  const k=slot===0?1:slot===1?.93:.61
  const side=polar(angle+Math.PI*.5,1)
  const lobes=slot===0?9:7
  const cuts=tier===0?7:3
  const {chain,radii}=curved(p,q,cuts,r,.009,sag,.083)
  const endWidth=(.441+l*.246)*k
  if(tier<=1)wood.limb(chain,radii,tier===0?6:3,heart)
  const color=pigment(tone,slot===0?.81:1,slot===0?.981:1,slot===0?.884:.872)
  if(tier===2){
    const extent=.341*endWidth
    const top=q.clone().add(polar(angle,extent,.163))
    const near=at(p,q,.055)
    const breadth=Math.max(endWidth*2.319,l*.713)
    if(r>.052)wood.limb([p,at(p,q,.583)],[r,.021],3,heart)
    green.frond(slot,near,top,breadth,sag,.579*(u()-.5),color,1,0,.0)
    if(l>1.3)green.frond(slot,near,top,breadth*.911,sag,1.516+u()*.542,color,1,0,.0)
    return
  }
  const thick=tier===0
  for(let j=0;j<lobes;j++){
    const t=.14+j*.841/lobes
    const extend=(.71+.371*Math.sin(t*5.2))*(.791+u()*.391)*endWidth
    const pos=t*cuts
    const base=at(chain[Math.floor(pos)],chain[Math.ceil(pos)],pos%1)
    for(const sign of [-1,1]){
      const head=base.clone().addScaledVector(side,extend*sign)
      const angleY=angle+.138*(u()-.5)
      const rise=(u()-.55)*extend*.67+.11
      head.add(polar(angleY,extend*(.526+.481*u()),rise))
      const tint=color.clone().multiplyScalar((.736+.382*u())*(.693+.373*t))
      const width=extend*(.86+.234*u())
      const roll=sign*(.056+u()*.734)
      const curve=(u()-.42)*.29*extend
      if(!thick&&j%3!==1)continue
      if(!thick){
        head.add(polar(angle,.27*extend))
        green.frond(slot,base,head,width*1.638,curve,roll,tint,2,0,.13,.00041,.068,sign>0)
      }else{
        green.frond(slot,base,head,width,curve,roll,tint,3,.183,.183,.00041,.061,sign>0)
        if(j%2===0){
          const tip=at(base,head,.651)
          tip.y+=extend*.32
          green.frond(slot,base,tip,width*.872,curve*.151,roll+.96,tint,2,.141,-.182,.00041,.083,sign<0)
        }
      }
    }
  }
  const stem=at(p,q,.741)
  stem.y+=Math.sin(.741*Math.PI)*sag
  const tip=q.clone().add(polar(angle,endWidth*.511,.226))
  for(let i=0;i<2;i++){
    green.frond(slot,stem,tip,endWidth*(i?.69:.911),.066,i*1.46-.13,color,thick?3:1,.17,.171)
  }
}

function conifer(wood:Branches,green:Branches,form:Form,seed:number,tier:Tier){
  const u=random(seed)
  const [height,r]=standard[form]
  const fork=form==='fork',wide=form==='umbrella'
  const bend=wide?.967:.757
  const axis=(t:number)=>V((Math.sin(t*6.3+seed)*.52+.417)*t*bend,height*t,
    (Math.cos(t*9.1+seed)*.41+.289)*t*bend)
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
  const lower=wide?.548+.118*u():fork?.355:.231+u()*.237
  const tints=.96+u()*.35
  // Consume the same age and branch lengths on the simplified crown.
  // Skipping a draw must not change the seed of the next living limb.
  for(let i=0;i<18;i++){
    const t=.047+lower*(i+.411*u())/18
    const l=.174+u()*.48+(i/18)**3*.94,r=.063+.047*u()
    if(!simple&&i%3!==1)scar(wood,axis(t),radius(t),i*2.41,l*.429,r*.87,tier,seed*29+i)
  }
  // Alternate clustered whorls with gaps left by old, shed lower branches.
  function leader(skeleton:(t:number)=>Vec,low:number,reach:number,total:number,randomSeed:number){
    const roll=random(randomSeed)
    const start=roll()*TAU
    let theta=start
    for(let i=0;i<total;i++){
      const v=(i+.536*roll())/total
      const fraction=low+(1-low)*v
      const p=skeleton(fraction)
      const layer=.826+.236*Math.cos(23*v+.817)
      const size=wide?Math.pow(1.048-v,.337):Math.pow(1.037-v,.554)
      const length=reach*size*(.782+.345*roll())*layer
      const y=length*((wide?.173:-.163)+.651*v+.319*(roll()-.5))
      const sag=length*(wide?-.156+roll()*.168:-.167+roll()*.231)
      const r0=(.041+.029*length)*(.891+.284*roll())
      const intensity=(.829+.481*v+.273*roll())*tints
      theta+=2.364+.93*(roll()-.5)
      if(simple&&i%3===1&&v<.87)continue
      bow(wood,green,p,theta,length,y,sag,r0,0,randomSeed*121+i*3,tier,intensity)
    }
    const tip=skeleton(.926)
    for(let i=0;i<3;i++){
      green.frond(0,tip,skeleton(1.04),.873,.011,i*1.028,pigment(1.28),simple?1:3)
    }
  }
  leader(axis,lower,(wide?4.186:fork?2.846:2.963)*(.963+u()*.23),wide?55:73,seed+7)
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
  const spread=draped?4.13:3.162
  const branches=14
  const fine=tier===0,mid=tier===1
  for(let i=0;i<branches;i++){
    const t=.216+i/branches*.67
    const a=phase+i*2.39+u()*.43
    const p=axis(t)
    const length=spread*(1.28-.794*t)*(.826+.417*u())
    const height=length*(.511+.562*u())+t*.714
    const q=polar(a,length,height).add(p)
    const rise=(u()-.824)*length*.361
    const {chain,radii}=curved(p,q,fine?9:mid?4:3,.167-.088*t,.033,rise,.246)
    wood.limb(chain,radii,fine?9:mid?5:3,pigment(.884))
    const slot=1
    const twig=random(seed*271+i)
    const light=.926+.339*t+.19*u()
    for(let j=0;j<5;j++){
      // Attach shoots at the same fraction along the bough, even after
      // the main branch has been reduced from nine segments to three.
      const atShot=(.327+j*.119)*(chain.length-1)
      const start=at(chain[Math.floor(atShot)],chain[Math.ceil(atShot)],atShot%1)
      const heading=a+1.23*(j%2?1:-1)*(.617+.724*twig())
      const len=(1.34+.91*twig())*(1.-.231*t)
      const up=(twig()-.365)*1.044
      const lift=.523-.47*twig()
      if(tier===2){
        const top=start.clone().add(polar(heading,len+.23,up+.27))
        green.frond(slot,start,top,len*1.178,lift,heading*.89,pigment(light),1)
      }else bow(wood,green,start,heading,len,up,lift,.063,slot,seed*71+i*7+j,tier,light)
      if((draped&&j%2===0)||twig()>.812){
        const end=polar(heading,len*.766,up*.75+.073).add(start)
        const shroud=V(.237,-(.767+twig()*2.047),-.021).add(end)
        const width=.596+.439*twig()
        green.frond(5,end,shroud,width,.017,heading,pigment(.97),fine?4:1,.17,.192,.00041,.169)
        if(fine)green.frond(5,end,shroud,width*.651,.171,heading+1.55,pigment(.81),3,.14,.217,.00041,.192,true)
      }
    }
    bow(wood,green,at(p,q,.921),a,1.116,.637+u()*.65,.328,.059,slot,seed*77+i*3,tier,light)
  }
  for(let i=0;i<5;i++){
    const p=axis(.879+.019*i)
    bow(wood,green,p,i*2.43,1.73,2.13-.171*i,.371,.061,1,seed*83+i*91,tier,1.211)
  }
}
function treeFern(wood:Branches,green:Branches,seed:number,tier:Tier){
  const u=random(seed)
  const h=4.8,r=.237
  const stem=[V(0,-.939,0)],radii=[.41]
  const n=tier===0?14:tier===1?7:4
  const bend=polar(seed*.831,.277)
  for(let i=0;i<=n;i++){
    const f=i/n
    stem.push(V(bend.x*f**2,h*f,bend.z*f**2))
    radii.push(r*(1.-.48*Math.sin(f*2.67)+.181*Math.exp(-f*29)))
  }
  wood.limb(stem,radii,tier===0?10:6,pigment(.751,1,.846,.683),.00211,.236,1.721)
  const mid=stem[n+1]
  const count=21+Math.floor(u()*12)
  const cuts=tier===0?9:tier===1?4:2
  for(let i=0;i<count;i++){
    const t=i/count,angle=i*2.363+seed+.36*u()
    const lower=i<4
    const colour=lower?pigment(.59,1.371,.682,.216):pigment(.759+.423*u(),.97,.896,.751)
    const l=lower?.434+.774*u():(.68+.338*Math.sin(t*4.44))*(1.913+.99*u())
    const dy=(lower?-2.13+u()*.51:-.945+2.826*t*t)+.57*(u()-.5)
    const p=mid.clone().add(polar(angle,.063,(t-1)*.52))
    const q=polar(angle,l,dy).add(p)
    const lift=(.397+.56*u())*(1-.39*t)
    const width=.72+.374*u()
    green.frond(4,p,q,width,lift,(u()-.5)*1.12,colour,cuts,tier===2?0:.337,(u()-.5)*.819,.0021,.158,i%2===0)
  }
  if(tier===0)for(let i=0;i<32;i++){
    const p=at(stem[n-2],mid,u()*.91)
    broken(wood,p,i*2.377,.168+.162*u(),.089,0,heart)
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
