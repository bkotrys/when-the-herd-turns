import * as T from 'three'
import {random} from '../math.ts'

let sheet:T.DataTexture|undefined
/** Span and chord run in the same direction on both faces. R stores the
 * branching vessels, G stores the finer fibres running out from the spar.
 * Work in texels, with continuous coverage for strands thinner than a texel. */
export function patagium(){
  if(sheet)return sheet
  const w=1536,h=256,data=new Uint8Array(w*h*2)
  const rand=random(73029)
  const line=(x:number,y:number,r:number,k:number,channel:number)=>{
    if(y<0||y>=h)return
    const a=Math.max(0,Math.floor(x-r)),b=Math.min(w-1,Math.ceil(x+r))
    for(let i=a;i<=b;i++){
      const coverage=Math.max(0,Math.min(1,r+.5-Math.abs(x-i)))
      const j=2*(y*w+i)+channel
      data[j]=Math.max(data[j],Math.round(255*coverage*k))
    }
  }
  // At each fork the child keeps the tangent of the parent for a short
  // distance before separating. The capillaries fade short of the margin.
  function branch(x:number,y:number,direction:number,steps:number,r:number,level:number){
    const sway=.8+rand(),phase=rand()*6.28
    let speed=direction,drift=0,sign=rand()>.5?1:-1
    let split=steps*(.17+.18*rand())
    for(let i=0;i<steps;i++){
      const f=i/steps,taper=(1-f*.78)
      line(x,y,r*taper,(1-f*f)*(.98-.19*level),0)
      drift=drift*.93+(rand()-.5)*.064
      speed+=.135*(direction+drift+.31*Math.sin(sway*f*6.28+phase)-speed)
      if(level<2&&i>split){
        const distance=Math.floor((steps-i)*(.35+rand()*.45))
        if(distance>5)branch(x,y,speed*.62+sign*(.59+rand()*1.27),distance,.62*r*taper,level+1)
        sign=-sign
        split+=steps*(.12+rand()*.19)
      }
      x+=speed
      y++
    }
  }
  for(let i=0;i<19;i++){
    const t=(i+rand())/19
    branch(w*t,0,-.55+rand()*.73-.21*t,Math.floor((.54+.51*rand())*h),.78+.73*rand(),0)
  }
  for(let i=0;i<361;i++){
    const t=(i+rand())/361,x=t*w
    const start=rand()*.27,fall=.67+rand()*.35,weight=.32+rand()*.65
    for(let y=0;y<h;y++){
      const v=y/h
      if(v<start||v>fall)continue
      const u=x-v*(68+14*Math.sin(t*21)+23*Math.sin(v*2+t*9))+2*Math.sin(v*9+t*82)
      line(u,y,.54,weight*Math.min(1,12*(v-start),8*(fall-v)),1)
    }
  }
  const map=new T.DataTexture(data,w,h,T.RGFormat)
  map.name='Patagium • vessels and fibres'
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  sheet=map
  return map
}
