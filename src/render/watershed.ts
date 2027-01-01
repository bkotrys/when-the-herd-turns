import type {Section} from './landform.ts'
import {clamp} from '../math.ts'

// Three metres per texel over the catchment, including the volcano and
// the first offshore islands. Heights use two linearly filterable bytes at 1/128 metre.
export const catchment={x:-1056,z:-960,width:640,height:640,spacing:3}

function raster(tiles:Section[]){
  const {x:x0,z:z0,width,height,spacing}=catchment
  const heights=new Float32Array(width*height)
  for(const {x,z,steps:n,bed} of tiles){
    const p=bed.pos,stride=n+1
    const right=p[3*n],bottom=p[3*n*stride+2]
    const xMin=Math.max(0,Math.ceil((x-x0)/spacing-.5)),xMax=Math.min(width,(right-x0)/spacing-.5)
    const zMin=Math.max(0,Math.ceil((z-z0)/spacing-.5)),zMax=Math.min(height,(bottom-z0)/spacing-.5)
    for(let row=zMin;row<zMax;row++){
      const v=(z0+(row+.5)*spacing-z)*n/(bottom-z),j=Math.floor(v),b=v-j
      for(let col=xMin;col<xMax;col++){
        const u=(x0+(col+.5)*spacing-x)*n/(right-x),i=Math.floor(u),a=u-i
        const k=3*(i+j*stride)+1,l=k+3*stride
        // Match the diagonal used for both terrain drawing and footprints.
        heights[row*width+col]=a+b<=1?p[k]*(1-a-b)+p[k+3]*a+p[l]*b:
          p[l+3]*(a+b-1)+p[k+3]*(1-b)+p[l]*(1-a)
      }
    }
  }
  return heights
}

/** Trace the open sky above slopes and the cumulative contributing area
 * of each gully. This map never changes with the camera or terrain LOD. */
export function watershed(tiles:Section[]){
  const {width:w,height:h,spacing}=catchment
  const y=raster(tiles),size=y.length
  const pixels=new Uint8Array(size*4)
  const downhill=new Int32Array(size).fill(-1)
  const sources=new Uint8Array(size)
  const stream=new Int32Array(size).fill(1)
  const delta=[1,w,-1,-w,1+w,1-w,-1-w,-1+w]
  for(let i=0;i<size;i++){
    const height=y[i],code=clamp(Math.round((height+40)*128),0,65535)
    pixels[4*i]=code>>8
    pixels[4*i+1]=code&255
    pixels[4*i+2]=255
    const row=Math.floor(i/w),col=i-w*row
    if(height<6||row<20||row>=h-20||col<20||col>=w-20)continue
    let loss=0,slope=0
    for(let j=0;j<8;j++){
      const d=delta[j],scale=j<4?1/spacing:Math.SQRT1_2/spacing
      const drop=(height-y[i+d])*scale
      if(drop>slope){slope=drop;downhill[i]=i+d}
      const angle=Math.max(0,(y[i+2*d]-height)/2,(y[i+5*d]-height)/5,
        (y[i+11*d]-height)/11,(y[i+20*d]-height)/20)*scale
      loss+=angle/Math.sqrt(1+angle*angle)
    }
    pixels[4*i+2]=Math.round(255*(1-loss*.125))
    if(downhill[i]>=0)sources[downhill[i]]++
  }
  // Start at divides and visit each confluence once all its feeders arrive.
  const queue=new Int32Array(size)
  let count=0
  for(let i=0;i<size;i++)if(!sources[i]&&downhill[i]>=0)queue[count++]=i
  for(let j=0;j<count;j++){
    const i=queue[j],k=downhill[i]
    stream[k]+=stream[i]
    if(--sources[k]===0&&downhill[k]>=0)queue[count++]=k
  }
  for(let i=0;i<size;i++)pixels[4*i+3]=Math.min(255,Math.round(52*Math.log(stream[i])))
  return pixels
}
