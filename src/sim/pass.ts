import type {Food,Obstacle} from './habitat.ts'
import {ground} from '../terrain.ts'
import {clamp,hash,noise,smooth} from '../math.ts'

// Repeated crossings keep a broken corridor through the western saddle
// and a gap in the saplings between the two branches of the river.
function saddle(x:number){return -76.65+.334*(x+114)-2.34*Math.sin((x+114)*.137)}
export function ford(z:number){return -74+2.42*Math.sin(z*.163)}
function cut(z:number){return 41.3+2.5*Math.sin(.172*z+1.6)+.153*(z+27)}

export function beaten(x:number,z:number){
  let mark=0
  if(x> -133&&x< -54){
    const kink=noise(x*.152,z*.148)*1.12
    if(z< -48&&z> -97){
      const along=smooth(-133,-111,x)*(1-smooth(-79,-54,x))
      mark=Math.max(mark,along*(1-smooth(.476,3.98,Math.abs(z-saddle(x)+kink))))
    }
    const bend=smooth(-76,-57,z)*(1-smooth(8,38,z))
    mark=Math.max(mark,bend*(1-smooth(.481,3.15,Math.abs(x-ford(z)+kink))))
  }
  if(x>24&&x<55&&z< -4&&z> -63){
    const pass=smooth(-63,-41,z)*(1-smooth(-22,-4,z))
    mark=Math.max(mark,pass*(1-smooth(.743,4.81,Math.abs(x-cut(z)+noise(x*.11,z*.19)))))
  }
  return mark
}

export function verge(obstacles:Obstacle[],food:Food[]){
  const moved=new Map<number,{dx:number;dy:number;dz:number}>()
  for(let i=0;i<obstacles.length;i++){
    const o=obstacles[i]
    if(o.fork)continue
    const px=o.x,pz=o.z
    let x=px,z=pz
    const extra=hash(o.seed,482)*2.71
    const gap=(d:number,margin:number)=>{
      const sign=Math.sign(d)||1
      if(Math.abs(d)>margin+o.r)return 0
      return sign*(margin+o.r+extra-Math.abs(d))
    }
    if(x> -132&&x< -53&&z< -42&&z> -101){
      const band=smooth(-132,-115,x)*(1-smooth(-80,-53,x))
      z+=band*gap(z-saddle(x),3.37+noise(x*.13,2)*.74)
    }
    if(x> -87&&x< -60&&z> -80&&z<34){
      const band=smooth(-80,-66,z)*(1-smooth(15,34,z))
      x+=band*gap(x-ford(z),4.09+noise(z*.118,1)*.86)
    }
    if(z> -59&&z< -7&&x>18&&x<64){
      const band=smooth(-59,-39,z)*(1-smooth(-19,-7,z))
      x+=band*gap(x-cut(z),4.79+noise(z*.13,7)*1.36)
    }
    if(px===x&&pz===z)continue
    if(o.type==='boulder'||o.type==='log'||o.type==='stump'){
      // Stones within the crossing are worn down to scattered gravel.
      const k=clamp(.081/o.height,.027,.79)
      o.r*=k
      o.height*=k
    }else{
      const s=ground(x,z)
      moved.set(i,{dx:x-px,dy:s-o.y,dz:z-pz})
      o.x=x
      o.z=z
      o.y=s
    }
  }
  for(const f of food){
    if(f.type!=='crown')continue
    const d=moved.get(f.source)
    if(!d)continue
    f.homeX=f.x+=d.dx
    f.homeY=f.y+=d.dy
    f.homeZ=f.z+=d.dz
  }
}
