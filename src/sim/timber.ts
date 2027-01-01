import {random} from '../math.ts'
import {ground} from '../terrain.ts'
import type {Animal} from './animal.ts'
import type {Obstacle} from './habitat.ts'
import {cols, rows, fallen, pole} from './log-heights.ts'

// One set of dimensions for instancing, body clearance and articulated feet.
export function logShape(o:Obstacle,dice=random(o.seed*17)()){
  const full=dice>.286||o.x===-7.5||o.x===8.17
  const size=full?1:.773
  return {full,length:4.33*o.height,width:2.13*o.r*size,
    height:1.087*o.height*size,base:o.y-.112*o.height,tilt:.822}
}

/** World space samples of the crown of the log. A few logs per valley
 * are actually crossed. Only expand the small height grid on approach. */
export class Timber {
  readonly shape:ReturnType<typeof logShape>
  readonly x:number
  readonly z:number
  readonly yaw:number
  private samples?:Float32Array
  private top=0
  private pad=0
  constructor(ob:Obstacle){
    this.x=ob.x
    this.z=ob.z
    this.yaw=ob.yaw
    this.shape=logShape(ob)
  }
  private profile(){
    const {full,length,width,base,height,tilt}=this.shape
    const {x,z,yaw}=this
    const h=full?fallen:pole
    const d=Math.max(.31,length*.317)
    const gx=ground(x-d,z)-ground(x+d,z),gz=ground(x,z-d)-ground(x,z+d)
    const slope=Math.hypot(gx,gz)
    const bend=Math.atan2(slope,2*d)*tilt
    const nx=Math.sin(bend)*gx/Math.max(.0001,slope),nz=Math.sin(bend)*gz/Math.max(.0001,slope)
    const ny=Math.cos(bend)
    const s=Math.sin(yaw),c=Math.cos(yaw)
    const points=[]
    // Same shortest rotation from the vertical as the rendered trunk.
    for(let i=0;i<h.length;i++){
      if(!h[i])continue
      const u=((i%cols+.5)/cols-.5)*length
      const v=((Math.floor(i/cols)+.5)/rows-.5)*width
      const y=h[i]*height/255
      const dx=s*u-c*v,dz=c*u+s*v
      const k=nx*dx+nz*dz,lift=y-k/(1+ny)
      const px=x+dx+nx*lift,pz=z+dz+nz*lift,py=base+ny*y-k
      const above=py-ground(px,pz)
      if(above>.013){
        this.top=Math.max(this.top,above)
        points.push(px,py,pz)
      }
    }
    this.pad=.54*Math.hypot(length/cols,width/rows)
    this.samples=new Float32Array(points)
  }
  passable(a:Animal){
    const limit=a.species.chest*a.size*.407
    if(a.air||a.falling||limit<.5*this.shape.height)return false
    if(!this.samples)this.profile()
    return this.top<limit
  }
  support(x:number,z:number,radius:number,under:number){
    const points=this.samples
    if(!points)return under
    const near=radius+this.pad
    const span=near+.63*this.shape.height
    const reach=span+this.shape.length*.59
    if((x-this.x)**2+(z-this.z)**2>reach*reach)return under
    // A flat pad followed by a sloped approach gives the swinging toes
    // room to clear the bark before the ankle reaches the leading edge.
    for(let i=0;i<points.length;i+=3){
      const y=points[i+1]
      if(y<=under)continue
      const d=(points[i]-x)**2+(points[i+2]-z)**2
      if(d>span*span)continue
      under=Math.max(under,y-Math.max(0,Math.sqrt(d)-near)*1.76)
    }
    return under
  }
}

export function foothold(a:Animal,x:number,z:number,radius:number,floor=ground(x,z)){
  for(const log of a.timber)floor=log.support(x,z,radius,floor)
  return floor
}

// Feet are not centred on their ankles. The middle toe of the rex extends
// almost a metre forward while the heel projects only thirty centimetres.
export function padSupport(a:Animal,x:number,z:number,yaw:number,extent:number,
  fore:boolean,floor:number,swing=0){
  const hunter=a.kind==='rex'||a.kind==='spino'
  const long=hunter||a.kind==='para'&&!fore
  const widen=.066*swing
  if(!long)return foothold(a,x,z,extent*(.48+widen),floor)
  const s=Math.sin(yaw),c=Math.cos(yaw)
  const reach=extent*(hunter?.527:.425)
  const heel=foothold(a,x,z,extent*(.246+widen),floor)
  const pad=foothold(a,x+s*reach*.52,z+c*reach*.52,extent*(.293+widen),heel)
  return foothold(a,x+s*reach,z+c*reach,extent*(.221+widen),pad)
}
