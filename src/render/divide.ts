import {clamp, mix, noise, smooth} from '../math.ts'
import {volcano} from '../terrain.ts'

// Each divide gives a long, roughly horizontal crest. The asymmetric
// spurs descend towards the player. Keep a low pass to the ENE, between
// the active cone and the sea. Positions are shared by the terrain worker
// and the fine drainage model in tools/art.
type Crest=[number,number,number]
type Span={
  x:number;z:number;y:number
  dx:number;dz:number;dy:number
  inverse:number;grade:number
}
const spans=new Map<number,Span[]>()
const key=(x:number,z:number)=>Math.floor(x/128)+64*Math.floor(z/128)
function ridge(grade:number,...knots:Crest[]){
  for(let i=1;i<knots.length;i++){
    const [x,z,y]=knots[i-1],[u,v,h]=knots[i]
    const dx=u-x,dz=v-z
    const s={x,z,y,dx,dz,dy:h-y,inverse:1/(dx*dx+dz*dz),grade}
    const pad=Math.max(y,h)/grade+1
    for(let b=Math.floor((Math.min(z,v)-pad)/128);b<=(Math.max(z,v)+pad)/128;b++)
      for(let a=Math.floor((Math.min(x,u)-pad)/128);a<=(Math.max(x,u)+pad)/128;a++){
        const slot=a+b*64
        if(!spans.has(slot))spans.set(slot,[])
        spans.get(slot)!.push(s)
      }
  }
}

// Old, high peaks across the northern trench, a glacial cirque in the west
// and a steep, serrated wall facing back into the valley from the south.
ridge(1.11,[-795,-454,121],[-656,-544,251],[-582,-556,178],[-519,-528,225],
  [-453,-609,226],[-328,-716,327],[-246,-727,266],[-184,-738,243],[-107,-706,159],[-65,-769,109])
ridge(1.31,[-543,-534,261],[-511,-426,198],[-400,-395,118])
ridge(1.19,[-328,-716,306],[-253,-535,203],[-239,-477,187],[-190,-385,84])
ridge(1.22,[-770,-532,186],[-695,-312,282],[-771,-224,237],[-698,-183,318],
  [-679,-125,272],[-761,-61,278],[-762,-19,353],[-733,29,361],[-690,57,326],[-744,182,154],
  [-674,262,252],[-601,312,235],[-592,401,152])
ridge(1.35,[-742,10,337],[-597,-10,189],[-555,-43,142],[-436,-29,97])
ridge(1.36,[-688,-187,307],[-591,-238,229],[-497,-183,129])
ridge(1.07,[-683,456,175],[-481,598,289],[-418,507,173],[-340,574,194],
  [-222,653,213],[-157,602,310],[-115,612,287],[-65,615,275],[5,658,183],
  [52,577,240],[99,556,143],[195,632,268],[238,679,246],[353,673,93])
ridge(1.36,[-169,600,319],[-115,518,239],[-140,436,177],[-127,372,99])
ridge(1.2,[189,621,272],[174,517,172],[131,435,118])

function crest(x:number,z:number){
  const reach=spans.get(key(x,z))
  if(!reach)return 0
  let y=0
  for(const a of reach){
    const u=x-a.x,v=z-a.z
    const s=clamp((u*a.dx+v*a.dz)*a.inverse)
    const dx=u-a.dx*s,dz=v-a.dz*s
    const height=a.y+s*a.dy-a.grade*Math.sqrt(dx*dx+dz*dz)
    if(height>y)y=height
  }
  return y
}

function oldRange(x:number,z:number){
  // Fractures at different scales share a dip but break along different
  // planes. Vary their spacing more on the lower slopes than on the arêtes.
  const a=.807*x+.592*z,b=.807*z-.592*x
  const p=noise(a*.007,b*.0081,991),q=noise(b*.012,a*.0091,79)
  const s=noise(a*.024,b*.019,625),t=noise(b*.022,a*.029,27)
  const u=x+36*p+15*s+5*noise(a*.062,b*.035,855),v=z+38*q+14*t+6*noise(b*.044,a*.039,83)
  const y=crest(u,v)
  if(y<=0)return 0
  const g=noise(u*.039+v*.025,v*.037-u*.012,549)
  const h=noise(a*.104,b*.097,91)
  const rib=1-Math.abs(noise(u*.021,v*.011+.23*s,68))
  const ledge=1-Math.abs(noise(b*.061+.3*h,a*.037,8521))
  const talus=25.3*rib*rib+10.2*ledge*ledge+8.7*g+2.82*h+1.12*noise(x*.241,z*.216,337)
  return y+smooth(0,79,y)*(talus-19+22.3*s-15.4*t)
}

export const plumeBase=180
function caldera(x:number,z:number,d:number){
  const inv=1/Math.max(4,d)
  const u=x*inv,v=z*inv
  const r=noise(2.7*u,2.7*v,90),f=noise(5.1*u,5.1*v,417)
  // Follow the fall line from a broken crater lip out into the ash fan.
  const wide=smooth(12,75,d)
  const tilt=.093*r+.058*f*wide
  const lobe=1-Math.abs(noise(10*u+.015*d+tilt,10*v+.47*r,274))
  const groove=1-Math.abs(noise(20*u+f*.42,20*v+.019*d,42))
  const lip=21.4+3.1*r+1.23*f
  const radius=d*(1+tilt)+3.3*noise(x*.061,z*.059,89)+wide*9.4*noise(x*.021+.28*r,z*.018,434)
  const skirt=clamp(1-Math.max(0,radius-lip)/318)
  const bowl=113*(1-smooth(.22,1.,d/lip))
  const gravel=1.48*noise(x*.075,z*.089,751)+.96*noise(x*.156,z*.172,44)
  const lava=7.21*r+(1.54+2.13*wide)*f+gravel+5.4*noise(x*.039,z*.042,41)
  const fluting=(11.7*lobe*lobe-5.3+7*tilt)*smooth(35,118,d)-6.5*groove**3*smooth(69,182,d)
  const shelf=6.1*noise(x*.011,z*.01,85)+3.3*noise(x*.031,z*.037,391)
  return 3+195*skirt**1.54+(lava+fluting+shelf*wide)*smooth(0,.63,skirt)-bowl
}

export function backbone(x:number,z:number,base:number){
  const dx=x-volcano.x,dz=z-volcano.z
  const d2=dx*dx+dz*dz
  if(d2<340*340){
    const d=Math.sqrt(d2)
    base+=Math.max(0,caldera(dx,dz,d)-base)*(1-smooth(259,340,d))
  }
  if(x>417||x> -323&&Math.abs(z)<314)return base
  const edge=smooth(0,98,Math.max(-x-323,Math.abs(z)-314))*(1-smooth(213,406,x))
  const h=oldRange(x,z)
  return mix(base,Math.max(base,h),edge*smooth(0,31,h))
}

// A chain of highly eroded islands beyond the steep submarine shelf.
// Long axes follow the same fracture. Offset the two ranks to leave open
// water between outliers, including a clear horizon from the estuary.
const islands=[
  [531,-244,76,151,77,.18],[492,-180,63,45,66,.46],
  [492,-114,21,21,19,.02],[581,-277,48,108,92,.57],
  [664,317,107,152,83,.37],[581,203,31,42,37,.59],
  [632,137,19,37,17,-.31],[747,447,116,151,84,-.47],
  [783,-612,186,274,147,.14],[731,-420,84,172,90,-.52],
  [983,-327,127,218,87,.61],[952,285,43,135,32,.23],
]
export function archipelago(x:number,z:number,bed:number){
  if(x<407||x>1190)return bed
  const p=noise(x*.016,z*.01,817),q=noise(z*.029,x*.024,91)
  const u=x+17*p+7*q,v=z+12*noise(z*.017,x*.024,963)
  const rib=1-Math.abs(noise(u*.053+.18*q,v*.031,126))
  let top=bed
  for(const [a,b,width,length,h,lean] of islands){
    if(Math.abs(v-b)>length*1.41)continue
    const e=(u-a+lean*(v-b))/width,n=(v-b)/length
    const r=Math.sqrt(e*e+n*n)
    if(r>1.41)continue
    const radius=r+.127*q-.15*rib*rib
    const scarp=1-smooth(.61,1.04,radius)
    const cap=Math.max(0,1.04-radius)
    const hilly=.961+.213*noise(u*.017,v*.034,563)+.091*rib
    const stone=h*hilly*(.39*scarp+.68*cap)-7.2+6*p+5*q
    top=Math.max(top,stone)
  }
  return mix(bed,top,smooth(407,457,x)*(1-smooth(1120,1190,x)))
}

// Three quarters of a metre per sample over the headwaters, eroded
// stone and islands. The playable floor keeps its own finer relief.
export const drainage={x:-960,z:-864,side:2304,spacing:.75}
