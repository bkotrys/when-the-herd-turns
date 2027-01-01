import * as T from 'three'
import { clamp, hash, mix, smooth } from '../math.ts'
import {scarMap} from './scar-map.ts'

export const skinTexels=384

// Each mip keeps the first two moments of the scale slopes. At a distance
// the unresolved part of the detail broadens the reflection, without
// changing the direction of a whole 2 × 2 block of screen pixels.
function scales(data:Uint8Array,side:number){
  const field=side*side*4
  const height=(x:number,y:number)=>{
    const k=4*((x+side)%side+side*((y+side)%side))
    return (data[k]+.092*data[k+2])/255
  }
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const i=field+(x+y*side)*4
    const dx=.5*(height(x+1,y)-height(x-1,y))
    const dy=.5*(height(x,y+1)-height(x,y-1))
    data[i]=Math.round(255*clamp(.5+1.69*dx))
    data[i+1]=Math.round(255*clamp(.5+1.69*dy))
    data[i+2]=Math.round(255*clamp(6.7*(dx*dx+dy*dy)))
    data[i+3]=255
  }
}

// Small caps of water cling to the high points. Store their sloping
// surface and its coverage separately, so a partially resolved droplet
// cannot turn into a pinprick of perfect mirror.
function droplets(data:Uint8Array,side:number){
  const base=2*side*side*4
  for(let i=base;i<data.length;i+=4)data[i]=data[i+1]=128
  for(let m=0;m<1260;m++){
    const u=side*hash(m,74),v=side*hash(m,25)
    const a=1.19+5.33*hash(m,433)**3.21,b=a*(1+.36*hash(m,86))
    for(let j=Math.floor(v-b);j<=v+b+1;j++)for(let i=Math.floor(u-a);i<=u+a+1;i++){
      const x=(i-u)/a,y=(j-v)/b,d=x*x+y*y
      if(d>=1)continue
      const k=base+4*((i+side)%side+side*((j+side)%side))
      const mask=1-smooth(.62,1,d)
      const height=mask*Math.sqrt(1-d)
      if(height<=data[k+3]/255)continue
      data[k]=Math.round(128-126*x*mask)
      data[k+1]=Math.round(128-126*y*mask*a/b)
      data[k+2]=Math.round(255*mask)
      data[k+3]=Math.round(255*height)
    }
  }
}

/** One tile per population. Height, pigment, slopes and water share a
 * sampler but have independent mipmaps. */
let hide:T.DataArrayTexture|undefined
export function scaleRelief(){
  if(hide)return hide
  const side=skinTexels,cells=22
  const data=new Uint8Array(side*side*4*4)
  const field=(x:number,y:number,n:number,s:number)=>{
    const i=Math.floor(x*n),j=Math.floor(y*n),ii=(i+1)%n,jj=(j+1)%n
    const u=smooth(0,1,x*n-i),v=smooth(0,1,y*n-j)
    return mix(mix(hash(i,j,s),hash(ii,j,s),u),mix(hash(i,jj,s),hash(ii,jj,s),u),v)
  }
  for(let i=0;i<side*side;i++){
    const x=i%side,y=Math.floor(i/side)
    const s=x/side,t=y/side
    const u=s*cells+.207*(field(s,t,21,425)-.5)
    const v=t*cells+.18*(field(s,t,16,56)-.5)
    const a=Math.floor(u),b=Math.floor(v)
    let d=99,e=99,id=0
    for(let j=b-1;j<=b+1;j++)for(let k=a-1;k<=a+1;k++){
      const m=(k+cells)%cells,n=(j+cells)%cells
      const dx=u-k-.11-hash(m,n,171)*.78
      const dy=v-j-.095-hash(m,n,81)*.81
      const q=dx*dx+dy*dy
      if(q<d){e=d;d=q;id=hash(m,n,95)}
      else if(q<e)e=q
    }
    const edge=Math.sqrt(e)-Math.sqrt(d)
    const palisade=smooth(0,.14,edge)
    const fleck=hash(x,y,229)
    const tint=.51*field(s,t,4,91)+.26*field(s,t,9,47)+.14*field(s,t,21,232)+.09*field(s,t,53,363)
    const height=clamp(.19+.31*palisade+.27*(1-d)+.11*id+.086*fleck-.127*smooth(.85,1,fleck))
    data[i*4]=Math.round(255*height)
    data[i*4+1]=Math.round(255*tint)
    data[i*4+2]=Math.round(255*clamp(.44*fleck+.56*field(s,t,95,33)))
    // The alpha drives bands as large as a flank. A discrete cell ID
    // there would paint a hard-edged polygon across an entire rib.
    const flecks=.56*field(s,t,17,96)+.32*field(s,t,27,73)+.12*field(s,t,51,413)
    data[i*4+3]=Math.round(255*clamp(.5+(flecks-.5)*1.31))
  }
  scales(data,side)
  droplets(data.subarray(0,12*side*side),side)
  scarMap(data.subarray(12*side*side),side)
  hide=new T.DataArrayTexture(data,side,side,4)
  hide.wrapS=hide.wrapT=T.RepeatWrapping
  hide.magFilter=T.LinearFilter
  hide.minFilter=T.LinearMipmapLinearFilter
  hide.generateMipmaps=true
  hide.needsUpdate=true
  return hide
}
