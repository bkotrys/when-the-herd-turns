import * as T from 'three'
import { clamp, hash, mix, smooth } from '../math.ts'

/** One repeatable microrelief tile shared by the whole population. The channels
 * hold scale height, coarse mottling, tiny pores and an independent scale ID. */
let hide:T.DataTexture|undefined
export function scaleRelief(){
  if(hide)return hide
  const side=384,cells=22
  const data=new Uint8Array(side*side*4)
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
    data[i*4+3]=Math.round(255*id)
  }
  hide=new T.DataTexture(data,side,side,T.RGBAFormat)
  hide.wrapS=hide.wrapT=T.RepeatWrapping
  hide.magFilter=T.LinearFilter
  hide.minFilter=T.LinearMipmapLinearFilter
  hide.generateMipmaps=true
  hide.needsUpdate=true
  return hide
}
