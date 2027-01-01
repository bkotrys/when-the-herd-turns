import {random,TAU} from '../math.ts'
import {Branches,V,at,pigment,polar,type Vec,type Tier} from './botany.ts'

// One turn of the fibrous mantle. Run down the same half of the atlas
// on the much smaller rootlets and broken bases of old fronds.
function stem(wood:Branches,path:Vec[],width:number[],sides:number,colour:Vec,start:number,end:number,stiffness=.00211,flutes=0){
  const first=wood.motion.length
  wood.limb(path,width,sides,colour,stiffness,flutes,1.63)
  const uv=wood.texcoords
  const origin=uv[first+1]
  const scale=(end-start)/(uv[uv.length-1]-origin)
  for(let i=first;i<uv.length;i+=2){
    uv[i]=((i-first)/2%(sides+1))/sides+path[0].x+path[0].z
    uv[i+1]=start+(uv[i+1]-origin)*scale
    // Keep this longitudinal coordinate when offsetting repeated bark.
    wood.motion[i+1]=-2
  }
}

// Thick strands split out of the mantle where it meets the soil.
// Their last segment descends steeply enough to catch a sloping bank.
function mantle(wood:Branches,green:Branches,seed:number,tier:Tier){
  if(tier===2)return
  const u=random(seed*1347+941)
  for(let i=0;i<13;i++){
    const a=TAU*(i+.467*u())/13
    const h=.294+u()**2*.867
    const turn=(u()-.5)*.696,lean=(u()-.5)*.387
    const reach=.384+u()**1.23*.493
    const q=.062+u()*.063,brightness=.596+u()*.461
    const v=.084+.072*u()
    const base=polar(a,.122,h)
    const wrap=polar(a+turn,.211,h*.59)
    const fork=polar(a+turn+lean,.143+.247*reach,.118+.109*h)
    const bend=polar(a+turn+.39*lean,.72*reach,.078+.102*u())
    const toe=polar(a+.7*turn,reach,-.119-.068*u())
    const end=polar(a+turn,reach+.036,-1.07*reach-.117)
    if(tier===0){
      stem(wood,[base,wrap,fork,bend,toe,end],[q*.42,q*.749,q,q*.753,q*.414,.005],7,pigment(brightness),.412,v,.00016,.106)
      const off=polar(a+.47+turn,reach*.658+.087,.092)
      const tip=polar(a+.54+turn,.719*reach+.134,-.164)
      const sub=tip.clone().add(V(.014,-.673,-.071))
      stem(wood,[at(fork,bend,.269),off,tip,sub],[q*.52,q*.424,q*.17,.002],4,pigment(.751),.32,v,.00014)
    }else if(i%3!==1){
      stem(wood,[base,fork,toe,end],[q*.68,q,.031,.003],4,pigment(brightness),.4,v)
    }
  }
  // Small epiphytes in the moist crevices. Their stalks start inside
  // the solid mantle, keeping them attached in a gust.
  const sprout=random(seed*17+827)
  const n=2+Math.floor(sprout()*4)
  for(let i=0;i<n;i++){
    const a=TAU*sprout(),height=.188+.58*sprout()**2
    const base=polar(a,.169,height)
    const size=.169+.197*sprout()
    for(let j=0;j<5;j++){
      const side=a+(sprout()-.5)*1.99
      const length=(1.61-j*.21)*size
      const tip=base.clone().add(polar(side,length,(sprout()-.136)*size))
      const q=.407+.338*sprout()
      green.frond(4,base,tip,size*.423,size*.258,(sprout()-.5)*1.5,pigment(q,.879,1,.551),
        tier===0?4:2,tier===0?.152:0,.454,.00008,.023)
    }
  }
}

export function treeFern(wood:Branches,green:Branches,seed:number,tier:Tier){
  const u=random(seed)
  const bend=polar(seed*.831,.277)
  const curve=polar(seed*.519,.092)
  const stalk=(f:number)=>bend.clone().multiplyScalar(f*f).addScaledVector(curve,Math.sin(f*Math.PI)).setY(f*4.8)
  const fat=(f:number)=>.208-.077*Math.sin(f*2.83)+.077*Math.exp(-f*13)+.023*Math.sin(16*f+seed)*Math.exp(-f*4)
  const spine=[V(0,-.344,0)]
  const widths=[.327]
  const count=tier===0?24:tier===1?10:5
  for(let i=0;i<=count;i++){
    const f=i/count
    spine.push(stalk(f))
    widths.push(fat(f))
  }
  spine.push(stalk(1.014))
  widths.push(.012)
  stem(wood,spine,widths,tier===0?16:tier===1?9:6,pigment(.963,1,.963,.891),.012,.975,.00211,.235)
  mantle(wood,green,seed,tier)
  const mid=stalk(1)
  const leaves=21+Math.floor(u()*12)
  const cuts=tier===0?9:tier===1?4:2
  for(let i=0;i<leaves;i++){
    const t=i/leaves,angle=i*2.363+seed+.36*u()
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
  if(tier===2)return
  // Broken, partly decayed leaf bases persist in a loose spiral, getting
  // shorter with age down the trunk. Each emerges from below its scar.
  for(let i=0;i<46;i++){
    const age=i/46,angle=seed+i*2.398+.341*u()
    const l=(.014+.077*u()+.204*(1-age)**2)*(.51+.49*u())
    const f=.95-.338*age**1.64+.009*u()
    const core=stalk(f),r=fat(f)
    const y=l*(1.596-1.026*u())+.046
    const p=core.clone().add(polar(angle,r*.497,-.148))
    const knee=core.clone().add(polar(angle,r+.011,.0))
    const lip=core.clone().add(polar(angle+.083,r+l,y))
    const end=lip.clone().add(polar(angle-.27,.021,.022))
    const c=pigment(.71+u()*.616,1,.871,.793)
    if(tier===0)stem(wood,[p,knee,lip,end],[.036,.053+.019*(1-age),.016+.027*(1-age),.002],5,c,.219,.313)
    else if(i<14)stem(wood,[p,knee,end],[.033,.073,.005],3,c,.219,.315)
  }
}
