import sharp from 'sharp'
import {clamp,hash,mix,noise,smooth,TAU} from '../../src/math.ts'

// The tree fern has a mantle of descending roots rather than pine bark.
// Bake one unwrapped turn, increasing V from the ground to the crown.
// X wraps, Y follows the age of the stem. Relief is measured in millimetres.
const width=512,height=2048
const col=Buffer.alloc(width*height*3)
const facets=Buffer.alloc(width*height*4)
const relief=new Float32Array(width*height)
const byte=x=>Math.round(clamp(x,0,255))
function sample(u,v,i){
  const turn=u*TAU
  function grain(x,y,k){
    const t=smooth(.63,.999,u)
    return mix(noise(u*x,v*y,k),noise((u-1)*x,v*y,k),t)
  }
  const growth=grain(9,18,481)
  const split=grain(17,114,64)
  const furrow=grain(39,12,341)
  const hole=grain(103,316,523)
  const fleck=grain(183,761,893)
  const dust=grain(349,1765,3742)
  const curl=.93*growth+.78*furrow+.31*split+.097*fleck+.13*hole
  const waves=Math.sin(58*turn+curl*2.7+.8*grain(71,53,47))
  const thread=grain(227,59,581)
  const root=grain(93,39,113)
  const tangle=.32*Math.sin(127*turn-.89*curl+root)+.811*thread+.53*hole
  const fibre=(.27*furrow+.251*root+.216*waves+.156*tangle+.112*fleck+.105*dust)
  const filaments=smooth(.15,.691,fibre+.19*grain(177,38,59))
  // Reticulate, tilted scars. The two nearest helical rows overlap.
  // Random motion is shared by the raised rim and its vascular traces.
  const unrolled=(u+.0052*curl)*8
  const y=v*47+u*2+.117*growth+.078*split+.036*fibre+.04*hole
  let mantle=0,stain=0,scale=0,tuft=0,mound=-15
  for(let n=-1;n<=1;n++){
    const row=Math.floor(y)+n
    const x=unrolled+.5*row
    const id=Math.floor(x)
    const s=(id+9)%9
    const layer=row-Math.floor(x/9)*2
    const age=hash(s,layer,431)
    const stress=hash(s,layer,61)
    const px=x-id-.5+.117*(stress-.5)
    const py=y-row-.5+.25*(age-.5)+px*(stress-.5)*.49
    const a=px*(2.06+.29*stress)
    const b=py*(1.464+.342*age)
    const dist=Math.sqrt(.826*(a*a+b*b)+.68*Math.abs(a*b))+.035*fleck+.047*hole+.043*split
    const shell=smooth(.414,.781,v+.084*growth+.086*split+.203*(age-.5))
    const thickness=(1-smooth(.59,1.173,dist))*(.85+.22*b)
    const tip=smooth(.38,.856,b)*smooth(.91,.42,dist)
    const arch=Math.abs(b+.391-.71*Math.abs(a)**1.3)
    const band=(1-smooth(.029,.125,arch))*(1-smooth(.426,.65,Math.abs(a)))
    const bed=1-smooth(.486,.676,dist)
    const join=1-smooth(.008,.088,Math.abs(dist-.693))
    const h=-6.1+(.438+age*.64)*14.3*thickness-2.61*bed+1.94*join+.83*band
    if(h>mound){
      mound=h
      mantle=shell
      stain=clamp(bed*(.526+.41*stress)-band*.61)
      scale=join*.484+thickness*.42+.33*band+.16*(age-.5)
      tuft=tip
    }
  }
  const low=.81*growth+2.42*furrow+1.05*root+.73*waves
  const coir=.545*tangle+.45*fleck+.31*dust+.357*hole+filaments*.527
  const h=mix(low,mound+.59*growth,.897*mantle)+coir+split*.611
  const colour=clamp(.852+.431*fibre+.148*hole+.113*growth+.059*split+.059*dust+.17*root,.261,1.53)
  const ring=mix(1,.692+.771*scale-.39*stain-.18*tuft,mantle)
  const faded=filaments*(1-.513*mantle)
  const light=colour*ring
  col[3*i]=byte((121+19*mantle)*light+39*faded)
  col[3*i+1]=byte((89+8*mantle)*light+31*faded)
  col[3*i+2]=byte((67-3*mantle)*light+17*faded)
  relief[i]=h
  facets[4*i+2]=byte(201+26*hole+16*dust+31*filaments-34*scale*mantle)
  facets[4*i+3]=byte(255*(.65+h/(32*2.46)))
}
for(let j=0;j<height;j++)for(let i=0;i<width;i++)
  sample((i+.5)/width,(j+.5)/height,i+j*width)
for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const k=j*width+i
  const dx=relief[j*width+(i+width-1)%width]-relief[j*width+(i+1)%width]
  const dy=relief[k-(j?width:0)]-relief[k+(j+1<height?width:0)]
  const slope=.5/Math.hypot(dx,dy,4.14)
  facets[4*k]=byte(255*(.5+slope*dx))
  facets[4*k+1]=byte(255*(.5+slope*dy))
}
for(const [file,pixels,channels] of [['stipes',col,3],['stipes-n',facets,4]]){
  // loadMap decodes ordinary (non-glTF) textures with a vertical flip.
  const raw={width,height,channels}
  const out=await sharp(pixels,{raw}).flip().webp({quality:channels===4?91:87,alphaQuality:86,smartSubsample:true,effort:5})
    .toFile('public/valley/'+file+'.webp')
  console.log(file,out.width,out.height,out.size)
}
