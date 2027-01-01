import * as T from 'three'
import type { Sky } from './sky.ts'
import { standardSurface, surfaceHeader } from './surfaces.ts'

// One texture upload for all previously visible skeletons. A body, its eyes,
// mouth and feathers share a row because they share the same bind skeleton.
const bones=64, rows=128, stride=16*bones
const previousSkin=`
  uniform highp sampler2D oldBones;
  uniform int boneRow;
  #ifdef USE_MORPHTARGETS
    uniform float oldShapes[MORPHTARGETS_COUNT];
    uniform float oldBase;
  #endif
  vec4 pastPosition(float bone,vec4 bind){
    ivec2 uv=ivec2(int(bone)*4,boneRow);
    return texelFetch(oldBones,uv,0)*bind.x+
      texelFetch(oldBones,uv+ivec2(1,0),0)*bind.y+
      texelFetch(oldBones,uv+ivec2(2,0),0)*bind.z+
      texelFetch(oldBones,uv+ivec2(3,0),0)*bind.w;
  }
`
// Each target is fetched once, even when both poses are active. Eyelids
// and membrane camber are absolute shapes. Muscle bulges are relative.
const shapes=`
  #ifdef USE_MORPHTARGETS
    vec3 lastShape=transformed*oldBase;
    transformed*=morphTargetBaseInfluence;
    for(int i=0;i<MORPHTARGETS_COUNT;i++){
      if(morphTargetInfluences[i]!=.0||oldShapes[i]!=.0){
        vec3 p=getMorph(gl_VertexID,i,0).xyz;
        lastShape+=p*oldShapes[i];
        transformed+=p*morphTargetInfluences[i];
      }
    }
  #endif
`
const comparePose=`
  #include <skinning_vertex>
  vPreviousShift=vec3(0.);
  if(boneRow>=0){
    #ifdef SOFT_CONTACT
      #ifndef USE_MORPHTARGETS
        vec3 lastShape=position;
      #endif
      lastShape+=displacement(lastPressedAt,lastTravel);
      if(openCount>0){mat3 J;lastShape+=hollow(oldPit,oldPull,J);}
    #endif
    #if defined(USE_MORPHTARGETS) || defined(SOFT_CONTACT)
      vec4 lastBind=bindMatrix*vec4(lastShape,1.);
    #else
      vec4 lastBind=skinVertex;
    #endif
    vec4 old=pastPosition(skinIndex.x,lastBind)*skinWeight.x;
    if(skinWeight.y>.0)old+=pastPosition(skinIndex.y,lastBind)*skinWeight.y;
    if(skinWeight.z>.0)old+=pastPosition(skinIndex.z,lastBind)*skinWeight.z;
    if(skinWeight.w>.0)old+=pastPosition(skinIndex.w,lastBind)*skinWeight.w;
    // In attached bind mode the products are already in world space.
    // Motion of the root is included exactly once, even on a camera cut.
    if(old.w>.5)vPreviousShift=old.xyz-skinned.xyz;
  }
`

interface Pose {
  row:T.IUniform<number>
  index:number
  epoch:number
}

/** Individually tumbling fragments share a program, but each has its
 * own material uniforms. Only commit the pose once both views are done. */
export class RigidPiece extends T.Mesh<T.BufferGeometry,T.MeshStandardMaterial> {
  readonly previous=new T.Matrix4()
  frame=-1
}

class Deformation {
  weights:T.IUniform<Float32Array>
  base={value:1}
  mesh:T.SkinnedMesh
  constructor(mesh:T.SkinnedMesh){
    this.mesh=mesh
    this.weights={value:new Float32Array(mesh.morphTargetInfluences!.length)}
    this.save()
  }
  save(){
    const values=this.mesh.morphTargetInfluences!
    this.weights.value.set(values)
    if(this.mesh.geometry.morphTargetsRelative)return
    let remaining=1
    for(let i=0;i<values.length;i++)remaining-=values[i]
    this.base.value=remaining
  }
}

/** World displacement, separate from the camera which is reconstructed
 * from the resolved depth. This attachment is written in the geometry pass,
 * with the same depth, alpha coverage and deformation as the shaded sample. */
export class Velocity {
  private pixels=new Float32Array(stride*rows)
  private atlas=new T.DataTexture(this.pixels,4*bones,rows,T.RGBAFormat,T.FloatType)
  private poses=new WeakMap<T.Bone,Pose>()
  private shapes=new WeakMap<T.SkinnedMesh,Deformation>()
  private blends:Deformation[]=[]
  private pieces:RigidPiece[]=[]
  private hooked=new WeakSet<T.Material>()
  private active:T.Skeleton[]=[]
  private epoch=0
  private lastTime=-1
  private interval={value:0}
  private sky:Sky
  constructor(sky:Sky){
    this.sky=sky
    this.atlas.needsUpdate=true
  }
  private attach(m:T.Material,pose?:Pose,shape?:Deformation,piece?:RigidPiece){
    if(this.hooked.has(m))return
    this.hooked.add(m)
    const compile=m.onBeforeCompile
    const key=m.customProgramCacheKey()+(pose?'|pose':piece?'|piece':'|world')
    m.customProgramCacheKey=()=>key
    m.onBeforeCompile=(shader,renderer)=>{
      compile.call(m,shader,renderer)
      if(pose){
        shader.uniforms.oldBones={value:this.atlas}
        shader.uniforms.boneRow=pose.row
        if(shape){
          shader.uniforms.oldShapes=shape.weights
          shader.uniforms.oldBase=shape.base
        }
        shader.vertexShader=previousSkin+shader.vertexShader
          .replace('#include <morphtarget_vertex>',shapes)
          .replace('#include <skinning_vertex>',comparePose)
      }else if(piece){
        shader.uniforms.previousModel={value:piece.previous}
        shader.vertexShader='uniform mat4 previousModel;\n'+shader.vertexShader
          .replace('#include <project_vertex>',`
            #include <project_vertex>
            vPreviousShift=previousModel[3].w>.5
              ?((previousModel-modelMatrix)*vec4(transformed,1.)).xyz:vec3(0.);
          `)
      }
      const moving=shader.vertexShader.includes('vPreviousShift')
      const varying=moving?'varying vec3 vPreviousShift;\n':''
      if(moving){
        shader.uniforms.deltaFrame=this.interval
        shader.vertexShader='#define SURFACE_MOTION\nuniform float deltaFrame;\n'+varying+shader.vertexShader
      }
      const shift=moving?'vPreviousShift':'vec3(0.)'
      // Blended dust and spray inherit the coverage of the coloured layer.
      // Solid alpha in this attachment marks a skeleton for diagnostic reads.
      const alpha=m.transparent?'gl_FragColor.a':pose?'1.':moving?'.5':'0.'
      if(m instanceof T.MeshStandardMaterial){
        this.sky.insolation.standard(shader)
        this.sky.skylight.standard(shader)
        this.sky.penumbra.standard(shader)
        if(!m.transparent)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',standardSurface)
      }
      shader.fragmentShader=surfaceHeader+varying+'layout(location=1) out highp vec4 flowOutput;\n'+
        shader.fragmentShader.replace(/void\s+main\s*\(\s*(void)?\s*\)/,'void drawSurface()')+
        '\nvoid main(){ surfaceOutput=vec4(0.); diffuseOutput=vec4(0.); drawSurface(); flowOutput=vec4('+shift+','+alpha+'); }\n'
    }
    m.needsUpdate=true
  }
  private collect=(o:T.Object3D)=>{
    if(!(o instanceof T.Mesh))return
    if(o.castShadow&&!o.customDepthMaterial)o.customDepthMaterial=this.sky.penumbra.depth
    if(o instanceof RigidPiece){
      if(this.epoch>0){
        if(o.frame!==this.epoch-1)o.previous.elements[15]=0
        o.frame=this.epoch
        this.pieces.push(o)
      }
      this.attach(o.material,undefined,undefined,o)
      return
    }
    let pose:Pose|undefined
    let shape:Deformation|undefined
    if(o instanceof T.SkinnedMesh){
      if(o.morphTargetInfluences?.length){
        shape=this.shapes.get(o)
        if(!shape){
          shape=new Deformation(o)
          this.shapes.set(o,shape)
        }
        if(this.epoch>0)this.blends.push(shape)
      }
      const root=o.skeleton.bones[0]
      pose=this.poses.get(root)
      if(!pose){
        pose={row:{value:-1},index:-1,epoch:-1}
        this.poses.set(root,pose)
      }
      if(this.epoch>0&&pose.epoch!==this.epoch){
        pose.row.value=pose.epoch===this.epoch-1?pose.index:-1
        pose.epoch=this.epoch
        pose.index=-1
        if(this.active.length<rows&&o.skeleton.bones.length<=bones){
          pose.index=this.active.length
          this.active.push(o.skeleton)
        }
      }
    }
    if(Array.isArray(o.material))for(const m of o.material)this.attach(m,pose,shape)
    else this.attach(o.material,pose,shape)
  }
  prepare(scene:T.Scene){
    // Include hidden species, egg shells and nesting material before asking
    // the renderer to precompile. Their first appearance may be in the river.
    scene.traverse(this.collect)
  }
  begin(scene:T.Scene,time:number){
    const dt=time-this.lastTime
    this.interval.value=dt>0&&dt<=.11?dt:0
    this.lastTime=time
    this.epoch++
    this.active.length=0
    this.blends.length=0
    this.pieces.length=0
    scene.traverseVisible(this.collect)
  }
  end(){
    for(const piece of this.pieces)piece.previous.copy(piece.matrixWorld)
    for(const shape of this.blends)shape.save()
    for(let i=0;i<this.active.length;i++){
      const s=this.active[i]
      if(s.boneMatrices)this.pixels.set(s.boneMatrices.subarray(0,s.bones.length*16),stride*i)
      else this.pixels.fill(0,stride*i,stride*(i+1))
    }
    this.atlas.needsUpdate=true
  }
}
