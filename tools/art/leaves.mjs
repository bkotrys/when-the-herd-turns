import {understorey} from './understorey.mjs'
import sharp from 'sharp'
import {random,noise,clamp,mix} from '../../src/math.ts'

const side=1024,cols=3,rows=3
const rng=random(69611),pick=(lo,hi)=>lo+rng()*(hi-lo)
const root='.cache/haven/',out='public/valley/'
const layers=[],surfaces=[]
let colour,relief
const reset=()=>{
  colour=Buffer.alloc(side*side*4)
  relief=Buffer.alloc(side*side*3,Buffer.from([128,128,186]))
}
function ink(x,y,r,g,b,a,dx,dy,nx,ny,roughness){
  const k=(y*side+x)*4
  const old=colour[k+3]/255
  const alpha=old*(1-a)+a
  const value=a/(alpha+.0001)
  colour[k]=Math.min(255,mix(colour[k],r,value))
  colour[k+1]=Math.min(255,mix(colour[k+1],g,value))
  colour[k+2]=Math.min(255,mix(colour[k+2],b,value))
  colour[k+3]=Math.round(255*alpha)
  // Rotate OpenGL tangent-space XY with the very same mirrored sprig.
  // The atlas has a top-left origin but the sampling frame points up.
  const j=(y*side+x)*3
  const sx=ny*dx-nx*dy,sy=-nx*dx-ny*dy
  relief[j]=Math.round(mix(relief[j],127.5+127.5*clamp(sx,-1,1),value))
  relief[j+1]=Math.round(mix(relief[j+1],127.5+127.5*clamp(sy,-1,1),value))
  relief[j+2]=Math.round(mix(relief[j+2],roughness,value))
}

async function source(diffuse,alpha){
  const raw=name=>sharp(root+name+'.jpg').resize(1024,1024).removeAlpha().raw().toBuffer()
  return {
    rgb:await raw(diffuse),
    normal:await raw(diffuse.replace('_diff','_nor_gl')),
    surface:await raw(diffuse.replace('_diff','_arm')),
    mask:await sharp(root+alpha+'.jpg').resize(1024,1024).greyscale().raw().toBuffer()
  }
}
function draw(p,q,width,fill){
  const x=q[0]-p[0],y=q[1]-p[1],l=Math.sqrt(x*x+y*y),len2=1/(l*l),a=-y/l,b=x/l
  if(l<1||width<1)return
  const w=Math.abs(a)*width*.5+1,h=Math.abs(b)*width*.5+1
  const minx=Math.max(0,Math.floor(Math.min(p[0],q[0])-w)),maxx=Math.min(side-1,Math.ceil(Math.max(p[0],q[0])+w))
  const miny=Math.max(0,Math.floor(Math.min(p[1],q[1])-h)),maxy=Math.min(side-1,Math.ceil(Math.max(p[1],q[1])+h))
  for(let j=miny;j<=maxy;j++)for(let i=minx;i<=maxx;i++){
    const u=((i-p[0])*a+(j-p[1])*b)/width
    if(Math.abs(u)>.5)continue
    const v=((i-p[0])*x+(j-p[1])*y)*len2
    if(v<0||v>1)continue
    fill(i,j,u,v,b,-a)
  }
}
function sprite(map,rect,p,q,width,gain,flip=1,tint=[1,1,1]){
  const [x0,y0,x1,y1]=rect
  const twist=map===fern?noise(p[1]*.162,q[0]*.046,865)*.51:0
  draw(p,q,width,(i,j,u,v,dx,dy)=>{
    if(map===fir && x0>.61 && y0>.39 && (u*flip>.24 && v<.322 || u*flip<-.32 && v>.661))return
    if(map===fir && x0<.32 && y0>.35 && u*flip>.31 && v<.22)return
    if(map===fir && x0<.22 && y0<.07 && v<.066 && u*flip>.36)return
    const x=Math.floor(mix(x0,x1,u*flip+.5)*side)
    const y=Math.floor(mix(y1,y0,v)*side)
    const k=x+side*y
    if(map.mask[k]<4)return
    const fade=gain*(.78+.22*v)
    let nx=flip*(map.normal[3*k]/127.5-1),ny=map.normal[3*k+1]/127.5-1
    if(map===fern){
      // A fern's pinnae rise from the rachis at different angles and
      // roll over individually towards the tip. Retain the scanned veins.
      const ridge=1.36*Math.tanh(u*7.3)*(.31-.13*v)
      const roll=.92*twist*(.35+.87*v)-.23*Math.sin(v*4.76+twist*12.23)
      const bend=.31*(v-.52)+.087*Math.sin(v*9.31-u*2.7+twist*47)
      const depth=Math.sqrt(Math.max(0,1-nx*nx-ny*ny))
      const angle=ridge+roll
      const cosine=Math.cos(angle),sine=Math.sin(angle)
      const up=depth*cosine-nx*sine
      nx=nx*cosine+depth*sine
      ny=ny*Math.cos(bend)+up*Math.sin(bend)
    }
    ink(i,j,map.rgb[3*k]*tint[0]*fade,map.rgb[3*k+1]*tint[1]*fade,map.rgb[3*k+2]*tint[2]*fade,map.mask[k]/255,
      dx,dy,nx,ny,map.surface[3*k+1])
  })
}
function point(p,q,t){
  return [mix(p[0],q[0],t),mix(p[1],q[1],t)]
}
function stem(p,q,w,d,rgb){
  draw(p,q,w,(i,j,u,v,dx,dy)=>{
    const r=mix(1,d/w,v)
    const a=clamp(w*(r*.5-Math.abs(u)))
    if(a<.01)return
    const k=(1.03+u*.36+noise(i*.115,j*.046)*.097)*pick(.884,1.116)
    ink(i,j,rgb[0]*k,rgb[1]*k,rgb[2]*k,a,dx,dy,u*1.516/r,(k-1)*.349,207-33*(k-1))
  })
}
function blade(p,q,width,bend,color,cut=0){
  const w=width+Math.abs(bend)*2
  draw(p,q,w,(i,j,u,v,dx,dy)=>{
    const arc=Math.sin(Math.PI*v)
    const x=(u*w-arc*bend)/width
    const r=.5*Math.pow(arc,cut?.42:.678)*(.81+.22*v)
    const a=clamp(width*(r-Math.abs(x)))
    if(a<.01)return
    const rib=Math.max(0,1-Math.abs(x*width)*.77)
    const grain=.101*noise(i*.52,j*.35,31)+.071*noise(i*.122,j*.07)
    const vein=.049*Math.sin((Math.abs(x)*2-v*8.01)*6.283)
    const value=(.796+.28*v+grain+vein+.177*rib+(x>0?.063:-.085))
    const fold=x*.38+.239*Math.tanh(x*29)+.163*Math.sign(x)*rib+vein+.079*Math.cos(v*17.24)
    ink(i,j,color[0]*value,color[1]*value,color[2]*value,a,dx,dy,fold,vein*1.7+.13*(v-.5),
      147+25*grain+23*vein+29*rib+14*arc)
  })
}
const fir=await source('fir_tree_01/twig_diff','fir_tree_01/twig_alpha')
const broad=await source('island_tree_01/leaves_diff','island_tree_01/leaves_alpha')
const fern=await source('fern_02/textures/fern_02_diff_1k','fern_02/alpha')

const base=[505,1011],apex=[536,36],bark=[99,76,49]
const firUV=[[.19,.039,.423,.311],[.654,.043,.939,.371],[.304,.399,.635,.773],[.638,.461,.954,.82]]
const smallNeedles=[.528,.096,.593,.229]
const leafUV=[[.009,.006,.16,.51],[.16,.007,.348,.425],[.35,.007,.49,.39],[.51,.006,.672,.38],[.68,.012,.82,.427],[.009,.61,.195,.997],[.215,.559,.376,.997]]
const fernUV=[[.088,.115,.233,.942],[.313,.019,.495,.767],[.542,.014,.683,.517],[.77,.102,.909,.91]]
function conifer(){
  stem(base,apex,18,3,bark)
  for(const sign of [-1,1]){
    for(let i=0;i<9;i++){
      const t=.087+.094*i+pick(-.028,.028)
      const p=point(base,apex,t)
      const w=(.6+.4*Math.sin(t*5.25+.51))*pick(311,422)
      const end=[p[0]+sign*w,p[1]-pick(84,163)]
      stem(p,end,7,1,bark)
      for(let j=0;j<6;j++){
        const a=point(p,end,j*.144)
        const branch=.42+.59*(1-t)
        const len=pick(116,213)*branch
        const b=[a[0]+sign*len*pick(.44,.996),a[1]-len*(j%2?pick(.26,1.1):pick(-.36,.41))]
        const pattern=firUV[Math.floor(rng()*4)]
        sprite(fir,pattern,a,b,pick(111,241)*branch,pick(1.02,1.68),sign,[.83,.994,.88])
      }
      const q=point(p,end,.527)
      sprite(fir,firUV[2],q,end,w*.541,pick(1.293,1.633),sign,[.831,.994,.91])
    }
  }
  for(let i=0;i<14;i++){
    const t=.111+i*.055
    const p=point(base,apex,t)
    const x=pick(-101,101)
    const len=pick(128,176)
    sprite(fir,firUV[i%4],p,[p[0]+x,p[1]-len],len*.81,pick(1.29,1.72),Math.sign(x),[.84,1,.97])
  }
  sprite(fir,smallNeedles,[526,162],apex,77,1.42)
}
function cypress(){
  stem(base,apex,14,2,[118,97,51])
  for(const sign of [-1,1]){
    for(let i=0;i<16;i++){
      const t=.081+.0448*i+pick(-.017,.017)
      const p=point(base,apex,t)
      const w=(.45+.49*Math.sin(t*4.15+.417))*pick(305,471)
      const end=[p[0]+sign*w,p[1]-pick(77,139)]
      stem(p,end,6,2,[109,91,46])
      const value=pick(.73,1.237)
      for(let j=0;j<14;j++){
        const a=point(p,end,j*.073)
        const len=pick(51,131)*(1-.18*t)
        const bend=pick(-.54,.36)
        const tip=[a[0]+sign*len*pick(.18,.83),a[1]-len*((j%2?1:-.81)+bend)]
        const light=pick(.842,1.22)*value
        const col=[88*light,103*light,51*light]
        stem(a,tip,3,1,col)
        for(let s=0;s<19;s++){
          const r=s/19
          const leaf=point(a,tip,r)
          const shape=1-.72*r**2.5
          const angle=Math.atan2(tip[1]-a[1],tip[0]-a[0])+(s%2?1:-1)*pick(.652,1.18)
          const extent=shape*pick(21,47)
          blade(leaf,[leaf[0]+Math.cos(angle)*extent,leaf[1]+Math.sin(angle)*extent],pick(4.4,8.65),1.2,col)
        }
      }
    }
  }
  for(const sign of [-1,1])for(let i=0;i<32;i++){
    const p=[536-i*.196,24+5.9*i]
    blade(p,[p[0]+sign*(13+i*1.63),p[1]-19],7.2,2,[93,115,66])
  }
}
function bay(){
  stem(base,apex,19,3,[102,83,56])
  for(const sign of [-1,1]){
    for(let i=0;i<6;i++){
      const t=.063+.142*i+pick(-.028,.028)
      const p=point(base,apex,t)
      const end=[p[0]+sign*pick(186,325)*(1-.43*t),p[1]-pick(95,164)]
      stem(p,end,8,2,bark)
      for(let j=0;j<10;j++){
        const leaf=point(p,end,j*.106)
        const size=pick(89,183)*(.91+.14*(1-t))
        const dir=pick(.3,1.14)*(j%2?1:-.72)
        const x=leaf[0]+sign*size*Math.cos(dir)
        const y=leaf[1]-size*Math.sin(dir)
        sprite(broad,leafUV[Math.floor(rng()*leafUV.length)],leaf,[x,y],size*pick(.294,.615),pick(.71,1.33),sign,[.901,1,.961])
      }
    }
  }
  sprite(broad,leafUV[0],[514,183],[485,14],91,1.22)
}
function cycad(){
  const peak=[515,42]
  stem(base,peak,23,4,[128,112,54])
  for(const sign of [-1,1]){
    for(let i=0;i<61;i++){
      const t=i*.01526+pick(.0,.011)+.052
      const p=point(base,peak,t)
      const shape=Math.sin(Math.pow(t,.704)*Math.PI)**.594
      const reach=pick(292,411)*shape
      const len=pick(.89,1.18)*(1-t**1.64)*187
      const tip=[p[0]+sign*reach,p[1]-len-13]
      const k=pick(.77,1.19)
      blade(p,tip,(14+pick(3,10))*Math.min(1,shape*2.7),pick(8,28)*sign,[71*k,102*k,53*k],1)
    }
  }
  blade([515,168],[513,12],18,7,[114,131,56])
}
function filicophyta(){
  stem(base,apex,17,3,[103,122,67])
  for(const sign of [-1,1]){
    for(let i=0;i<16;i++){
      const t=.044+i*.0546+pick(.0,.023)
      const p=point(base,apex,t)
      const reach=pick(329,441)*(.59+.449*Math.sin(t*4.2+.411))
      const q=[p[0]+sign*reach,p[1]-pick(81,122)]
      const idx=(i+Number(sign>0))%4
      sprite(fern,fernUV[idx],p,q,reach*(idx==2?.33:.275),pick(1.05,1.46),sign,[.991,1.11,.989])
    }
  }
  sprite(fern,fernUV[2],[526,211],[536,21],96,1.17)
}
function moss(){
  for(let clump=0;clump<13;clump++){
    const origin=pick(91,914)
    const extent=pick(261,964)
    for(let frond=0;frond<13;frond++){
      const u=origin+pick(-28,28)
      const len=extent*pick(.356,1)
      const phase=rng()*9
      let p=[u,1004]
      const k=pick(.691,1.21)
      for(let i=1;i<=29;i++){
        const q=[u+Math.sin(phase+i*.29)*24+pick(-7,7),1004-len*i/29]
        const col=[99*k,106*k,59*k]
        stem(p,q,pick(2.4,5.1),1.9,col)
        if(rng()<.8)blade(p,[q[0]+pick(-19,19),q[1]-pick(14,32)],pick(5,11),3,col)
        p=q
      }
    }
  }
}

function broadleaf(){
  // Store two individually addressable leaves in one cell for the understorey.
  sprite(broad,leafUV[0],[190,998],[277,26],443,1.33)
  sprite(broad,leafUV[1],[766,1002],[758,26],471,1.16)
}
function reed(){
  for(let i=0;i<5;i++){
    const p=[108+194*i,999],tip=[112+192*i,pick(10,64)]
    const value=pick(.836,1.073)
    const col=[95*value,121*value,69*value]
    blade(p,tip,121,pick(-29,29),col,1)
  }
  understorey(ink)
}
function marsh(){
  for(let i=0;i<33;i++){
    const near=pick(241,783)
    const extent=pick(-1,1)
    const p=[near,1007]
    const len=887*pick(.611,1.093)
    const tip=[clamp(near+extent*526,39,996),1007-len*(1.-Math.abs(extent)*.392)]
    const k=pick(.63,1.32),dry=rng()<.272
    const light=dry?[162*k,135*k,81*k]:[107*k,122*k,54*k]
    blade(p,tip,pick(12,27),-extent*54,light,1)
  }
}
for(const build of [conifer,cypress,bay,cycad,filicophyta,moss,broadleaf,reed,marsh]){
  reset()
  build()
  const i=layers.length
  layers.push({input:colour,raw:{width:side,height:side,channels:4},left:side*(i%cols),top:Math.floor(i/cols)*side})
  const cell=768
  const input=await sharp(relief,{raw:{width:side,height:side,channels:3}}).resize(cell,cell).raw().toBuffer()
  surfaces.push({input,raw:{width:cell,height:cell,channels:3},left:cell*(i%cols),top:Math.floor(i/cols)*cell})
}
const output=sharp({create:{width:side*cols,height:side*rows,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite(layers)
console.log(await output.webp({quality:91,alphaQuality:96,smartSubsample:true}).toFile(out+'sprays.webp'))
const facets=sharp({create:{width:768*cols,height:768*rows,channels:3,background:'#8080ba'}}).composite(surfaces)
console.log(await facets.webp({quality:92,smartSubsample:true}).toFile(out+'sprays-n.webp'))
