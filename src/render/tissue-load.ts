import * as T from 'three'
import {lossVertex,TissueLoss} from './tissue-loss.ts'
import {smooth} from '../math.ts'
import type {Animal,Wound} from '../sim/animal.ts'
import type {Anchor} from './impact.ts'

// Compact radial displacement in bind space. A cubic falloff goes to zero
// with two continuous derivatives where it meets the undisturbed skin.
const prelude=lossVertex+`
  #define SOFT_CONTACT
  uniform vec4 pressedAt;
  uniform vec3 travel;
  #ifdef SURFACE_MOTION
    uniform vec4 lastPressedAt;
    uniform vec3 lastTravel;
  #endif
  float pressureFalloff(vec4 pivot) {
    vec3 d=position-pivot.xyz;
    return max(0.,1.-dot(d,d)*pivot.w);
  }
  vec3 displacement(vec4 pivot,vec3 move) {
    if(pivot.w==0.)return vec3(0.);
    float f=pressureFalloff(pivot);
    return move*(f*f*f);
  }
`
const normal=`
  vec3 lost=vec3(0.);
  if(openCount>0){
    mat3 J;
    lost=hollow(pit,pull,J);
    J+=mat3(1.);
    mat3 cofactor=mat3(cross(J[1],J[2]),cross(J[2],J[0]),cross(J[0],J[1]));
    objectNormal=cofactor*objectNormal;
    #ifdef USE_TANGENT
      objectTangent=J*objectTangent;
    #endif
  }
  if(pressedAt.w>0.){
    float f=pressureFalloff(pressedAt);
    vec3 gradient=-6.*pressedAt.w*(position-pressedAt.xyz)*(f*f);
    // Inverse transpose of I + travel * gradient^T. The displacement
    // limit keeps the determinant positive even under maximum tension.
    objectNormal-=gradient*(dot(travel,objectNormal)/(1.+dot(travel,gradient)));
    #ifdef USE_TANGENT
      objectTangent+=travel*dot(gradient,objectTangent);
    #endif
  }
  #include <skinnormal_vertex>
`

const offset=new T.Vector3()

/** Temporary deformation of living tissue on impact, independent of the
 * slower movement of the rib cage. The painted mark, shadows, jaw solver
 * and previous-frame velocity all use the same local displacement. */
export class TissueLoad {
  loss=new TissueLoss()
  pivot=new T.Vector4(0,0,0,0)
  displacement=new T.Vector3()
  lastPivot=new T.Vector4(0,0,0,0)
  lastTravel=new T.Vector3()
  depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  constructor(){
    this.depth.customProgramCacheKey=()=>'pressure'
    this.depth.onBeforeCompile=shader=>this.patch(shader,true)
  }
  apply(mesh:T.SkinnedMesh){
    this.loss.bind(mesh)
    const pressure=this
    mesh.customDepthMaterial=this.depth
    mesh.applyBoneTransform=function(index,out){
      if(pressure.pivot.w||pressure.loss.count.value){
        const p=mesh.geometry.attributes.position
        const x=p.getX(index),y=p.getY(index),z=p.getZ(index)
        pressure.loss.deform(mesh,index,out,x,y,z)
        out.addScaledVector(pressure.displacement,pressure.weight(x,y,z))
      }
      return T.SkinnedMesh.prototype.applyBoneTransform.call(mesh,index,out)
    }
  }
  weight(x:number,y:number,z:number){
    const p=this.pivot
    if(!p.w)return 0
    const f=Math.max(0,1-p.w*((p.x-x)**2+(p.y-y)**2+(p.z-z)**2))
    return f*f*f
  }
  patch(shader:T.WebGLProgramParametersWithUniforms,depth=false){
    this.loss.apply(shader,depth)
    shader.uniforms.pressedAt={value:this.pivot}
    shader.uniforms.travel={value:this.displacement}
    if(!depth){
      shader.uniforms.lastPressedAt={value:this.lastPivot}
      shader.uniforms.lastTravel={value:this.lastTravel}
      shader.vertexShader=shader.vertexShader.replace('#include <skinnormal_vertex>',normal)
    }
    shader.vertexShader=prelude+shader.vertexShader.replace('#include <skinning_vertex>',`
      ${depth?'vec3 lost=vec3(0.);if(openCount>0){mat3 J;lost=hollow(pit,pull,J);}':''}
      transformed+=displacement(pressedAt,travel)+lost;
      #include <skinning_vertex>
    `)
  }
  remember(){
    this.loss.remember()
    this.lastPivot.copy(this.pivot)
    this.lastTravel.copy(this.displacement)
  }
  clear(){
    this.pivot.w=0
    this.displacement.setScalar(0)
  }
  // The head braces against the hide, then lifts a fold between the
  // teeth. A short recoil follows each release of the lower mandible.
  feed(anchor:Anchor,radius:number,phase:number,clench:number){
    if(anchor.mesh?.name!=='Body'||this.pivot.w||radius<=0)return
    const press=smooth(.318,.402,phase)*(1-smooth(.414,.509,phase))
    const draw=smooth(.405,.532,phase)*(1-smooth(.647,.763,phase))
    const fold=draw*(.233+.767*clench)
    if(press+fold<.001)return
    const {center,normal,down}=anchor
    this.displacement.copy(normal).multiplyScalar(-.123*press+.132*fold)
      .addScaledVector(down,-.09*fold).clampLength(0,.177).multiplyScalar(radius)
    this.pivot.set(center.x,center.y,center.z,1/(radius*radius))
  }
  update(a:Animal,cut:Wound,anchor:Anchor,age:number){
    const {center,normal}=anchor
    // A hard frill or spike gives through its joint, not through its surface.
    if(anchor.mesh?.name!=='Body'||a.kind==='anky')return
    const load=cut.type==='bite'?Math.hypot(a.strainX,a.strainZ):0
    if(age>.42&&load<.001)return
    const radius=Math.min(.793*a.species.radius,cut.radius*.864)
    const press=smooth(0,.067,age)*(1-smooth(.067,.181,age))
    const rebound=smooth(.109,.192,age)*(1-smooth(.192,.413,age))
    const thud=(-.147*press+.036*rebound)*cut.severity
    const pull=load*smooth(.063,.21,age)
    offset.set(a.strainX,0,a.strainZ)
    this.displacement.copy(normal).multiplyScalar(thud+.171*pull)
      .addScaledVector(offset,cut.type==='bite'?.111:0)
      .addScaledVector(anchor.down,.048*pull)
      .clampLength(0,.208).multiplyScalar(radius)
    if(this.displacement.lengthSq()<1e-8)return
    this.pivot.set(center.x,center.y,center.z,1/(radius*radius))
  }
}
