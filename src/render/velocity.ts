import * as T from 'three'
import { standardSurface, surfaceHeader } from './surfaces.ts'

// One texture upload for all previously visible skeletons. A body, its eyes,
// mouth and feathers share a row because they share the same bind skeleton.
const bones=64, rows=128, stride=16*bones
const previousSkin=`
  uniform highp sampler2D oldBones;
  uniform int boneRow;
  vec4 pastPosition(float bone,vec4 bind){
    ivec2 uv=ivec2(int(bone)*4,boneRow);
    return texelFetch(oldBones,uv,0)*bind.x+
      texelFetch(oldBones,uv+ivec2(1,0),0)*bind.y+
      texelFetch(oldBones,uv+ivec2(2,0),0)*bind.z+
      texelFetch(oldBones,uv+ivec2(3,0),0)*bind.w;
  }
`
const comparePose=`
  #include <skinning_vertex>
  vPreviousShift=vec3(0.);
  if(boneRow>=0){
    vec4 old=pastPosition(skinIndex.x,skinVertex)*skinWeight.x;
    if(skinWeight.y>.0)old+=pastPosition(skinIndex.y,skinVertex)*skinWeight.y;
    if(skinWeight.z>.0)old+=pastPosition(skinIndex.z,skinVertex)*skinWeight.z;
    if(skinWeight.w>.0)old+=pastPosition(skinIndex.w,skinVertex)*skinWeight.w;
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

/** World displacement, separate from the camera which is reconstructed
 * from the resolved depth. This attachment is written in the geometry pass,
 * with the same depth, alpha coverage and deformation as the shaded sample. */
export class Velocity {
  private pixels=new Float32Array(stride*rows)
  private atlas=new T.DataTexture(this.pixels,4*bones,rows,T.RGBAFormat,T.FloatType)
  private poses=new WeakMap<T.Bone,Pose>()
  private hooked=new WeakSet<T.Material>()
  private active:T.Skeleton[]=[]
  private epoch=0
  private lastTime=-1
  private interval={value:0}
  constructor(){
    this.atlas.needsUpdate=true
  }
  private attach(m:T.Material,pose?:Pose){
    if(this.hooked.has(m))return
    this.hooked.add(m)
    const compile=m.onBeforeCompile
    const key=m.customProgramCacheKey()+(pose?'|pose':'|world')
    m.customProgramCacheKey=()=>key
    m.onBeforeCompile=(shader,renderer)=>{
      compile.call(m,shader,renderer)
      if(pose){
        shader.uniforms.oldBones={value:this.atlas}
        shader.uniforms.boneRow=pose.row
        shader.vertexShader=previousSkin+shader.vertexShader.replace('#include <skinning_vertex>',comparePose)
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
      if(m instanceof T.MeshStandardMaterial&&!m.transparent){
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',standardSurface)
      }
      shader.fragmentShader=surfaceHeader+varying+'layout(location=1) out highp vec4 flowOutput;\n'+
        shader.fragmentShader.replace(/void\s+main\s*\(\s*(void)?\s*\)/,'void drawSurface()')+
        '\nvoid main(){ surfaceOutput=vec4(0.); drawSurface(); flowOutput=vec4('+shift+','+alpha+'); }\n'
    }
    m.needsUpdate=true
  }
  private collect=(o:T.Object3D)=>{
    if(!(o instanceof T.Mesh))return
    let pose:Pose|undefined
    if(o instanceof T.SkinnedMesh){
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
    if(Array.isArray(o.material))for(const m of o.material)this.attach(m,pose)
    else this.attach(o.material,pose)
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
    scene.traverseVisible(this.collect)
  }
  end(){
    for(let i=0;i<this.active.length;i++){
      const s=this.active[i]
      if(s.boneMatrices)this.pixels.set(s.boneMatrices.subarray(0,s.bones.length*16),stride*i)
      else this.pixels.fill(0,stride*i,stride*(i+1))
    }
    this.atlas.needsUpdate=true
  }
}
