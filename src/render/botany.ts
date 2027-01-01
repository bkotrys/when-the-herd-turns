import {plantUV,type Panel} from './understorey-maps.ts'
import * as T from 'three'
import { clamp, mix, TAU } from '../math.ts'

export type Vec=T.Vector3
export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
export const at=(a:Vec,b:Vec,t:number)=>a.clone().lerp(b,t)
export const polar=(angle:number,length:number,y=0)=>V(Math.sin(angle)*length,y,Math.cos(angle)*length)
export function pigment(light:number,r=1,g=1,b=1){return V(light*r,light*g,light*b)}
export type Tier=0|1|2
export type Organ={wood:T.BufferGeometry;green:T.BufferGeometry}
export function atlasTile(slot:number,u:number,v:number){
  const cell=slot===9?6:slot
  const x=cell===6?(slot===9?.502:.006)+.489*u:cell===7?.208+.19*u:.006+.988*u
  return [(cell%3+x)/3,1-(Math.floor(cell/3)+.994-v*.988)/3]
}

const Y=V(0,1,0),Z=V(0,0,1)
const centre=V(),normal=V(),axis=V(),tangent=V(),offset=V()

export class Branches {
  positions:number[]=[]
  normals:number[]=[]
  texcoords:number[]=[]
  colours:number[]=[]
  motion:number[]=[]
  arms:number[]=[]
  indices:number[]=[]
  point(p:Vec,n:Vec,u:number,v:number,c:Vec,lift:number,bend:number,joint=p){
    this.positions.push(p.x,p.y,p.z)
    this.normals.push(n.x,n.y,n.z)
    this.texcoords.push(u,v)
    this.colours.push(c.x,c.y,c.z)
    this.motion.push(lift,bend)
    this.arms.push(p.x-joint.x,p.y-joint.y,p.z-joint.z)
  }
  /** Parallel transport the bark frame so a curved limb never rolls its UVs.
   * Flaring ridges break the cross-section into uneven buttresses at the foot. */
  limb(path:Vec[],radii:number[],sides:number,colour:Vec,stiffness=.00041,flutes=0,rough=1){
    const from=this.positions.length/3,rows=path.length
    const front=V(),across=V(),around=V(),n=V(),pos=V(),tone=V()
    const base=path[0],phase=.43*base.x+2*base.y+.68*base.z
    let along=0
    // A buttress starts in the trunk, then swells considerably. Fit
    // the grain to the exposed span, not the narrow attachment inside.
    const circumference=Math.max(...radii)*TAU*.69
    const repeat=circumference<.72?Math.max(.061,circumference):Math.round(circumference)
    for(let i=0;i<rows;i++){
      const p=path[i],r=radii[i]
      const prev=Math.max(0,i-1),next=Math.min(rows-1,i+1)
      front.subVectors(path[next],path[prev])
      // The surface normal of a narrowing branch leans towards its tip.
      // Include the change in radius in the normal and the tangent frame.
      const taper=clamp((radii[prev]-radii[next])/Math.max(.001,front.length()),-.76,.93)
      front.normalize()
      if(!i)across.crossVectors(front,Math.abs(front.z)<.88?Z:Y).normalize()
      else{
        across.addScaledVector(front,-across.dot(front)).normalize()
        along+=p.distanceTo(path[i-1])
      }
      around.crossVectors(front,across)
      const foot=flutes*clamp(1-p.y*.31)
      const root=1-Math.max(.0,Math.min(1,p.y/1.97))
      const uvY=.481*along+phase
      for(let j=0;j<=sides;j++){
        const a=j*TAU/sides
        const flare=Math.pow(.5+.5*Math.sin(5*a+phase+.181*Math.sin(.63*p.y)),3)
        const knurl=1+foot*flare+rough*(.054*Math.sin(a*7+phase+.78*p.y)+.034*Math.cos(a*4-.63*p.y))
        const x=Math.cos(a),y=Math.sin(a)
        n.copy(across).multiplyScalar(x).addScaledVector(around,y)
        pos.copy(p).addScaledVector(n,Math.max(.0008,r*knurl))
        const slope=foot*1.63*Math.cos(5*a+phase+.181*Math.sin(.63*p.y))*Math.sqrt(flare)
        n.addScaledVector(across,y*slope).addScaledVector(around,-x*slope)
        n.addScaledVector(front,taper+.42*foot*flare).normalize()
        tone.copy(colour).multiplyScalar((1-root*.361)*(.941+.073*Math.cos(a*9+phase)+.083*(knurl-1)))
        this.point(pos,n,phase+j/sides*repeat,uvY,tone,stiffness*Math.max(0,p.y)**2,0)
        if(i&&j){
          const k=from+i*(sides+1)+j,l=k-sides-1
          this.indices.push(l-1,l,k-1,k-1,l,k)
        }
      }
    }
  }

  /** Keep a unique tangent direction all around an opaque stem. */
  stalk(panel:Panel,path:Vec[],radii:number[],sides:number,colour:Vec,stiffness:number,flutes=0){
    let k=this.texcoords.length
    this.limb(path,radii,sides,colour,stiffness,flutes)
    for(let i=0;i<path.length;i++)for(let j=0;j<=sides;j++){
      const uv=plantUV(panel,j/sides,i/(path.length-1))
      this.texcoords[k++]=uv[0]
      this.texcoords[k++]=uv[1]
    }
  }

  /** A curved, folded support for many small pinnae. The cross-section, roll,
   * sag and tip flutter are independent so the underside catches the light. */
  frond(slot:number,base:Vec,tip:Vec,width:number,arch:number,roll:number,tint:Vec,
      cuts=3,rib=.136,twist=.26,stiffness=.00041,flex=.059,flip=false){
    const from=this.positions.length/3
    axis.subVectors(tip,base)
    const length=axis.length()
    if(length<.0001)return
    axis.multiplyScalar(1/length)
    const side=V().crossVectors(axis,Math.abs(axis.y)>.992?Z:Y).normalize()
    const across=V(),c=V()
    const steps=cuts>1&&Math.abs(rib)>.002?2:1
    for(let j=0;j<=cuts;j++){
      const v=j/cuts
      centre.lerpVectors(base,tip,v)
      centre.y+=Math.sin(Math.PI*v)*arch
      tangent.copy(axis)
      tangent.y+=Math.PI*Math.cos(v*Math.PI)*arch/length
      tangent.normalize()
      across.copy(side).applyAxisAngle(tangent,roll+twist*v)
      const lift=stiffness*Math.max(0,base.y)**2
      for(let i=0;i<=steps;i++){
        const s=i/steps,t=s-.5
        normal.crossVectors(across,tangent).normalize()
        offset.copy(centre).addScaledVector(across,t*width)
        const fold=rib*(.55+.45*Math.sin(v*Math.PI))
        if(steps>1)offset.addScaledVector(normal,-Math.abs(t)*width*fold)
        normal.addScaledVector(across,2.64*t*fold).normalize()
        const [u0,v0]=atlasTile(slot,flip?1-s:s,v)
        c.copy(tint).multiplyScalar(.628+.372*Math.sqrt(v)+.051*s)
        this.point(offset,normal,u0,v0,c,lift,flex*v,base)
        if(i>0&&j>0){
          const k=from+j*(steps+1)+i,l=k-steps-1
          this.indices.push(l-1,l,k-1,k-1,l,k)
        }
      }
    }
  }
  build(){
    const g=new T.BufferGeometry()
    const set=(name:string,arr:number[],size:number)=>g.setAttribute(name,new T.Float32BufferAttribute(arr,size))
    set('position',this.positions,3)
    set('normal',this.normals,3)
    set('uv',this.texcoords,2)
    set('color',this.colours,3)
    set('flex',this.motion,2)
    set('bladeArm',this.arms,3)
    g.setIndex(this.indices)
    if(this.indices.length)g.computeBoundingSphere()
    return g
  }
}

/** Fixed sample positions keep the exact architecture of the parent bough
 * at every distance. Only the finer growth thins as it recedes. */
export function curved(p:Vec,q:Vec,n:number,r:number,end:number,sag:number,wave:number){
  const chain:Vec[]=[],radii:number[]=[]
  for(let i=0;i<=n;i++){
    const t=i/n,s=Math.sin(Math.PI*t)
    const pt=at(p,q,t)
    pt.x+=Math.cos(pt.y+t*2.7)*s*wave
    pt.z+=Math.sin(pt.x+t*4.3)*s*wave
    pt.y+=s*sag
    chain.push(pt)
    radii.push(mix(r,end,t))
  }
  return {chain,radii}
}
