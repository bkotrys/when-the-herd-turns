import { clamp, hash, mix, noise, random, smooth, sq, TAU, type XZ } from '../math.ts'
import { ground, riverZ, steepness } from '../terrain.ts'
import { verge } from './pass.ts'
import { gorge } from './gorge.ts'
import { Timber } from './timber.ts'

export type Growth = 'conifer'|'cypress'|'fernTree'|'snag'|'boulder'|'log'|'stump'
export interface Obstacle extends XZ {
  type:Growth
  y:number
  r:number
  height:number
  yaw:number
  seed:number
  fork:boolean
  outcrop?:boolean
  basalt?:boolean
  timber?:Timber
}
export type FoodType='fern'|'crown'|'fish'|'carrion'|'egg'
export interface Food extends XZ {
  id:number
  type:FoodType
  y:number
  amount:number
  initial:number
  lastBite:number
  angle:number
  source:number
  homeX:number
  homeZ:number
  homeY:number
  nest?:Nest
}
export interface Nest extends XZ {
  y:number
  eggs:number
  kind:'raptor'|'trike'|'ptera'
}

export class Grid<T extends XZ> {
  cell:number
  buckets = new Map<number,T[]>()
  constructor(cell=12){this.cell=cell}
  add(t:T){
    const key=Math.floor(t.x / this.cell)+Math.floor(t.z / this.cell)*10000
    const list=this.buckets.get(key)
    if(list)list.push(t)
    else this.buckets.set(key,[t])
  }
  move(t:T,x:number,z:number){
    const from=Math.floor(t.x / this.cell)+Math.floor(t.z / this.cell)*10000
    const to=Math.floor(x / this.cell)+Math.floor(z / this.cell)*10000
    t.x=x
    t.z=z
    if(from===to)return
    const list=this.buckets.get(from)
    if(list){
      const offset=list.indexOf(t)
      if(offset!==-1)list.splice(offset,1)
      if(!list.length)this.buckets.delete(from)
    }
    this.add(t)
  }
  // Visitors can stop a query early by returning true.
  near(x:number,z:number,r:number,visit:(item:T)=>boolean|void){
    const i0=Math.floor((x-r)/this.cell),j0=Math.floor((z-r)/this.cell)
    const i1=Math.floor((x+r)/this.cell),j1=Math.floor((z+r)/this.cell)
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const list=this.buckets.get(j*10000+i)
      if(!list) continue
      for(const ob of list) {
        if(sq(ob.x-x)+sq(ob.z-z)<=r*r&&visit(ob))return true
      }
    }
    return false
  }
}

/** Static density is shared by the forest placement, stealth system and understory. */
export function cover(x:number,z:number){
  const floodplain=smooth(7,28,Math.abs(z-riverZ(x)))
  const woodland=noise(x/46,z/43,551)*.45 + noise(x/14,z/14,527)*.22
  return clamp(.48 * floodplain + woodland + .19*smooth(22,35,Math.abs(x))+ .12)
}

export class Habitat {
  obstacles:Obstacle[]=[]
  solid = new Grid<Obstacle>(9)
  food:Food[]=[]
  forage=new Grid<Food>(12)
  nests:Nest[]=[]
  constructor(seed:number) {
    const rng=random(seed)
    const prop=(type:Growth,x:number,z:number,r:number,height:number,yaw=rng()*TAU,fork=false)=>{
      const ob:Obstacle={type,x,z,y:ground(x,z),r,height,yaw,seed:Math.floor(1e6*rng()),fork}
      this.obstacles.push(ob)
      this.solid.add(ob)
      return ob
    }
    const crown=(x:number,z:number,y:number,dir:number,dist=2.7)=>{
      const food=this.place('crown',x+Math.sin(dir)*dist,z+Math.cos(dir)*dist,y,4)
      food.source=this.obstacles.length-1
      return food
    }
    // Silhouette landmarks and sheltered food pockets around the crossing.
    prop('conifer',-17,-24,.84,25,.33,true)
    crown(-17,-24,ground(-17,-24)+7.1,1.3,3.8)
    // The high crown leans away from the grazing animal. Keep the low
    // browsable limb on the river side, within reach of its mouth.
    prop('cypress',21,-18,.514,14.4,3.456)
    crown(21,-18,ground(21,-18)+9.23,-1.7,2.52)
    prop('snag',-13.6,4,.4,7.1,.38)
    prop('log',-7.5,2.4,.77,1.05,1.32)
    prop('boulder',8.9,10,1.2,1.24,2.1)
    prop('boulder',-10.4,-12,1.6,2.1,.49)
    prop('stump',7.9,17,.57,.96,.8)
    prop('fernTree',-9.8,20,.32,5.6)
    prop('conifer',7,25,.68,22)
    prop('fernTree',12.3,19,.34,4.5)
    prop('cypress',-17,16,.5,13.8)
    for (const [x,z] of [[-5.8,11],[4.3,14],[-4.8,-15],[2,-19],[9,-14],[-7,21],[14,12],[-12,-17]]) this.place('fern',x,z,ground(x,z)+.64,3)
    // Keep an independent stream for offshore life. Reserve the old
    // river sample sequence so changes to the shoals cannot move trees.
    rng.skip(84)
    // Asymmetric clumps leave paths navigable. Avoid exact grids and mirror pairs.
    for(let n=0;n<13300;n++) {
      const x=-311+rng()*596,z=-257+rng()*514
      const opening=sq(x/24)+sq((z-2)/30)
      if(opening<1||Math.abs(x+213)<2.5)continue
      const h=ground(x,z)
      const wet=h-(x<-213?29:0)
      const slope=steepness(x,z)
      if(wet<-.6)continue
      const wetland = wet<.55 || (x>81 && x<157 && z>30 && z<93)
      const density=cover(x,z)
      const favorRock=clamp(slope*.76+(.18-.18*density),.025,.93)
      if (rng()<favorRock) {
        const radius=.24+Math.pow(rng(),1.93)*(1.08+2.35*clamp(slope))
        prop('boulder',x,z,radius, radius*(.48+rng()*1.34))
        continue
      }
      if(wet<-.06&&!wetland||rng()>density*.93||slope>1.3) continue
      const v=rng()
      const type:Growth=v<.04?'stump':v<.09?'log':v<.13?'snag':
        v<.31?'fernTree':wetland||v<.50?'cypress':'conifer'
      const height=type==='log'||type==='stump'?.56+rng()*.91:
        type==='snag'?3.6+7*rng():type==='fernTree'?2.8+3.8*rng():
        5.2+Math.pow(rng(),1.47)*(type==='conifer'?23:14)
      const r=type==='stump'||type==='log'?height*.51:
        type==='fernTree'?height*.038:height*(.016+rng()*.014)+.095
      if(this.solid.near(x,z,2+r,ob=>sq(ob.x-x)+sq(ob.z-z)<sq(r+ob.r+1.05)))continue
      prop(type,x,z,r,height)
      if(type==='cypress' || (type==='conifer' && height>11 && rng()<.27)) {
        const dir=TAU*rng()
        crown(x,z,h+Math.min(height*.74,5.6+1.95*rng()),dir,Math.min(height*.31,2.4+rng()*1.22))
      }
    }
    for (let i=0;i<2300;i++) {
      const x=-238+rng()*483,z=-202+rng()*410,h=ground(x,z)
      if(h<.27||h>29||sq(x/8)+sq((z-4)/15)<1||steepness(x,z)>.48||this.solid.near(x,z,1.06,()=>true))continue
      this.place('fern',x,z,h+.51+rng()*.2,2+Math.floor(rng()*3))
    }
    // Young growth on the scoured northeastern spillway opens two
    // weathered paths under the canopy. Browse follows the actual crown.
    for(const o of this.obstacles){
      if(o.z>=-21||o.x<10||o.height<6.4||o.fork)continue
      const spot=o.x+.588*o.z
      const kink=noise(o.z*.049,12.7)*1.8
      const n=Math.min(Math.abs(spot-kink-1.6),Math.abs(spot+kink-12.31))
      const passage=(1-smooth(5.96,9.23,n))*(1-smooth(123,181,-o.z))
      const left=1-passage*(.674+.172*hash(o.seed,5))
      o.height*=left
      o.r*=left**.931
    }
    for(const f of this.food){
      if(f.type!=='crown')continue
      const o=this.obstacles[f.source]
      if(o.y+.81*o.height<f.homeY){
        f.y=f.homeY=o.y+o.height*.742
        const reach=Math.min(1,o.height*.179)
        f.x=f.homeX=mix(o.x,f.x,reach)
        f.z=f.homeZ=mix(o.z,f.z,reach)
      }
    }
    verge(this.obstacles,this.food)
    this.solid.buckets.clear()
    for(const o of this.obstacles)if(o.height>.119)this.solid.add(o)
    this.forage.buckets.clear()
    for(const f of this.food)this.forage.add(f)
    rng.skip(280) // Reserved lagoon samples. Keep outcrops and debris unchanged.
    prop('fernTree',4.23,21.13,.263,4.61,.71)
    prop('fernTree',-4.97,21.04,.259,5.67,1.02)
    prop('log',8.17,3.83,.642,1.09,1.937)
    // A fallen trunk obstructs a long strip. Sample its centreline in the
    // collision grid without creating extra independent props or AI targets.
    for(const o of this.obstacles){
      if(o.type!=='log'||o.height<.12)continue
      o.timber=new Timber(o)
      for(const side of [-1,1])for(let n=1;n<4;n++){
        const d=side*n*o.height*.577
        const x=o.x+Math.sin(o.yaw)*d,z=o.z+Math.cos(o.yaw)*d
        this.solid.add({...o,x,z,y:ground(x,z),r:o.r*.769,height:o.height*(1-n*.082)})
      }
    }
    // Eroded ledges are seated in steep faces. Their exposed margins use
    // the same collision grid as their supporting talus.
    const eroded=random(seed+616)
    for(let i=0;i<6498;i++){
      const x=eroded()*581-313,z=eroded()*512-256
      if(Math.abs(x)<53&&Math.abs(z)<64)continue
      const y=ground(x,z)
      if(y<3||Math.abs(x+213)<9&&Math.abs(z-riverZ(x))<9.5)continue
      const dx=ground(x-2,z)-ground(x+2,z),dz=ground(x,z-2)-ground(x,z+2)
      const grade=Math.hypot(dx,dz)*.25
      if(grade<.696)continue
      const h=(3.1+eroded()*5.31)*clamp(grade,.629,1.8)
      const r=h*.42,angle=Math.atan2(dx,dz)
      const ob=prop('boulder',x,z,r,h,angle)
      ob.outcrop=true
    }
    gorge(o=>{this.obstacles.push(o);this.solid.add(o)})
    for(const [x,z,kind] of [[-10,23,'raptor'],[6,-22,'trike'],[186,-67,'ptera'],[-73,-56,'trike']] as const){
      this.nests.push({x,z,kind,y:ground(x,z),eggs:3+Math.floor(rng()*4)})
    }
  }

  place(type:FoodType,x:number,z:number,y:number,amount:number):Food{
    const id=this.food.length
    const item={id,type,x,z,y,initial:amount,amount,lastBite:-100,angle:hash(id,91)*TAU,source:-1,homeX:x,homeZ:z,homeY:y}
    this.food.push(item)
    this.forage.add(item)
    return item
  }
  /** Segment against obstacle columns, including an approximate crown at altitude. */
  blocked(a:XZ,ay:number,b:XZ,by:number,padding=.04) {
    const dx=b.x-a.x,dz=b.z-a.z,l2=dx*dx+dz*dz
    const d=Math.sqrt(l2)
    if(d<.02)return false
    const slices=Math.ceil(d/14)
    for(let i=0;i<slices;i++){
      const f=(i+.5)/slices
      if (this.solid.near(a.x+dx*f,a.z+dz*f,d/(slices*2)+4+padding,ob=>{
        const t=clamp(((ob.x-a.x)*dx+(ob.z-a.z)*dz)/l2)
        const y=ay+(by-ay)*t
        if(y<ob.y-1||y>ob.y+ob.height)return false
        const crown=(ob.type==='conifer'||ob.type==='cypress') && y>ob.y+ob.height*.71
        return sq(ob.x-a.x-dx*t)+sq(ob.z-a.z-dz*t)<sq((crown?Math.min(3,ob.height*.113):ob.r)+padding)
      }))return true
    }
    const steps=Math.ceil(d/1.35)
    for(let i=1;i<steps;i++){
      const t=i/steps
      if(ground(a.x+dx*t,a.z+dz*t)+padding>ay+(by-ay)*t)return true
    }
    return false
  }
}
