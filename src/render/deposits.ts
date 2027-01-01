import {hash, noise, random, smooth} from '../math.ts'
import {ground, riverZ, waterLevel} from '../terrain.ts'

type Fragment=(x:number,y:number,z:number,radius:number,heading:number,stripe:number,id:number)=>void

/** Thin shingle fans taper downstream from a stranded cobble. Build
 * independently per patch, including the underwater end. Their shapes
 * are fixed by the dry-season bed even when the river is in flood. */
export function shingle(ix:number,iz:number,span:number,emit:Fragment){
  const u=random(51517+ix*6421+iz*158867)
  for(let fan=0;fan<16;fan++){
    const x=(ix+u())*span,z=(iz+u())*span
    const h=ground(x,z)
    const head=h-waterLevel(x)
    if(head<-.72||head>1.16||x>198)continue
    const g=ground(x-.36,z)-ground(x+.36,z)
    const f=ground(x,z-.36)-ground(x,z+.36)
    const incline=Math.hypot(g,f)
    if(incline>.264)continue
    const wash=1-smooth(.22,1.16,head)
    if(u()>.21+.76*wash+.47*noise(x*.167,z*.19,751))continue
    const direction=Math.atan((riverZ(x+1)-riverZ(x-1))*.5)
    const tangent=Math.atan2(-g*Math.sign(f),Math.abs(f)+.006)
    const blend=smooth(.013,.146,incline)
    const angle=direction+(tangent-direction)*blend+.37*(u()-.5)
    const dx=Math.cos(angle),dz=Math.sin(angle)
    const radius=(.074+.15*u()**1.67)*(.651+.452*wash)
    const colour=hash(ix*16+fan,iz,485)
    const n=6+Math.floor(u()*13)
    for(let i=0;i<n;i++){
      const along=i===0?0:radius*(1.74+14.2*u())
      const across=(u()-.5)*(.31+along*.32)
      const ox=x+along*dx-across*dz,oz=z+along*dz+across*dx
      const scale=i===0?1:(.118+.429*u()**1.63)*(1-.62*along/(16*radius))
      const size=radius*scale
      if(size<.017)continue
      const bed=ground(ox,oz)
      if(Math.abs(bed-h)>.19)continue
      emit(ox,bed,oz,size,angle+2.331*(u()-.5),colour*.648+.352*u(),Math.floor(6*u()))
    }
  }
}
