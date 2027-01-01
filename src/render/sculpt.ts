import * as T from 'three'
import { smooth } from '../math.ts'
import type { Kind } from '../sim/species.ts'

/** In the source weights the hock pulls roughly a third of the central pad
 * backward even when the metatarsal is perfectly still. Keep some give in the
 * soft tissue and transfer the load to the foot, fading out above the ankle. */
function seatPads(mesh:T.SkinnedMesh) {
  const {position,skinWeight,skinIndex}=mesh.geometry.attributes
  const sk=mesh.skeleton
  const parts=sk.bones.map((bone,index)=>{
    if(!/^(Left|Right)(Hand|Foot)$/.test(bone.name))return undefined
    const height=sk.boneInverses[index].clone().invert().elements[13]
    return height
  })
  for(let i=0;i<position.count;i++){
    for(let k=0;k<4;k++){
      const index=skinIndex.getComponent(i,k)
      const height=parts[index]
      if(!height||skinWeight.getComponent(i,k)<.16)continue
      const amount=.88*(1-smooth(.135,1.24,position.getY(i)/height))
      if(!amount)continue
      let extra=0
      for(let j=0;j<4;j++){
        if(j===k)continue
        const src=skinIndex.getComponent(i,j)
        if(!/Hock|Wrist|Shin|ArmLower/.test(sk.bones[src].name))continue
        const w=skinWeight.getComponent(i,j)
        extra+=amount*w
        skinWeight.setComponent(i,j,w*(1-amount))
      }
      skinWeight.setComponent(i,k,skinWeight.getComponent(i,k)+extra)
      break
    }
  }
  skinWeight.needsUpdate=true
}

/** The tips of four teeth on the maxilla inherited weights from the
 * opposing jaw. Splitting at the measured gap keeps them rigid in a bite. */
function seatTeeth(mesh:T.SkinnedMesh){
  const {position,skinWeight,skinIndex}=mesh.geometry.attributes
  const head=mesh.skeleton.bones.findIndex(b=>b.name==='Head')
  for(let i=0;i<position.count;i++){
    const z=position.getZ(i),y=position.getY(i)
    // The last tooth on the right sits outside the resting lip. Follow
    // the same socket, recess the crown and taper the offset at its root.
    const x=position.getX(i)
    const rear=x>-.369&&x<-.303&&y>4.724&&y<4.867&&z>3.586&&z<3.654
    if(!rear&&(z<3.964||y<4.477+Math.max(0,4.18-z)*.458))continue
    skinIndex.setXYZW(i,head,0,0,0)
    skinWeight.setXYZW(i,1,0,0,0)
  }
  skinWeight.needsUpdate=skinIndex.needsUpdate=true
}

// Socket x, z, root and tip heights, medial and vertical clearance, and
// the distal bend measured on each pair of crowns in the bind pose.
const arc=[
  [.245,4.004,4.785,4.632,.008,.000,.025],
  [.228,4.096,4.766,4.551,.031,.037,.036],
  [.217,4.203,4.742,4.604,.006,.000,.024],
  [.206,4.303,4.716,4.586,.007,.000,.026],
  [.193,4.396,4.687,4.489,.015,.069,.036],
  [.173,4.482,4.666,4.493,.013,.067,.039]
]
function crown(p:T.Vector3){
  const {x,y,z}=p
  if(x>-.369&&x<-.303&&y>4.724&&y<4.867&&z>3.586&&z<3.654)
    p.x+=.045*(1-smooth(4.812,4.877,y))
  if(z<3.964||z>4.525||y>4.785||y<4.477+Math.max(0,4.18-z)*.458)return
  const side=Math.sign(x)
  const [cx,cz,root,tip,recess,lift,bend]=arc[z<4.047?0:z<4.147?1:z<4.249?2:z<4.342?3:z<4.433?4:5]
  if(y>=root||Math.abs(Math.abs(x)-cx)>.042)return
  // Spread the lift over the entire crown. Short falloffs can invert
  // the enamel near the tip as soon as the lift exceeds the local slope.
  const t=(root-y)/(root-tip),amount=t*t*(2-t)
  const waist=amount*.436
  p.x-=side*(recess*amount+(Math.abs(x)-cx)*waist)
  p.y+=lift*amount
  p.z-=(z-cz+bend*t*t)*waist
}

// The original upper teeth share vertices with the surrounding maxilla.
// Fold their exposed tips back into the gum bed before fitting the worn
// cutting edge. Leave the opposite jaw and the lips free to move.
function gumBed(p:T.Vector3){
  if(p.z<6.036||p.y>11.32)return
  const gap=p.y-11.053+.287*(p.z-6.295)
  if(gap<-.092||gap>.157)return
  const last=bulge(0,(p.y-11.116)/.088,(p.z-6.19)/.094)
  const w=smooth(-.092,-.041,gap)*(1-smooth(-.04,.157,gap))*
    smooth(6.202,6.347,p.z)*(1-smooth(6.838,6.973,p.z))*smooth(.131,.181,Math.abs(p.x))
  p.x*=1-.138*w-.116*last*smooth(.163,.221,Math.abs(p.x))
  p.y+=.043*w
}

/** Blend four new influences into the original four, keeping the strongest
 * four in total and preserving unit sum on both sides of each UV seam. */
function throatBlend(mesh:T.SkinnedMesh,kind:Kind){
  const {position,skinWeight,skinIndex}=mesh.geometry.attributes
  const bones=mesh.skeleton.bones
  const rex=kind==='rex',large=kind==='brachio'
  const joints=(large?['Neck4','Neck5','Head','Jaw']:rex?['Neck1','Neck2','Head','Jaw']:['Neck2','Neck3','Head','Jaw']).map(k=>bones.findIndex(b=>b.name===k))
  for(let i=0;i<position.count;i++){
    const x=Math.abs(position.getX(i)),y=position.getY(i),z=position.getZ(i)
    let w:number,blend:number[]
    if(rex){
      if(y<3.19||y>4.42||z<2.39||z>3.32||x>.47)continue
      w=smooth(3.19,3.605,y)*(1-smooth(4.016,4.42,y))*
        smooth(2.39,2.73,z)*(1-smooth(3.034,3.32,z))*(1-smooth(.264,.47,x))
      const u=(y-3.852)*.83+(z-2.918)*.55
      const lift=smooth(-.296,.31,u)
      const hyoid=.28+.38*smooth(-.36,.127,u)
      const jaw=.83*smooth(-.21,.25,u)*(1-smooth(.043,.339,x))
      blend=[(1-lift)*(1-hyoid),(1-lift)*hyoid,lift*(1-jaw),lift*jaw]
    }else if(large){
      if(z<4.983||z>5.984||y<10.34)continue
      const u=z-5.549-(y-10.83)*.073
      w=(1-smooth(.16,.33,Math.abs(u)))*smooth(10.36,10.61,y)
      const long=smooth(-.341,.251,u)
      const lower=.206*smooth(.019,.271,u)*(1-smooth(11.02,11.222,y))
      blend=[0,1-long,long-lower,lower]
    }else{
      if(z<.336||z>.614||y<.966||y>1.539||x>.165)continue
      // The ventral pouch, cheek and nape share one continuous band.
      // Its forward end stops short of the eye socket and bill hinge.
      w=smooth(.336,.431,z)*(1-smooth(.523,.614,z))*smooth(.966,1.077,y)*
        (1-smooth(1.403,1.539,y))*(1-smooth(.106,.165,x))
      const u=z-.492+(y-1.204)*.247
      const lift=smooth(-.094,.071,u)
      const hinge=.26+.68*smooth(1.08,1.317,y)
      const beak=.67*smooth(.468,.58,z)*(1-smooth(1.13,1.271,y))
      blend=[(1-lift)*(1-hinge),(1-lift)*hinge,lift*(1-beak),lift*beak]
    }
    if(w<.001)continue
    const original=new Map<number,number>()
    for(let k=0;k<4;k++){
      const bone=skinIndex.getComponent(i,k)
      original.set(bone,(original.get(bone)??0)+(1-w)*skinWeight.getComponent(i,k))
    }
    for(const [k,id]of joints.entries())original.set(id,(original.get(id)??0)+blend[k]*w)
    const top=[...original.entries()].sort((a,b)=>b[1]-a[1]).slice(0,4)
    const sum=top.reduce((s,p)=>s+p[1],0)
    for(let k=0;k<4;k++){
      skinIndex.setComponent(i,k,top[k]?.[0]??0)
      skinWeight.setComponent(i,k,(top[k]?.[1]??0)/sum)
    }
  }
  skinWeight.needsUpdate=skinIndex.needsUpdate=true
}

const prepared=new WeakSet<T.BufferGeometry>()
// Smooth signed falloffs keep split UV borders and the neck seam together.
function bulge(x:number,y:number,z:number){
  return Math.exp(-x*x-y*y-z*z)
}

// Shape the paired bosses, the arch beneath the eye and the recess in
// front of it with the same continuous field on head, lids and lip rolls.
// The crest is asymmetric and interrupted over the inner corner of the eye.
function rexSkull(p:T.Vector3,x:number,y:number,z:number){
  const u=Math.abs(x),side=Math.sign(x)
  const crown=bulge(u/.32,(y-5.587)/.239,(z-3.048)/.369)
  const temple=bulge((u-.458)/.176,(y-5.187+.112*(z-3.24))/.135,(z-3.237)/.164)
  const masseter=bulge((u-.394)/.252,(y-4.684)/.394,(z-3.122)/.287)
  const arch=bulge((u-.476)/.133,(y-4.988+.29*(z-3.37))/.106,(z-3.349)/.369)
  const rear=bulge((u-.43)/.125,(y-5.19)/.218,(z-3.474+.267*(y-5.184))/.076)
  const line=y-5.371+.117*(z-3.59)+.013*side
  const cap=bulge((u-.382)/.107,line/.086,(z-3.554)/.199)
  const peak=bulge((u-.344)/.096,(line-.042)/.109,(z-3.513+.28*line)/.093)
  const brow=bulge((u-.323)/.113,(line+.027)/.097,(z-3.781-.17*line)/.072)
  const basin=bulge((u-.251)/.149,(y-5.066+.21*(z-4.023))/.106,(z-4.03)/.221)
  const rim=bulge((u-.291)/.112,(y-5.019)/.192,(z-3.85+.334*(y-5.134))/.067)
  // Two low nasal ridges converge toward the nares. The soft intervening
  // tissue leaves a shallow slot visible even on the silhouette at grazing angles.
  const height=y-5.254+.543*(z-4.054)
  const nasal=bulge((u-.115+.082*(z-4.182))/.069,height/.097,(z-4.193)/.384)
  const bridge=bulge(u/.244,height/.164,(z-4.246)/.365)
  const edge=bulge((u-.247)/.125,(y-4.936+.22*(z-4.266))/.104,(z-4.272)/.309)
  const wear=.86+.069*Math.sin(z*39+side*2+y*9)+.061*Math.sin(z*57+side+y*19)
  const lateral=-.046*temple+.037*masseter+.043*arch+.037*rear+
    .036*cap+.012*peak+.029*brow-.045*basin+.017*rim+.031*edge
  p.x+=side*lateral*smooth(0,.154,u)+x*(.097*nasal+.134*bridge)
  p.y+=wear*(.038*cap+.064*peak+.056*brow+.032*nasal)+.033*bridge-.063*crown-.017*temple
  p.z+=-.021*peak+.012*nasal+.024*rim-.029*masseter
}

// The shield crosses a mesh seam. Work in a single frame attached
// to the skull, with the origin between the two brow horn sheaths.
function shieldShape(p:T.Vector3,x:number,y:number,z:number){
  const u=Math.abs(x)
  const fan=smooth(2.46,2.973,y)*smooth(3.783,4.244,z+.72*y)*(1-smooth(2.54,2.81,z))
  if(fan>0){
    const phi=Math.atan2(x,y-2.766)
    const radius=Math.hypot(x*.983,y-2.766)
    const rim=smooth(.68,.982,radius)
    const trough=Math.sin(phi*17.65+.37)+.46*Math.sin(phi*8.15-.13)
    const ribs=Math.cos(12.09*phi+.81*radius)
    // Ease the radial fluting into the top rim. Several very thin,
    // oblique source triangles there cannot support another crease.
    const texture=1-smooth(3.408,3.661,y)
    const centre=bulge(x/.162,0,0)
    const fold=bulge((u-.39)/.184,(y-3.23)/.51,0)
    p.x+=x*fan*(.238+texture*(.011*rim*trough+.059*fold))
    p.z+=fan*(-.123+.031*x*x+texture*(-.033+.213*x*x+.015*trough*rim+.009*ribs*rim+.053*centre+.043*fold))
    p.y+=texture*fan*(.017*trough*rim-.074*smooth(.37,1.34,Math.abs(phi))+.021*fold)
  }
  const neck=bulge(0,(y-2.26)/.79,(z-1.64)/.61)
  const mandible=bulge(0,(y-2.112)/.417,(z-2.754)/.372)
  const dewlap=bulge(0,(y-2.16)/.49,(z-2.225)/.378)
  const brow=bulge((u-.246)/.182,(y-2.573)/.118,(z-2.887)/.187)
  const cheek=bulge((u-.396)/.217,(y-2.346)/.26,(z-2.557)/.207)
  const nose=bulge(0,(y-2.19)/.282,(z-3.231)/.353)
  const beak=smooth(3.173,3.54,z)*(1-smooth(2.221,2.478,y))
  const pleat=Math.sin(26.87*y-11.79*z+Math.sin(z*12.23)+x*x*7.61)
  p.x*=1+.142*neck+.239*mandible+.137*brow+.221*cheek+.291*nose+.36*beak+.088*dewlap
  p.x+=x*(.021*dewlap+.017*neck)*pleat
  p.y+=.047*brow-.12*mandible-.121*dewlap-.016*beak+.054*nose+.014*dewlap*pleat
  p.z+=.046*smooth(2.62,3.72,z)-.045*cheek+.027*beak*smooth(2.22,1.719,y)
  p.y+=.027*bulge(u/.109,(y-2.379)/.104,(z-3.34)/.187)
  if(z>2.91&&u>.094&&y>2.425){
    // Fit the thickened base around the existing curved axis. The
    // last few centimetres are untouched, including both contact tips.
    const t=z-3.124
    const cap=smooth(2.91,3.127,z)*smooth(.094,.159,u)*smooth(2.425,2.61,y)*
      (1-smooth(3.353,4.009,z))
    const dx=u-(.257+.212*t-.14*t*t)
    const dy=y-(2.686+.464*t-.299*t*t)
    const growth=cap*(.28-.167*t+.042*Math.sin(56*z+19*dx+5*dy))
    p.x+=Math.sign(x)*(dx*growth+.013*cap)
    p.y+=dy*growth+cap*(.016-.004*t)
  }
}

export function sculpt(p:T.Vector3,kind:Kind) {
  const {x,y,z}=p
  const side=Math.abs(x)
  if(kind==='rex'){
    // Nuchal ridge, throat folds and the great caudofemoral muscle.
    const head=smooth(2.42,3.38,z)*smooth(3.57,4.35,y)
    const nose=smooth(3.56,4.29,z)
    const top=smooth(3.49,4.54,y)
    const ridge=bulge(side/.56,(y-4.34)/.94,(z-1.42)/1.44)
    const throat=bulge(side/.48,(y-3.68)/.60,(z-2.52)/.67)
    const neck=bulge(0,(y-4.15)/1.04,(z-2.1)/1.03)
    const folds=Math.sin(z*30-y*11+Math.sin(y*7)+3*x*x)*.007+
      Math.sin(31*y-18*z+.41*Math.sin(z*7))*.006
    const chest=bulge(0,(y-3.3)/.93,(z-1.37)/1.07)
    const bulk=bulge(0,(y-3.23)/.99,(z+1.79)/1.44)
    const cheek=bulge((side-.359)/.20,(y-4.96)/.281,(z-3.47)/.323)
    const jaw=bulge(0,(y-4.20)/.39,(z-3.65)/.57)
    p.x*=1+.183*neck+.089*chest+.081*bulk+head*(.039+.113*nose)+.087*cheek+.111*jaw
    p.x+=x*folds*neck*1.75
    p.y+=.283*ridge+.193*neck*top+throat*(folds-.073)
    p.y+=head*(.082*(y-4.85)+nose*(y-4.783)*.156)-.097*jaw
    p.y-=.051*bulge(side/.31,(y-5.55)/.27,(z-3.13)/.37)
    p.x+=x*.106*bulge((side-.249)/.121,(y-4.994)/.167,(z-4.391)/.248)
    p.y+=.066*bulk*(y-3.25)
    p.y+=.032*bulge((side-.17)/.12,(y-4.503)/.079,(z-4.344)/.269)
    p.z+=head*(z-3.08)*.047+neck*.012
    const flank=bulge((side-.93)/.22,(y-2.35)/.78,(z-.27)/.92)
    p.x+=x*(.038*flank+.028*bulge(0,(y-1.26)/.73,(z+.74)/1.14))
    p.y+=Math.sin(z*13.9+.59*Math.sin(9*z))*.006*ridge
    if(y>3.74&&z>2.16)rexSkull(p,x,y,z)
  }else if(kind==='trike'){
    shieldShape(p,x,y,z)
    const hump=bulge(x/.64,(y-3.1)/.4,(z-.74)/1.27)
    const shoulder=bulge((side-.69)/.351,(y-1.72)/.682,(z-1.28)/.522)
    const rib=bulge(0,(y-1.97)/.92,(z-.43)/1.52)
    p.y+=.137*hump+.021*shoulder
    p.x*=1+.095*rib+.107*shoulder
    p.y-=.107*bulge(0,(y-1.41)/.36,(z-.32)/.816)
    p.x+=x*.097*bulge(0,(y-.781)/.51,(z-1.41)/.464)
  }else if(kind==='brachio'){
    // The ribs hang in a sling between the limbs. Widen them towards
    // the costal arch, preserving the inner leg channels and planted pads.
    if(y>1.18&&y<7.53&&z<4.2){
      const blend=smooth(1.18,2.93,y)*(1-smooth(6.3,7.53,y))*(1-smooth(3.47,4.2,z))
      const inner=1-smooth(.52,1.336,side)
      const core=y-4.82-.226*z
      const breast=bulge(0,(core+.947)/1.32,(z-.19)/2.17)
      const sidewall=bulge(0,(core+.119)/1.605,(z+.094)/1.176)
      const loin=bulge(0,(y-4.77)/1.408,(z+2.42)/1.93)
      const tail=bulge(0,(y-4.33)/1.261,(z+3.983)/1.74)
      const haunch=bulge((side-1.742)/.765,(y-4.89)/1.401,(z+2.295)/1.187)
      const blade=bulge(0,(y-5.716)/1.26,(z-1.023+.332*(y-5.51))/.682)
      p.x+=x*blend*(.298*sidewall*(1-.716*smooth(.774,1.67,side))+.112*breast*inner+.173*tail-.092*haunch+.033*blade)
      p.y+=blend*(.176*loin+.132*sidewall+.131*blade-.124*haunch-
        (.186+.721*inner)*breast-.151*tail+.088*core*sidewall)
      p.z+=blend*(.089*breast-.062*loin+.084*blade)
      // Sweep the rear of the thigh into the base of the tail. The
      // rear tendon follows a shallower line down towards the knee.
      const back=smooth(-4.25,-2.924,z)*(1-smooth(-3.062,-1.49,z))
      const ham=back*bulge(0,(y-3.18)/1.262,0)*smooth(.209,.917,side)
      const gluteus=bulge((side-1.583)/.616,(y-4.81)/.993,(z+1.958+.38*(y-4.21))/.529)
      const tendon=bulge(0,(y-3.914)/1.361,(z+1.757+.413*(y-3.519))/.228)
      p.z+=blend*.561*ham
      p.y+=blend*(.127*ham-.132*tail+.072*gluteus)
      p.x+=x*blend*(.104*tail+.047*gluteus-.045*tendon-.051*ham)
    }
    // Ease the shafts toward a column, leaving the wrist and ankle
    // directly over their pads. The olecranon still projects behind.
    if(y>.531&&y<4.2&&z> -3.32&&z<3.12){
      const blend=smooth(.531,1.23,y)*(1-smooth(3.21,4.2,y))*smooth(.384,.904,side)*
        smooth(-3.32,-2.61,z)*(1-smooth(2.42,3.12,z))
      const hind=1-smooth(-.862,.427,z)
      const shin=bulge(0,(y-2.37)/1.31,(z+1.49)/1.041)
      const arm=bulge(0,(y-2.92)/.998,(z-1.063)/1.183)
      const shaft=bulge(0,(y-1.53)/.622,0)
      const ring=(.044+.076*shaft+.047*arm-.049*shin)*blend
      p.x+=Math.sign(x)*(side-1.21+.079*hind)*ring
      p.z+=(-.176*shin+.154*arm)*blend+(z+1.809*hind-1.523*(1-hind))*ring
    }
    const shoulder=bulge(0,(y-5.67)/1.31,(z-1.92)/1.72)
    const neck=smooth(5.2,7.44,y)*(1-smooth(10.21,11.44,y))
    const throat=bulge(0,(y-10.83)/.52,(z-5.71)/.53)
    const flex=Math.sin(23*y-4.71*z+Math.sin(7*x+y*2.71))
    const apron=smooth(5.32,6.978,y)*(1-smooth(8.746,10.804,y))
    const dewlap=smooth(.038,.675,z-3.73-.497*(y-8.34))*apron
    const spine=bulge(x/.391,0,(z-3.278-.577*(y-8.34))/.441)*neck
    p.x*=1+.049*shoulder+(.128+.024*flex)*neck+.128*throat+.116*apron
    p.y+=.221*shoulder+.096*spine-.098*dewlap
    p.z+=.061*throat+neck*(.045+.018*flex)+.213*dewlap-.145*spine
    p.y-=.091*throat
    if(z>5.46&&y>10.23){
      const f=smooth(5.46,6.26,z)*smooth(10.23,11,y)
      p.x*=1+.148*f
      p.y+=.114*f*(y-11.21)
      const brow=bulge((side-.288)/.109,(y-11.478+.104*(z-6.089))/.076,(z-6.066)/.193)
      const cheek=bulge((side-.245)/.142,(y-11.26)/.132,(z-5.939)/.243)
      const crest=bulge(0,(y-11.691)/.198,(z-6.227)/.221)
      const hinge=bulge((side-.252)/.126,(y-11.084)/.162,(z-5.892)/.228)
      const flare=bulge((side-.148)/.087,(y-11.571)/.064,(z-6.337)/.075)
      const muzzle=bulge(0,(y-11.155)/.092,(z-6.664)/.233)
      const rear=smooth(5.46,5.808,z)
      p.x+=x*rear*(.139*brow+.064*cheek+.11*crest+.121*hinge+.12*flare+.054*muzzle)
      p.y+=rear*(.019*brow+.064*crest-.018*hinge+.026*muzzle)
      p.z+=rear*(.025*crest-.016*cheek-.012*flare)
    }
  }else if(kind==='raptor'){
    const neck=bulge(0,(y-.785)/.169,(z-.372)/.172)
    const wing=bulge((side-.125)/.065,(y-.55)/.20,(z-.258)/.143)
    p.x*=1+neck*.16+.042*wing
    p.y+=neck*.014+.011*bulge(0,(y-.67)/.10,(z-.19)/.29)
  }else if(kind==='ptera'){
    const crest=smooth(1.334,1.459,y)*(1-smooth(.49,.633,z))
    const y0=y-1.355,z0=z-.49
    p.z+=crest*(-.537*y0+.389*z0)
    p.y+=crest*(-.041*y0+.253*z0)
    p.x*=1+.371*crest
    const beak=smooth(.793,1.397,z)
    p.y+=.058*beak*beak+.031*smooth(1.207,1.476,z)
    p.z+=.051*beak
    p.x*=1+.17*beak
    p.x*=1+.083*bulge(0,(y-.81)/.33,(z-.11)/.34)
  }else if(kind==='anky'){
    // A broad beak, squat shoulders, irregular keels on the osteoderms,
    // a reinforced handle and two full lobes on the head of the club.
    const head=smooth(1.82,2.38,z)
    const beak=smooth(2.46,2.87,z)
    const shield=bulge(0,(y-1.446)/.49,z/1.557)
    const plate=smooth(1.198,1.614,y)
    const lateral=smooth(.661,1.116,side)
    const ridges=Math.sin(z*12.7+x*.73)*.51+Math.sin(17.2*x+2.7*z)*.43
    const club=1-smooth(-3.78,-3.39,z)
    const strut=(1-smooth(-3.07,-2.23,z))*(1-club)
    const flank=bulge(0,(y-.983)/.43,z/1.18)
    p.x*=1+.221*head+.628*beak+.119*shield+.157*strut+.122*club+.163*flank
    p.y+=plate*(.096+.039*ridges)*shield
    p.y+=beak*(y-.883)*.37+.074*bulge((side-.25)/.116,(y-1.169)/.105,(z-2.41)/.219)
    p.y+=lateral*(.059+.067*Math.sin(z*8.46+x))-.084*flank
    p.x+=.052*x*Math.sin(13*y+7.61*z)*lateral+.084*club*x*Math.cos(8*(z+3.89))
    p.z-=.093*beak-.056*shield*side*side+.042*lateral
    p.y+=club*(y-.894)*(.42-.46*bulge(side/.101,0,0))
    p.z+=club*(.058*Math.cos(6*side)-.127)
  }else if(kind==='para'){
    const crest=smooth(3.82,4.21,y)*(1-smooth(3.12,3.54,z))
    const cheek=bulge(0,(y-3.57)/.267,(z-3.231)/.27)
    const bill=smooth(3.53,4.03,z)
    const rib=bulge(0,(y-2.44)/.94,(z-.28)/1.07)
    const throat=bulge(0,(y-2.91)/.392,(z-2.24)/.544)
    p.y+=crest*(.053*Math.sin((3.21-z)*4.371)-.057)+bill*(3.28-y)*.123
    p.z-=crest*(.111+.184*smooth(4.14,4.91,y))
    p.x*=1+.28*crest+.19*cheek+.686*bill+.134*rib+.136*throat
    p.y+=.171*bulge(0,(y-3.24)/.681,(z+1.41)/1.724)-.247*rib-.072*throat
    p.y+=.058*bulge((side-.211)/.083,(y-3.916)/.097,(z-3.314)/.149)
    p.z+=throat*(.051+.015*Math.sin(y*24+z*13))
    p.x*=1+.096*bulge(0,(y-1.542)/.648,(z-1.19)/.439)
  }else if(kind==='stego'){
    // Irregular edges on the paired rows. The distal spikes point out as
    // well as up, with a thicker tail and a low, broad grazing muzzle.
    const mantle=smooth(2.72,3.67,y)
    const plate=smooth(2.94,3.78,y+.104*z*z)
    const spikes=(1-smooth(-4.36,-4.05,z))*smooth(.163,.671,side)
    const cheek=bulge(0,(y-1.456)/.245,(z-3.299)/.389)
    const neck=bulge(0,(y-1.68)/.514,(z-2.373)/.587)
    const trunk=bulge(0,(y-2.372)/.77,(z-.412)/1.22)
    const shaft=bulge(0,(y-2.1)/.629,(z+3.359)/1.21)
    p.x*=1+.212*cheek+.516*smooth(3.55,3.92,z)+.133*trunk+.142*neck+.213*shaft+.197*spikes
    p.x+=mantle*(.348*x+.047*Math.sin(z*8.731+.318))
    p.y+=mantle*(.049*Math.sin(z*6.37)+.112*plate-.041*Math.sin(z*11.67))
    p.z+=mantle*(.19*Math.sin(z*1.14)-.212)-.064*spikes
    p.y-=.167*trunk+.061*neck+.127*spikes
    p.y+=.031*bulge((side-.178)/.095,(y-1.606)/.061,(z-3.326)/.101)
  }else if(kind==='spino'){
    // Raise a continuous paddle along the distal half of the tail. The
    // reference rig ends in a slender whip above the waterline.
    const blade=1-smooth(-5.84,-2.467,z)
    const rail=3.88-.207*smooth(3.6,9.21,-z)
    const web=blade*(1-smooth(-4.88,-3.88,z))
    const arch=smooth(4.52,6.369,y)*(1-smooth(2.54,3.59,z))
    const trunk=bulge(0,(y-3.72)/1.261,(z-1.2)/1.522)
    const jaw=smooth(4.69,5.63,z)
    const rosette=smooth(5.48,6.04,z)
    p.y+=blade*(y-rail)*(.96+.081*(z+3.16)**2)+web*(.186-.156*smooth(7.21,8.81,-z))
    p.y-=.245*blade*smooth(6.31,9.177,-z)
    p.y+=arch*(.071*Math.sin(z*9.37)+.082*Math.cos(z*4.67)-.19*bulge(0,0,(z-.461)/.331))
    p.y+=.146*bulge((side-.208)/.132,(y-5.311)/.132,(z-4.728)/.326)
    p.x*=1+.114*trunk+.163*jaw+.232*rosette+.093*arch
    p.y+=.046*jaw-.024*rosette-.127*trunk
    p.x*=1+.125*bulge(0,(y-4.336)/.62,(z-3.06)/1.031)
  }
  return p
}

const temp=new T.Vector3(),probe=new T.Vector3(),shift=new T.Vector3()
const normal=new T.Vector3(),tangent=new T.Vector3(),bitangent=new T.Vector3()
const direction=new T.Vector3()

/** Transport the smooth source normals with the same deformation gradient.
 * Recomputing indexed normals directly would split every painted UV island. */
export function shapeGeometry(geometry:T.BufferGeometry,kind:Kind,dental=false){
  const pos=geometry.attributes.position
  const norms=geometry.attributes.normal
  const h=kind==='raptor'?.00042:.0014
  const teeth=dental?(kind==='rex'?crown:gumBed):undefined
  for(let i=0;i<pos.count;i++){
    temp.fromBufferAttribute(pos,i)
    normal.fromBufferAttribute(norms,i)
    direction.set(0,1,0)
    if(Math.abs(normal.y)>.9)direction.set(0,0,1)
    tangent.crossVectors(direction,normal).normalize()
    bitangent.crossVectors(normal,tangent)
    probe.copy(temp).addScaledVector(tangent,h)
    shift.copy(temp).addScaledVector(bitangent,h)
    if(teeth){teeth(probe);teeth(shift);teeth(temp)}
    sculpt(probe,kind)
    sculpt(shift,kind)
    sculpt(temp,kind)
    normal.crossVectors(probe.sub(temp),shift.sub(temp)).normalize()
    pos.setXYZ(i,temp.x,temp.y,temp.z)
    norms.setXYZ(i,normal.x,normal.y,normal.z)
  }
  pos.needsUpdate=norms.needsUpdate=true
  geometry.boundingBox=null
  geometry.boundingSphere=null
}

const juveniles=new WeakMap<T.BufferGeometry,T.BufferGeometry>()
// On this rig the seam halfway along the nasal crest splits it between
// the body and head meshes. Apply the same compression to both halves.
function shortCrest(mesh:T.SkinnedMesh){
  const base=mesh.geometry
  let young=juveniles.get(base)
  if(!young){
    young=base.clone()
    const pos=young.attributes.position,norm=young.attributes.normal
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
      if(y<=3.996||z>3.342)continue
      const t=smooth(3.996,4.163,y)*(1-smooth(3.124,3.342,z))
      const inner=1-.607*t,up=1-.434*t
      pos.setXYZ(i,x*(1-.108*t),3.996+(y-3.996)*up,3.112+(z-3.112)*inner)
      normal.fromBufferAttribute(norm,i)
      normal.set(normal.x/(1-.108*t),normal.y/up,normal.z/inner).normalize()
      norm.setXYZ(i,normal.x,normal.y,normal.z)
    }
    young.boundingBox=null
    young.boundingSphere=null
    juveniles.set(base,young)
    prepared.add(young)
  }
  mesh.geometry=young
}
function shortHorns(mesh:T.SkinnedMesh){
  const base=mesh.geometry
  let young=juveniles.get(base)
  if(!young){
    young=base.clone()
    const pos=young.attributes.position
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
      const horn=smooth(2.49,2.575,y)*smooth(.09,.168,Math.abs(x))
      const tip=Math.max(0,z-3.04)*horn
      pos.setXYZ(i,x-Math.sign(x)*tip*.089,y+tip*(.178-.039*tip),z-tip*.743)
    }
    young.computeVertexNormals()
    young.boundingBox=null
    young.boundingSphere=null
    juveniles.set(base,young)
    prepared.add(young)
  }
  mesh.geometry=young
}

export function refineBody(mesh:T.SkinnedMesh,kind:Kind,calf=false){
  if(!prepared.has(mesh.geometry)){
    prepared.add(mesh.geometry)
    if(mesh.name==='Body')seatPads(mesh)
    const dental=(kind==='rex'||kind==='brachio')&&mesh.name==='Head_1'
    if(dental&&kind==='rex')seatTeeth(mesh)
    if((kind==='ptera'||kind==='brachio'||kind==='rex')&&(mesh.name==='Head_1'||mesh.name==='Body'))throatBlend(mesh,kind)
    if((kind==='stego'||kind==='spino')&&mesh.name.startsWith('Eye')){
      const p=mesh.geometry.attributes.position
      const inset=kind==='spino'?.009:.014
      for(let i=0;i<p.count;i++)p.setX(i,p.getX(i)-Math.sign(p.getX(i))*inset)
    }
    shapeGeometry(mesh.geometry,kind,dental)
  }
  if(kind==='trike'&&calf&&mesh.name==='Head_1')shortHorns(mesh)
  if(kind==='para'&&calf&&(mesh.name==='Head_1'||mesh.name==='Body'))shortCrest(mesh)
}
