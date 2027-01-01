import * as T from 'three'
import {clamp,mix,noise,random,smooth,TAU} from '../math.ts'
import {volcano,waterLevel} from '../terrain.ts'
import {Branches,polar,V,pigment} from './botany.ts'
import {catchment} from './watershed.ts'
import {Grid} from '../sim/habitat.ts'
import {cluster,type Patch,type Views} from './visibility.ts'
import {Batches} from './instances.ts'
import type {Leaves} from './leaves.ts'

/** Outside the inhabited valley. The three-metre watershed samples give
 * every stem a root, a drainage area and an exposure on the same slope. */
export function highGroves(pixels:Uint8Array){
  const u=random(9031),offset=random(4329)
  const {x:x0,z:z0,width:w,height:h,spacing}=catchment
  const height=(i:number)=>(pixels[4*i]*256+pixels[4*i+1])/128-40
  const trees=[]
  for(let j=12;j<h-12;j++)for(let i=12;i<w-12;i++){
    const x=x0+(i+.5)*spacing,z=z0+(j+.5)*spacing
    if(z< -603||z>559||x< -639||x>267)continue
    const excess=Math.max(Math.abs(z)-264,-327-x)
    if(excess<0)continue
    const k=j*w+i,y=height(k)
    if(y<waterLevel(x)+2||y>139)continue
    const depth=height(k+1)-height(k-1),across=height(k+w)-height(k-w)
    const grade=Math.hypot(depth,across)/(2*spacing)
    if(grade>1.238)continue
    const relief=.6*noise(x*.019,z*.021,87)+.33*noise(x*.071,z*.069,411)+.39*pixels[4*k+3]/255
    const ridge=smooth(144,237,Math.hypot(x-volcano.x,z-volcano.z))
    const cover=smooth(-.353,.293,relief)*ridge*(1-smooth(.522,1.235,grade))
    const roof=(1-smooth(78,133,y-19*relief))*smooth(0,14,excess)
    if(u()>.834*cover*roof)continue
    const scale=3.21+roof*(.68+.46*cover)*(4.7+7.61*u()**1.424)
    const light=clamp(.24+.647*pixels[4*k+2]/255+.2*u()+.172*relief,.364,1.08)
    const width=mix(.72,1.18,u())
    const tint=u()
    const yaw=u()*TAU
    const dx=(offset()-.5)*.711,dz=(offset()-.5)*.711
    // Sink the roots into convex shoulders. The coarser tile can cut the
    // top off a small knoll when the grove recedes behind another spur.
    const reliefLoss=Math.max(0,y-.25*(height(k-1)+height(k+1)+height(k-w)+height(k+w)))
    const base=y+.5*(depth*dx+across*dz)-Math.min(.24*scale,.39*grade+.62*reliefLoss)
    trees.push({x:x+dx*spacing,y:base,z:z+dz*spacing,scale,width,light,tint,yaw})
  }
  // Wind and spray keep the seaward face bare. Place these shorter
  // trees near the sampled centres of the outer ring. Do not
  // displace them towards unsupported overhangs or the edge of a ledge.
  const shore=random(9952),shift=random(8323)
  const first=Math.ceil((145-x0)/spacing)
  for(let j=25;j<h-25;j++)for(let i=first;i<w-24;i++){
    const x=x0+(i+.5)*spacing,z=z0+(j+.5)*spacing,k=j*w+i
    const island=x>415
    if(Math.abs(z)>514||x>798)continue
    if(!island&&(Math.abs(z)<243||x<267&&Math.abs(z)>264))continue
    const y=height(k)
    if(y<3.6||y>122)continue
    const u=(height(k+1)-height(k-1))/(2*spacing),v=(height(k+w)-height(k-w))/(2*spacing)
    const grade=Math.hypot(u,v)
    if(grade>1.17)continue
    const shelter=.314*noise(.073*x,.089*z,437)+.527*noise(.021*x,.016*z,211)
      +.196*u+.132*pixels[k*4+3]/255
    const roof=smooth(3.6,13,y)*(1-smooth(79,125,y))*(1-smooth(.438,1.23,grade))
    const soil=roof*smooth(-.237,.24,shelter)
    if(shore()>.784*soil)continue
    const scale=(island?3.21:5.48)+soil*((island?2.36:3.72)+6.05*shore())
    const width=.92+.55*shore()
    const light=clamp(.24+.457*pixels[4*k+2]/255+.215*shore()+.21*shelter,.364,1.02)
    // Shorten the linear tangent approximation on crumbling edges.
    const warp=Math.max(Math.abs(height(k-1)+height(k+1)-2*y),Math.abs(height(k-w)+height(k+w)-2*y))
    const jitter=spacing*.89/(1+warp*.45)
    const a=(shift()-.5)*jitter,b=(shift()-.5)*jitter
    trees.push({x:x+a,y:y+u*a+v*b-.316*grade,z:z+b,scale,width,light,tint:shore(),yaw:shore()*TAU})
  }
  return trees
}

// Root wind-pruned stands in the upward-facing parts of the sea arch.
// The underside and narrow ledges receive too little sky to support them.
export function coastalGroves(rock:T.BufferGeometry){
  const u=random(3910)
  const p=rock.getAttribute('position'),n=rock.getAttribute('normal'),sky=rock.getAttribute('weathering')
  const trees:ReturnType<typeof highGroves>=[]
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const open=sky.getX(i)
    if(y<5.2||n.getY(i)<.632||open<.442)continue
    const shelter=.6*noise(.131*x,.124*z,261)+.42*noise(.047*x,.071*z,14)
    const soil=smooth(-.283,.578,shelter)
    if(u()>.16*soil)continue
    const size=1.44+(.72+.73*soil)*u()**2*(1.17+.115*y)
    if(trees.some(a=>(a.x-x)**2+(a.z-z)**2<(.21*(size+a.scale))**2))continue
    const width=1.281+u()*.736,light=.491+.344*open
    trees.push({x,y,z,scale:size,width,light,tint:u(),yaw:TAU*u()})
  }
  return trees
}

// Radial, overlapping sprays. Preserve an irregular side profile and gaps
// between whorls, even when the sun and the lens are on opposite slopes.
function shape(){
  const wood=new Branches(),green=new Branches()
  wood.limb([V(.14,-4.55),V(.23,9.64)],[.398,.037],3,pigment(.719))
  const u=random(177)
  for(let i=0;i<13;i++){
    const t=(i+u()*.43)/13
    const yaw=i*2.39+.623*u(),y=2.734+6.991*t
    const span=(.81+1.231*(1-t))*(.714+.657*u())
    const tip=polar(yaw,span,span*(.626*t-.107+.552*u()))
    const p=V(.23*t,y,0)
    green.frond(0,p,p.clone().add(tip),span*1.893,.0,(u()-.5)*2.917,
      pigment(.82+.461*t,.88,1,.793),1,0,0,.00048,.027)
  }
  for(let i=0;i<2;i++)green.frond(0,V(.16,7.99),V(.21,10.48),1.758,.0,i*1.471,pigment(1.37),1,0,0)
  return [wood.build(),green.build()]
}

type Seedling={
  x:number;y:number;z:number;radius:number;limit:number
  matrix:T.Matrix4;bark:T.Color;needles:T.Color
}

export class Uplands {
  private trunk:Batches
  private crown:Batches
  private patches:Patch<Seedling>[]
  private revision=-1

  constructor(scene:T.Scene,leaves:Leaves,pixels:Uint8Array,rock:T.BufferGeometry){
    const [wood,spray]=shape()
    this.trunk=new Batches(scene,wood,leaves.wood,2384,true)
    this.crown=new Batches(scene,spray,leaves.needles,2384,true)
    for(const part of [this.trunk,this.crown]){
      part.mesh.name='Upland conifers'
      part.split(part,false)
    }
    const cells=new Grid<Seedling>(35)
    const scale=V()
    for(const o of highGroves(pixels).concat(coastalGroves(rock))){
      const {x,y,z,scale:height,light,width,tint:colour,yaw}=o
      const matrix=new T.Matrix4().makeRotationY(yaw)
      matrix.scale(scale.set(.1*height*width,.1*height,.1*height*(width+.193*colour)))
      // The prevailing offshore wind suppresses the windward crown.
      if(x>350)matrix.elements[4]-=.0174*height
      matrix.setPosition(x,y-.13,z)
      const bark=new T.Color(.633,.587,.567).multiplyScalar(light)
      const needles=new T.Color(.59+.51*colour,.827+.214*colour,.967-.241*colour).multiplyScalar(light)
      cells.add({x,y,z,matrix,bark,needles,radius:height*.531+1.82,limit:(x>423?527:351)+height*21})
    }
    this.patches=cluster(cells.buckets,(o,b)=>{
      b.min.set(o.x-o.radius,o.y-o.radius,o.z-o.radius)
      b.max.set(o.x+o.radius,o.y+2.42*o.radius,o.z+o.radius)
      return o.limit+1
    })
  }
  update(c:T.PerspectiveCamera,views:Views){
    if(views.generation===this.revision)return
    this.revision=views.generation
    const {trunk,crown}=this,p=c.position
    trunk.begin()
    crown.begin()
    const draw=(o:Seedling,mask:number)=>{
      if(!(mask&3))return
      const x=o.x-p.x,z=o.z-p.z,y=o.y-p.y
      if(x*x+z*z+y*y>(o.limit+1)*(o.limit+1))return
      trunk.select(mask,o.matrix,o.bark,0,0,1,o.limit)
      crown.select(mask,o.matrix,o.needles,0,0,1,o.limit)
    }
    for(const patch of this.patches)patch.visit(views,p,draw)
    trunk.end()
    crown.end()
  }
}
