import {readFile, writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import {clamp, noise, random, smooth} from '../../src/math.ts'
import {drainage} from '../../src/render/divide.ts'
import {beyond} from '../../src/render/landform.ts'

// Erode the SAME height function used to build the geometry. A separate
// relief model allows sub-triangle drainage, lee faces and loose sediment
// without subdividing a kilometre of unseen hillside around the player.
const {x:x0,z:z0,side:n,spacing:d}=drainage
const path=new URL('../../public/valley/divide.webp',import.meta.url)
const y=new Float32Array(n*n),flow=new Float32Array(n*n)
const cells=[]
for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const k=i+j*n,x=x0+(i+.5)*d,z=z0+(j+.5)*d
  if(x> -280&&x<285&&Math.abs(z)<198)continue
  let h=beyond(x,z)
  if(h>9){
    const joint=noise(.161*x-.079*z,.167*z+.091*x,179)
    const plate=noise(x*.147+joint*.42,z*.329,961)
    h+=1.46*(.41-Math.abs(joint))+.62*plate+.276*noise(x*.696,z*.634,717)
    if(i>2&&i<n-3&&j>2&&j<n-3)cells.push(k)
  }
  y[k]=h
}
const original=y.slice(),r=random(417922)
const elev=(k,u,v)=>(1-u)*((1-v)*y[k]+v*y[k+n])+u*((1-v)*y[k+1]+v*y[k+n+1])
function cut(at,x,z,water){
  const u=x-at%n,v=z-Math.floor(at/n)
  y[at]+=(1-v)*(1-u)*water
  y[at+1]+=(1-v)*u*water
  y[at+n]+=v*(1-u)*water
  y[at+n+1]+=v*u*water
}

// Small packets of water carry loose rock downhill. Capacity depends on
// speed, evaporation and local fall. On a flatter apron, unload suspended
// sediment. Retain the flow count before the next shower takes the same path.
for(let q=0;q<cells.length*.393;q++){
  const start=cells[Math.floor(r()*cells.length)]
  let x=start%n+r(),z=Math.floor(start/n)+r()
  let silt=0,speed=1,water=1,vx=0,vz=0
  for(let t=0;t<66;t++){
    const i=Math.floor(x),j=Math.floor(z),k=i+j*n,u=x-i,v=z-j
    const a=y[k],b=y[k+1],c=y[k+n],e=y[k+n+1]
    const dx=(b-a)*(1-v)+(e-c)*v,dz=(c-a)*(1-u)+(e-b)*u
    vx=.435*vx-.565*dx
    vz=.435*vz-.565*dz
    const m=Math.sqrt(vx*vx+vz*vz)
    if(m<.014)break
    vx/=m
    vz/=m
    const px=x+vx,pz=z+vz
    if(px<2||px>=n-2||pz<2||pz>=n-2)break
    const p=Math.floor(px),l=Math.floor(pz)
    const here=elev(k,u,v)
    if(here<8)break
    const drop=here-elev(p+l*n,px-p,pz-l)
    const capacity=Math.min(2.6,.393*water*speed*Math.max(.015,drop))
    const lift=silt>capacity||drop<0? -Math.min(silt,Math.max(-drop,.394*(silt-capacity))):
      Math.min(.236*(capacity-silt),drop*.474,Math.max(0,6-(original[k]-a))*.09)
    if(lift<0)cut(k,x,z,-lift)
    else{
      // A scouring channel must include the banks or the next packet
      // follows the same one-pixel crack in perpetuity.
      cut(k,x,z,-lift*.51)
      const side=lift*.1225
      cut(k-1,x-1,z,-side)
      cut(k+1,x+1,z,-side)
      cut(k-n,x,z-1,-side)
      cut(k+n,x,z+1,-side)
    }
    flow[k]+=water
    silt+=lift
    speed=Math.sqrt(Math.max(.05,speed*speed*.918+drop*.86))
    water*=.978
    x=px;z=pz
  }
}

// Octahedral slopes in RG, drainage and deposition in B. Filter the
// deepest cuts at one sample so they survive minification without ringing.
const pixels=Buffer.alloc(n*n*3)
for(let i=0;i<n*n;i++){
  pixels[3*i]=pixels[3*i+1]=128
  pixels[3*i+2]=73
}
for(const k of cells){
  const a=y[k-1],b=y[k+1],c=y[k-n],e=y[k+n]
  const x=.74*(a-b)+.13*(y[k-n-1]+y[k+n-1]-y[k+n+1]-y[k-n+1])
  const z=.74*(c-e)+.13*(y[k-n-1]+y[k-n+1]-y[k+n+1]-y[k+n-1])
  const scale=126/(Math.abs(x)+2*d+Math.abs(z))
  const g=(a+b+c+e)*.25-y[k]
  const channel=clamp((Math.log(1+flow[k])-.7)*.213+.19*g)
  const deposits=smooth(.08,1.34,y[k]-original[k])
  pixels[3*k]=Math.round(128+x*scale)
  pixels[3*k+1]=Math.round(128+z*scale)
  pixels[3*k+2]=Math.round(76+177*channel-71*deposits)
}
const data=await sharp(pixels,{raw:{width:n,height:n,channels:3}})
  .webp({quality:93,smartSubsample:true,effort:5}).toBuffer()
if(process.argv.includes('--check')){
  if(!(await readFile(path)).equals(data))throw Error('Erosion map differs from the current divide')
}else await writeFile(path,data)
console.log(cells.length+' eroded cells, '+data.length+' bytes')
