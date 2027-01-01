import * as T from 'three'
import {size,type Patch} from './landform.ts'
import {offshoreLift} from '../swell.ts'
import {fallsX} from '../terrain.ts'

// Each four-metre square contains complete groups of terrain triangles,
// even as their fine vertices move onto the edges of the next level.
// Its lowest vertex bounds the top surface for the whole transition.
const cell=4,edge=size/cell,nx=16*edge,nz=14*edge
const halfX=nx*cell/2,halfZ=nz*cell/2
const tileOrigin=(x:number,z:number)=>(x+halfX)/cell+(z+halfZ)/cell*nx

/** A conservative test for the full, second view of the valley. Only
 * skip the reflection when every possible piece of water is either
 * outside the lens or hidden by a continuous strip of high ground. */
export class Shoreline {
  private floor=new Float32Array(nx*nz).fill(-Infinity)
  private tiles=new Map<number,{x:number;z:number;low:number}>()
  private view=new T.Frustum()
  private matrix=new T.Matrix4()
  private eye=new T.Vector3()
  private box=new T.Box3()
  private margin=0
  private witness=-1

  set(x:number,z:number,n:number,bed:Pick<Patch,'pos'>){
    const first=tileOrigin(x,z)
    const span=n/edge
    let low=Infinity
    for(let v=0;v<edge;v++)for(let u=0;u<edge;u++){
      let h=Infinity
      for(let j=0;j<=span;j++){
        const a=((v*span+j)*(n+1)+u*span)*3+1
        for(let i=0;i<=span;i++)h=Math.min(h,bed.pos[a+i*3])
      }
      this.floor[first+v*nx+u]=h
      low=Math.min(low,h)
    }
    const tile=this.tiles.get(first)
    if(tile)tile.low=low
    else this.tiles.set(first,{x,z,low})
  }

  private inside(x:number,z:number,width:number,top:number){
    const p=this.eye
    const pad=.062+this.margin*(Math.abs(x-p.x)+Math.abs(z-p.z)+width+Math.abs(p.y-top))
    const trough=x+width>=128?offshoreLift:.273
    this.box.min.set(x-pad,-trough-pad,z-pad)
    this.box.max.set(x+width+pad,top+pad,z+width+pad)
    return this.view.intersectsBox(this.box)
  }

  private hidden(x:number,z:number,top:number){
    // At a fraction t of the way from the eye to a cell, every
    // possible ray lies in the same contracted rectangular section.
    // Finding even one solid section suffices. A missed one just means
    // that we draw the mirror. Include a depth-sample margin for MSAA.
    const {x:ox,y:oy,z:oz}=this.eye
    const dx=x-ox,dz=z-oz
    const d=Math.sqrt((dx+2)**2+(dz+2)**2)
    const steps=Math.min(36,Math.floor(d/4))
    const heights=this.floor
    for(let i=1;i<steps;i++){
      const t=i/steps
      const pad=.092+this.margin*t*d
      const limit=oy+(top-oy)*t+pad
      const u=ox+dx*t+halfX,v=oz+dz*t+halfZ
      const a=Math.floor((u-pad)/cell),b=Math.floor((v-pad)/cell)
      const right=Math.floor((u+pad)/cell+t),last=Math.floor((v+pad)/cell+t)
      if(a<0||b<0||right>=nx||last>=nz||heights[a+b*nx]<=limit)continue
      let solid=true
      for(let j=b;j<=last&&solid;j++)for(let k=a;k<=right;k++){
        if(heights[k+j*nx]<=limit){solid=false;break}
      }
      if(solid)return true
    }
    return false
  }

  needed(c:T.PerspectiveCamera,flood:number,wake:number,pixels:number){
    const p=this.eye.copy(c.position)
    // The upper pool has its own plane. Near the surface, and when
    // looking out of the water, keep the full underwater reflection.
    const high=flood+offshoreLift+wake
    if(p.x<fallsX||p.x>halfX-1||Math.abs(p.z)>halfZ-1||p.y<high+.84)return true
    if(pixels<240||this.tiles.size*edge*edge!==nx*nz)return true
    c.updateWorldMatrix(true,false)
    this.view.setFromProjectionMatrix(this.matrix.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse))
    this.margin=Math.max(.0023,2.4*Math.tan(c.fov*Math.PI/360)/Math.max(1,pixels))
    // At the ford the previous frame usually has an open sightline.
    // Re-test that square first. A rejection still scans the entire rim.
    if(this.witness>=0){
      const x=(this.witness%nx)*cell-halfX
      const z=Math.floor(this.witness/nx)*cell-halfZ
      if(this.possible(x,z,flood,wake))return true
      this.witness=-1
    }
    for(const {x,z,low} of this.tiles.values()){
      if(x+size<fallsX)continue
      // Water outside this grid can only appear behind its boundary.
      // Test a column up to eye height at every possible exit.
      const border=x+size===halfX||z===-halfZ||z+size===halfZ
      const far=Math.abs(x-p.x)+Math.abs(z-p.z)+2*size
      const top=border?p.y:high+this.margin*far
      if(low>top||!this.inside(x,z,size,top))continue
      const first=tileOrigin(x,z)
      for(let j=0;j<edge;j++)for(let i=0;i<edge;i++){
        const u=x+i*cell,v=z+j*cell
        const k=first+j*nx+i
        if(u+cell<fallsX||this.floor[k]>top||!this.possible(u,v,flood,wake))continue
        this.witness=k
        return true
      }
    }
    return false
  }
  private possible(u:number,v:number,flood:number,wake:number){
    const p=this.eye
    const exit=u+cell===halfX||v===-halfZ||v+cell===halfZ
    // Between the falls and the coast the swell is at most 5.6 cm.
    // Leave over 50 m for interpolation on the widest sheet triangles
    // that straddle those transitions. Only the near sheet has wakes.
    const dx=Math.abs(u+2-p.x),dz=Math.abs(v+2-p.z)
    const peak=u>=128?offshoreLift:u< -144?.273:.068
    const rise=dx<42&&dz<42?wake:0
    const pad=this.margin*.5*(dx+dz+cell)
    const h=exit?p.y:flood+peak+rise+pad
    return this.floor[tileOrigin(u,v)]<=h&&this.inside(u,v,cell,h)&&!this.hidden(u,v,h)
  }
}
