import * as T from 'three'
import { clamp, hash, random, TAU } from '../math.ts'
import type { World } from '../sim/world.ts'
import type { Food, Habitat, Obstacle } from '../sim/habitat.ts'
import { Branches, V, polar, curved, at, pigment } from './botany.ts'
import type { Views } from './visibility.ts'
import {Instances,Batches} from './instances.ts'
import { type Leaves } from './leaves.ts'
import { standard, type Form } from './trees.ts'
import type {Canopy,Grove,Plan,Timber} from './grove-worker.ts'

const white=new T.Color(1,1,1),matrix=new T.Matrix4(),scale=V()
const axis=V(),xAxis=V(),yAxis=V(),start=V(),end=V()
const centre=V()
const deep=new T.Color(.944,1.08,.97)
/** Stem batches compact when a grazer lets go or leaves the view. Match
 * the previous transform by plant/animal, never by its transient slot. */
export class Cuttings extends Instances {
  private last=new WeakMap<object,{matrix:T.Matrix4;frame:number}>()
  private frame=0
  private history=new T.InstancedBufferAttribute(new Float32Array(this.max*16),16)
    .setUsage(T.DynamicDrawUsage)
  constructor(...args:ConstructorParameters<typeof Instances>){
    super(...args)
    this.mesh.geometry.setAttribute('oldStem',this.history)
    // The depth program is shared with the crowns. A cut shoot never
    // switches detail while it is being moved into an animal's mouth.
    this.mesh.geometry.setAttribute('treeBand',new T.InstancedBufferAttribute(new Float32Array(4),4,false,this.max))
  }
  override begin(){
    super.begin()
    this.frame++
  }
  place(identity:object,transform:T.Matrix4,tint=white){
    if(this.mesh.count>=this.max)return
    let prev=this.last.get(identity)
    if(!prev){
      prev={matrix:new T.Matrix4(),frame:-1}
      this.last.set(identity,prev)
    }
    const old=prev.frame===this.frame-1?prev.matrix:transform
    old.toArray(this.history.array,this.mesh.count*16)
    prev.matrix.copy(transform)
    prev.frame=this.frame
    super.add(transform,tint)
  }
  override end(){
    super.end()
    if(!this.mesh.count)return
    this.history.clearUpdateRanges()
    this.history.addUpdateRange(0,this.mesh.count*16)
    this.history.needsUpdate=true
  }
}

function bough(parent:T.Object3D,leaf:Leaves){
  const u=random(11)
  const limb=new Branches()
  const origin=V(),target=V(0,0,3.126)
  const {chain,radii}=curved(origin,target,10,.119,.022,.211,.041)
  limb.limb(chain,radii,8,pigment(.96))
  const clusters:Cuttings[]=[]
  for(let i=0;i<4;i++){
    const leaves=new Branches()
    const base=chain[i+5]
    for(let j=0;j<3;j++){
      const sign=j%2===0?-1:1
      const angle=TAU*(j+i*3)*.614
      const p=base.clone().add(polar(angle,.661*u(),-.048+.567*u()))
      p.z+=.51
      limb.limb([base,at(base,p,.67),p],[.037,.027,.009],5,pigment(.7))
      for(let k=0;k<4;k++){
        const tip=p.clone().add(polar(angle+2.013*k,.567+u()*.325,.115+u()*.531))
        tip.z+=.381
        leaves.frond(2,p,tip,.555+u()*.382,.17-.152*u(),sign*u()*.916,pigment(1.13),3,.14,.247,.00041,.094)
      }
    }
    clusters.push(new Cuttings(parent,leaves.build(),leaf.cuttings,162,true,leaf.shadow))
  }
  const sticks=new Cuttings(parent,limb.build(),leaf.branch,162,true,leaf.woodShadow)
  return {sticks,clusters}
}

type Stand={
  loc:Obstacle
  bounds:T.Box3
  base:T.Matrix4
  tint:T.Color
  trunk:T.Color
}
type FormSet={
  group:Stand[]
  trunks:Batches[]
  crowns:Batches[]
}
function instance(form:Form,o:Obstacle):Stand{
  const [height,r]=standard[form]
  const q=hash(o.seed,7)
  const conifer=form==='spire'||form==='fork'||form==='umbrella'
  const narrow=form==='fern'?1:conifer?1.112-.337*hash(o.seed,598):1.02-.213*hash(o.seed,598)
  const width=o.r/r*narrow
  const transform=new T.Matrix4().makeRotationY(o.yaw)
  transform.scale(scale.set(width,o.height/height,width*(.932+.116*q)))
  transform.setPosition(o.x,o.y-.063,o.z)
  const s=.716+.651*hash(o.seed,361)
  const col=new T.Color(s*(.611+q*.478),s*(.816+.326*q),s*(.761+.156*q))
  if(conifer){
    const age=hash(o.seed,157)
    col.multiply(new T.Color(1.09+.325*age,.934+.057*age,1.126-.479*age))
  }
  if(o.seed%13===1)col.multiply(new T.Color(1.23,.971,.633))
  const trunk=new T.Color(.813+q*.34,.778+q*.279,.74+q*.306).multiplyScalar(.69+.489*hash(o.seed,11))
  if(o.type==='cypress'){
    const hue=hash(o.seed,151)
    trunk.multiply(new T.Color(.682+.139*hue,.791+.121*hue,.952+.142*hue))
    col.multiply(new T.Color(1.09+.171*hue,.95+.104*hue,.81+.106*hue))
  }
  return {loc:o,bounds:new T.Box3(),base:transform,tint:col,trunk}
}
function select(o:Obstacle):Form|undefined{
  if(o.fork)return 'fork'
  if(o.type==='conifer')return o.seed%5>=3?'umbrella':'spire'
  if(o.type==='cypress')return o.seed%2===0?'swamp':'drape'
  if(o.type==='fernTree')return 'fern'
  if(o.type==='snag')return 'snag'
}

function geometry({streams,index}:Timber){
  const g=new T.BufferGeometry()
  for(const s of streams)g.setAttribute(s.name,new T.BufferAttribute(s.array,s.size))
  g.setIndex(new T.BufferAttribute(index,1))
  return g
}

function distribute(set:FormSet,tree:Stand,mask:number,tier:number,edge=0,radius=1){
  const centre=.61*tree.loc.height+.063
  // Positive treeBand.w fades small ground plants. A negative value
  // marks a standing trunk whose foot must conform to the soil.
  set.trunks[tier].select(mask,tree.base,tree.trunk,centre,edge,radius,-1)
  set.crowns[tier].select(mask,tree.base,tree.tint,centre,edge,radius)
}

export class Forest {
  reach=1
  group=new T.Group()
  sets:FormSet[]=[]
  bough:ReturnType<typeof bough>
  food:Food[]
  previous=V(1e5,1e5,1e5)
  private revision=-1
  static async prepare(habitat:Habitat){
    const stands=new Map<string,{form:Form;variant:number;group:Stand[]}>()
    for(const o of habitat.obstacles){
      const form=select(o)
      if(!form)continue
      const variants=form==='fork'?1:form==='spire'?3:2
      const variant=Math.floor(hash(o.seed,223)*variants)
      const id=form+variant
      if(!stands.has(id))stands.set(id,{form,variant,group:[]})
      stands.get(id)!.group.push(instance(form,o))
    }
    const groups=Array.from(stands.values())
    const {groups:shapes,field,lowest}=await new Promise<Grove>((resolve,reject)=>{
      const task=new Worker(new URL('./grove-worker.ts',import.meta.url),{type:'module'})
      task.onerror=error=>{task.terminate();reject(error)}
      task.onmessage=({data})=>{task.terminate();resolve(data)}
      const plans:Plan=groups.map(({form,variant})=>({form,seed:variant*97+form.charCodeAt(1)*23}))
      const roots=groups.flatMap(({group})=>group.map(({loc:{x,z,r}})=>({x,z,r})))
      task.postMessage({plans,roots})
    })
    return (scene:T.Scene,leaves:Leaves)=>{
      leaves.groundRoots(field)
      return new Forest(scene,leaves,habitat,groups,shapes,lowest)
    }
  }
  private constructor(scene:T.Scene,leaves:Leaves,habitat:Habitat,groups:{group:Stand[]}[],shapes:Canopy,lowest:Float32Array){
    let next=0
    this.group.name='Conifers, flood forest and tree ferns'
    for(const [index,{group}] of groups.entries()){
      const trunks:Batches[]=[],crowns:Batches[]=[]
      const trunk=group[0].loc.type==='fernTree'?leaves.stipe:leaves.wood
      for(const tier of [0,1,2] as const){
        const {wood,green}=shapes[index][tier]
        const n=group.length
        trunks.push(new Batches(this.group,geometry(wood),trunk,n,true))
        crowns.push(new Batches(this.group,geometry(green),leaves.needles,n,true))
      }
      const bounds=new T.Box3()
      for(const row of [trunks,crowns]){
        for(let i=0;i<row.length;i++){
          const g=row[i].mesh.geometry
          g.computeBoundingBox()
          bounds.union(g.boundingBox!)
          row[i].split(row[Math.min(2,i+1)],true,row===trunks?leaves.woodShadow:leaves.shadow)
        }
      }
      for(const tree of group){
        // Keep all three culling volumes conservative on descending banks.
        const b=tree.bounds.copy(bounds).applyMatrix4(tree.base).expandByScalar(1.11)
        b.min.y+=Math.min(0,lowest[next++]-tree.loc.y)
      }
      this.sets.push({group,trunks,crowns})
    }
    this.food=habitat.food.filter(f=>f.type==='crown')
    this.bough=bough(this.group,leaves)
    scene.add(this.group)
  }

  update(w:World,c:T.PerspectiveCamera,views:Views){
    const p=c.position
    if(this.previous.distanceToSquared(p)>.583||this.revision!==views.generation){
      this.revision=views.generation
      this.previous.copy(p)
      for(const set of this.sets){
        const {group,trunks,crowns}=set
        for(let i=0;i<3;i++){trunks[i].begin();crowns[i].begin()}
        for(const entry of group){
          const o=entry.loc
          centre.set(o.x,o.y+.61*o.height,o.z).sub(p)
          const d=centre.length()
          const far=o.height<7?197:260+162*this.reach
          if(d>far)continue
          const box=entry.bounds
          const mask=views.mask(box)
          if(!mask)continue
          const hi=o.fork?66:11+(10+o.height*.91)*this.reach
          const med=Math.max(hi+18,24+(34+o.height*2.813)*this.reach)
          const near=2.53+1.66*this.reach,middle=3.92+3.46*this.reach
          // 0.8 m margin covers the maximum squared movement of .583
          // before the next cull. Signs select complementary coverage.
          if(Math.abs(d-hi)<near+.8){
            distribute(set,entry,mask,0,hi,near)
            distribute(set,entry,mask,1,-hi,near)
          }else if(Math.abs(d-med)<middle+.8){
            // Both sides of the second transition use the same distant
            // crown in the mirror. Draw it once without a screen door.
            if(mask&2)distribute(set,entry,2,2)
            if(mask&5){
              distribute(set,entry,mask&5,1,med,middle)
              distribute(set,entry,mask&5,2,-med,middle)
            }
          }else if(d>far-27)distribute(set,entry,mask,2,far-13.5,12)
          else distribute(set,entry,mask,d<hi?0:d<med?1:2)
        }
        for(let i=0;i<3;i++){trunks[i].end();crowns[i].end()}
      }
    }
    const {sticks,clusters}=this.bough
    sticks.begin()
    for(const set of clusters)set.begin()
    for(const f of this.food){
      const o=w.habitat.obstacles[f.source]
      end.set(f.x,f.y,f.z)
      if(end.distanceToSquared(p)>68*68)continue
      start.set(o.x,f.homeY+.516,o.z)
      axis.subVectors(end,start)
      const length=axis.length()
      if(length<.1)continue
      axis.normalize()
      xAxis.set(axis.z,0,-axis.x).normalize()
      yAxis.crossVectors(axis,xAxis)
      axis.multiplyScalar(length/3.126)
      matrix.makeBasis(xAxis,yAxis,axis).setPosition(start)
      sticks.place(f,matrix)
      const number=clamp(Math.round(4*f.amount/f.initial),0,4)
      for(let i=0;i<number;i++)clusters[i].place(f,matrix,deep)
    }
    sticks.end()
    for(const set of clusters)set.end()
  }
}
