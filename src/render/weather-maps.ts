import {cumulus} from './cumulus.ts'
import {clamp, hash, mix, smooth} from '../math.ts'

/** Tileable humidity, convection and two scales of cellular detail.
 * The noise is shared by the overcast layer and the volcanic column. */
function density(){
  const n=64,count=n*n*n
  const pixels=new Uint8Array(count*4)
  function channel(size:number,seed:number){
    const data=new Float32Array(count)
    const grid=new Float32Array((size+1)**3)
    const width=size+1,plane=width*width
    for(let k=0;k<=size;k++)for(let j=0;j<=size;j++)for(let i=0;i<=size;i++){
      grid[i+width*j+plane*k]=hash(i%size,j%size,Math.imul(seed+k%size,214013))
    }
    const index=new Uint8Array(n),blend=new Float32Array(n)
    for(let i=0;i<n;i++){
      const u=size*i/n
      index[i]=u
      blend[i]=smooth(0,1,u-index[i])
    }
    let at=0
    for(let k=0;k<n;k++)for(let j=0;j<n;j++){
      const row=index[k]*plane+index[j]*width
      const v=blend[j],w=blend[k]
      for(let i=0;i<n;i++){
        const s=index[i]+row,u=blend[i],t=s+plane
        const a=mix(grid[s],grid[s+1],u)
        const b=mix(grid[s+width],grid[s+width+1],u)
        const c=mix(grid[t],grid[t+1],u)
        const d=mix(grid[t+width],grid[t+width+1],u)
        data[at++]=mix(mix(a,b,v),mix(c,d,v),w)
      }
    }
    return data
  }
  // Rounded pockets of saturated air. Stamp the influence of a cell
  // across all of its neighbours with periodic boundaries. This costs
  // one visit per possible contribution instead of 27 per voxel.
  function cells(size:number,seed:number){
    const cloud=new Float32Array(count)
    const span=n/size
    for(let k=0;k<size;k++)for(let j=0;j<size;j++)for(let i=0;i<size;i++){
      const point=(k*size+j)*size+i
      const x=span*(i+.083+.834*hash(point,7,seed))
      const y=span*(j+.083+.834*hash(point,11,seed))
      const z=span*(k+.083+.834*hash(point,13,seed))
      const radius=span*(.743+.281*hash(point,17,seed))
      const inv=1/(radius*radius)
      for(let c=Math.ceil(z-radius);c<z+radius;c++){
        const square=radius*radius-(c-z)*(c-z)
        const height=Math.sqrt(Math.max(0,square))
        for(let b=Math.ceil(y-height);b<y+height;b++){
          const index=(c+n)%n*n*n+(b+n)%n*n
          const t=square-(b-y)*(b-y)
          const width=Math.sqrt(Math.max(0,t))
          for(let a=Math.ceil(x-width);a<x+width;a++){
            const offset=index+(a+n)%n
            cloud[offset]=Math.max(cloud[offset],(t-(a-x)*(a-x))*inv)
          }
        }
      }
    }
    return cloud
  }
  const beads=cells(8,7392),pockets=cells(13,3598),froth=cells(21,9502)
  const cover=channel(4,627),wave=channel(7,853),pock=channel(13,165)
  const tuft=channel(23,471),dust=channel(39,81)
  for(let i=0;i<count;i++){
    const a=cover[i],b=wave[i],c=pock[i],d=tuft[i],e=dust[i]
    pixels[i*4]=clamp(a*.502+b*.294+c*.143+d*.061)*255
    pixels[i*4+1]=(c*.51+d*.32+e*.17)*255
    pixels[i*4+2]=clamp(.65*beads[i]+.249*pockets[i]+.101*froth[i]-.131)*255
    pixels[i*4+3]=255*clamp(.603*pockets[i]+.397*froth[i]-.133)
  }
  return {data:pixels,width:n,height:n,depth:n}
}

// R is a continuously filtered random field. The other channels are periodic
// turbulence at different scales, shared by moss, clouds, wind and sediment.
function turbulence(){
  const n=384
  const pixels=new Uint8Array(n*n*4)
  const field=(x:number,y:number,r:number,seed:number)=>{
    const u=x*r,v=y*r,i=u|0,j=v|0
    const a=smooth(0,1,u-i),b=smooth(0,1,v-j)
    const ii=(i+1)%r,jj=(j+1)%r
    return mix(mix(hash(i,j,seed),hash(ii,j,seed),a),mix(hash(i,jj,seed),hash(ii,jj,seed),a),b)
  }
  for(let i=0;i<n*n;i++){
    const x=i%n,y=Math.floor(i/n)
    const u=x/n,v=y/n
    const k=field(u,v,17,75),fine=field(u,v,93,15)
    const rough=field(u,v,46,89)
    pixels[i*4]=Math.floor(hash(x,y,6)*256)
    pixels[i*4+1]=Math.floor(clamp(.51*field(u,v,6,104)+.246*k+.166*rough+.078*fine)*255)
    pixels[i*4+2]=Math.floor((fine*.698+rough*.302)*255)
    pixels[i*4+3]=Math.floor((k*.69+rough*.31)*255)
  }
  return {data:pixels,width:n,height:n}
}

export function weatherMaps(){
  const base=density()
  return {density:base,cloud:cumulus(base),noise:turbulence()}
}
