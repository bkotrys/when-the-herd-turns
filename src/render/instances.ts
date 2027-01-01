import * as T from 'three'

const white=new T.Color(1,1,1)

export class Instances {
  mesh:T.InstancedMesh
  max:number
  constructor(parent:T.Object3D,g:T.BufferGeometry,m:T.Material,n:number,cast:boolean,depth?:T.Material){
    this.max=Math.max(1,n)
    const mesh=this.mesh=new T.InstancedMesh(g,m,this.max)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.setColorAt(0,white)
    mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false
    mesh.castShadow=cast
    mesh.receiveShadow=true
    mesh.customDepthMaterial=depth
    mesh.count=0
    parent.add(mesh)
  }
  begin(){this.mesh.count=0}
  add(transform:T.Matrix4,tint:T.Color=white){
    const mesh=this.mesh
    if(mesh.count>=this.max)return
    mesh.setMatrixAt(mesh.count,transform)
    mesh.setColorAt(mesh.count,tint)
    mesh.count++
  }
  end(){
    const m=this.mesh
    m.visible=m.count>0
    if(!m.visible)return
    const a=m.instanceMatrix,b=m.instanceColor!
    a.clearUpdateRanges()
    b.clearUpdateRanges()
    a.addUpdateRange(0,m.count*16)
    b.addUpdateRange(0,m.count*3)
    a.needsUpdate=b.needsUpdate=true
  }
}

// Instance streams are separate for the three cameras. Geometry and
// materials are shared. Some streams also carry a distance band to ease
// between adjacent levels of detail on the GPU between visibility tests.
function attributes(source:T.BufferGeometry,blend:boolean){
  if(!blend)return source
  const geometry=new T.BufferGeometry()
  geometry.setIndex(source.index)
  for(const [key,attribute] of Object.entries(source.attributes))
    if(key!=='treeBand')geometry.setAttribute(key,attribute)
  return geometry
}

class Stream extends Instances {
  private overflow?:Stream
  private band?:T.InstancedBufferAttribute
  private casters=0
  constructor(parent:T.Object3D,g:T.BufferGeometry,m:T.Material,n:number,cast:boolean,depth?:T.Material,blend=false){
    super(parent,g,m,n,cast,depth)
    this.mesh.layers.set(1)
    // The stream is already culled per view and is repopulated in world
    // coordinates. Three would otherwise keep sorting each page using the
    // centre of the first batch that happened to fill it. A common origin
    // leaves pages in creation order when two samples have equal depth.
    this.mesh.boundingSphere=new T.Sphere(new T.Vector3(),Infinity)
    if(blend){
      this.band=new T.InstancedBufferAttribute(new Float32Array(this.max*4),4).setUsage(T.DynamicDrawUsage)
      g.setAttribute('treeBand',this.band)
    }
    if(cast){
      // Three draws the depth pass before the colour pass. Keep the
      // caster list available only during that pass, including if this
      // group is outside the visible camera but stands in the sunlight.
      this.mesh.onBeforeShadow=()=>{this.mesh.count=this.casters}
      this.mesh.onAfterShadow=()=>{this.mesh.count=0}
    }
  }
  override begin(){
    super.begin()
    this.overflow?.begin()
  }
  // Capacity is the first page size, not a visibility limit. A densely
  // populated river bank can fill a page even behind the player. Recycle
  // overflow pages instead of dropping the plants at the end of the list.
  place(base:T.Matrix4,tint:T.Color,centre:number,edge:number,radius:number,vanish:number):void{
    if(this.mesh.count>=this.max){
      if(!this.overflow){
        const m=this.mesh
        const part=new Stream(m.parent!,attributes(m.geometry,!!this.band),m.material as T.Material,
          this.max,m.castShadow,m.customDepthMaterial,!!this.band)
        part.mesh.name=m.name
        part.mesh.renderOrder=m.renderOrder
        part.mesh.layers.mask=m.layers.mask
        this.overflow=part
      }
      this.overflow.place(base,tint,centre,edge,radius,vanish)
      return
    }
    this.band?.setXYZW(this.mesh.count,centre,edge,1/radius,vanish)
    super.add(base,tint)
  }
  override end(){
    super.end()
    this.overflow?.end()
    if(!this.mesh.count)return
    if(this.band){
      this.band.clearUpdateRanges()
      this.band.addUpdateRange(0,this.mesh.count*4)
      this.band.needsUpdate=true
    }
    if(this.mesh.castShadow){
      this.casters=this.mesh.count
      this.mesh.count=0
    }
  }
}

export class Batches extends Stream {
  private reflected?:Stream
  private light?:Stream
  constructor(parent:T.Object3D,g:T.BufferGeometry,m:T.Material,n:number,blend=false){
    super(parent,g,m,n,false,undefined,blend)
  }
  split(mirror:Batches|undefined,cast:boolean,depth?:T.Material,caster=this.mesh.geometry){
    const blend=!!this.mesh.geometry.getAttribute('treeBand')
    const stream=(source:T.BufferGeometry,shadow:boolean)=>{
      const geometry=attributes(source,blend)
      const batch=new Stream(this.mesh.parent!,geometry,this.mesh.material as T.Material,this.max,shadow,depth,blend)
      batch.mesh.name=this.mesh.name
      batch.mesh.renderOrder=this.mesh.renderOrder
      return batch
    }
    if(mirror){
      this.reflected=stream(mirror.mesh.geometry,false)
      this.reflected.mesh.layers.set(2)
    }
    if(cast)this.light=stream(caster,true)
  }
  override begin(){
    super.begin()
    this.light?.begin()
    this.reflected?.begin()
  }
  select(mask:number,base:T.Matrix4,tint:T.Color,centre=0,edge=0,radius=1,vanish=0){
    if(mask&1)this.place(base,tint,centre,edge,radius,vanish)
    if(mask&2)this.reflected?.place(base,tint,centre,edge,radius,vanish)
    if(mask&4)this.light?.place(base,tint,centre,edge,radius,vanish)
  }
  override end(){
    super.end()
    this.light?.end()
    this.reflected?.end()
  }
}
