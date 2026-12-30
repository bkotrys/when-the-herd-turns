import { clamp, noise, random, TAU } from '../math.ts'
import { fallsX, ground, riverZ } from '../terrain.ts'
import type { Obstacle } from './habitat.ts'

/** Broken column joints on either side of the spillway, and two narrow
 * divides within it. These are solid features as well as a visual landmark. */
export function gorge(add:(o:Obstacle)=>void){
  const u=random(14483)
  function basalt(x:number,z:number,r:number,bottom:number,top:number){
    const y=Math.min(ground(x,z)-.264,bottom)
    if(top<y+.5)return
    add({x,z,r,y,type:'boulder',height:top-y,yaw:TAU*u(),seed:Math.floor(u()*1e6),fork:false,basalt:true})
  }
  const banks=[
    [-212.66,-8.7,4.14,36.1],[-211.43,21.68,4.11,34.3],
    [-212.56,1.52,1.77,29.97],[-213.23,13.58,2.079,31.28],
    [-208.46,-5.24,2.81,15.31],[-208.41,19.83,2.85,13.08],
    [-212.74,17.64,1.354,26.8],[-210.56,11.67,.976,7.56],
    [-203.78,.61,2.061,4.41],[-204.31,20.66,1.613,5.08],
    [-200.1,2.29,1.54,3.54],[-193.52,26.66,1.671,8.23]
  ]
  for(const [x,z,r,high] of banks){
    const base=high>16?-7:-3
    const radius=.517+r*.097
    const freq=1.41*radius
    const count=Math.ceil(r/freq)
    const lean=u()*.66
    for(let i=-count;i<=count;i++)for(let j=-count;j<=count;j++){
      const dx=(i+Math.abs(j%2)*.44)*freq,dz=j*freq*.866
      const d=Math.hypot(dx,dz)/r
      const central=i===0&&j===0
      if(d>1.17||!central&&u()<.096)continue
      const a=x+dx+dz*.13+(u()-.5)*.24,b=z+dz+(u()-.5)*.24
      const m=d*(.37+.294*u())+clamp(dx/r)*.234+lean*clamp(dz/r)*.12
      const top=central?high:high-Math.min(high*.737,8.2)*m+(u()-.61)*Math.min(high*.141,3.61)
      basalt(a,b,radius*(.847+.256*u()),base,top)
    }
  }
  // Narrow seams repeat downstream in the walls exposed by the gorge.
  for(const side of [-1,1])for(let x=fallsX+6;x<-125;x+=1.09){
    const z=riverZ(x)+side*(13.3+1.796*noise(x*.084,side*16))
    const y=ground(x,z)
    const inward=ground(x,z-side*3)
    const outward=ground(x,z+side*2.7)
    if(outward-inward<4.87||noise(x*.067,side*1.35)<-.343)continue
    for(let j=0;j<3;j++){
      const near=z+side*(j-1)*1.61
      const a=x+u()*.52
      const edge=ground(a,near+side*1.28)
      const top=Math.max(inward+.29,edge+.417*(y+outward-2*edge)+u()*2.596)
      basalt(a,near,.671+.538*u(),inward-3,top)
    }
  }
}
