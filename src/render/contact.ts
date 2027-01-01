import * as T from 'three'
import {clamp,smooth} from '../math.ts'
import {surface} from '../terrain.ts'
import type {World} from '../sim/world.ts'
import type {Rig} from './pose.ts'
import {atWater} from './wading.ts'
import {pass} from './fullscreen.ts'
import {shoals,tideWidth,tideHeight} from './tidelands.ts'

const limit=420,resolution=1024,metres=48,grid=metres/resolution
const waves=768,atlasWidth=resolution+waves
export const waveRegion={start:resolution,size:waves}
const vertexShader=`
  attribute vec4 bounds;
  attribute vec4 weights;
  uniform vec3 contactArea;
  varying vec2 offset;
  varying vec3 effect;
  void main(){
    float s=sin(weights.x),c=cos(weights.x);
    vec2 shift=mat2(c,-s,s,c)*(position.xy*bounds.zw);
    gl_Position=vec4((bounds.xy+shift-contactArea.xy)*contactArea.z*2.,0.,1.);
    offset=position.xy;
    effect=weights.yzw;
  }
`
const fragmentShader=`
  varying vec2 offset;
  varying vec3 effect;
  void main(){
    float d2=dot(offset,offset);
    float envelope=1.-smoothstep(.48,1.,d2);
    // Ambient occlusion on land. The second and third channels describe
    // displaced water and a thin, broken collar around the shank.
    float soft=exp(-4.3*d2)*envelope;
    float rim=exp(-94.*pow(abs(d2-.204),2.))*envelope;
    gl_FragColor=vec4(soft*effect.x,soft*effect.y,rim*effect.z,1.);
  }
`
export const contactSource=`
  uniform vec3 contactArea;
  uniform sampler2D contactField;
  vec3 contactAt(vec2 pos){
    vec2 uv=(pos-contactArea.xy)*contactArea.z;
    float edge=max(abs(uv.x),abs(uv.y));
    if(edge>=.5)return vec3(.0);
    vec2 sampleUV=clamp(uv+.5,vec2(.5/${resolution}.),vec2(1.-.5/${resolution}.));
    sampleUV.x*=${resolution}./${atlasWidth}.;
    vec3 contribution=min(vec3(1.),texture2D(contactField,sampleUV).rgb);
    return contribution*(1.-smoothstep(.385,.5,edge));
  }
`

export const shoalSource=shoals(resolution,waves)
export const wakeSource=`
  uniform vec3 field;
  vec4 disturbance(vec2 p){
    vec2 uv=(p-field.xy)*field.z;
    float edge=max(abs(uv.x),abs(uv.y));
    if(edge>=.5)return vec4(.0);
    vec2 texels=clamp((uv+.5)*${waves}.,vec2(.5),vec2(${waves}.-.5));
    vec2 sampleUV=(texels+vec2(${resolution}.,.0))/vec2(${atlasWidth}.,${resolution}.);
    return texture2D(contactField,sampleUV)*(1.-smoothstep(.415,.5,edge));
  }
`

const pad=new T.Vector3(),center=new T.Vector3()
const stream=()=>new T.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(T.DynamicDrawUsage)

/** A single short-range map shared by the bank and the river. Build it
 * after IK, including frames where the player stands still and no new
 * footprint event is emitted. Snap the frame to the texel grid. */
export class ContactField {
  private area=new T.Vector3(0,0,1/metres)
  // A single signed attachment keeps both grids at their native density
  // and leaves one sampler for blocker distances in the river shader.
  atlas=new T.WebGLRenderTarget(atlasWidth,resolution,{depthBuffer:false,type:T.HalfFloatType})
  uniforms={contactArea:{value:this.area},contactField:{value:this.atlas.texture}}
  // Feet and wakes occupy two squares. Copy the static coast once into
  // the unused corner. All three rectangles have independent scissor
  // windows, and the river stays within sixteen sampled textures.
  readonly coast=pass(`
    uniform sampler2D map;
    void main(){gl_FragColor=texture2D(map,screen);}
  `,{map:{value:null}})
  private stamped=false
  async tidelands(){
    const image=await new T.ImageBitmapLoader().setOptions({
      imageOrientation:'none',colorSpaceConversion:'none',premultiplyAlpha:'none'
    }).loadAsync('/valley/foam.webp')
    if(image.width!==tideWidth||image.height!==tideHeight)throw Error('Incorrect surf field size')
    const map=new T.Texture(image)
    map.name='Shore distances and foam'
    map.flipY=map.generateMipmaps=false
    map.minFilter=map.magFilter=T.NearestFilter
    map.needsUpdate=true
    this.coast.material.uniforms.map.value=map
    this.invalidate()
  }
  invalidate(){this.stamped=false}
  private bounds=stream()
  private weights=stream()
  private count=0
  readonly mesh:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
  constructor(){
    this.atlas.scissorTest=true
    const g=new T.InstancedBufferGeometry()
    const plane=new T.PlaneGeometry(2,2)
    g.setAttribute('position',plane.getAttribute('position'))
    g.setIndex(plane.getIndex())
    g.setAttribute('bounds',this.bounds)
    g.setAttribute('weights',this.weights)
    const m=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:{contactArea:this.uniforms.contactArea},
      depthTest:false,depthWrite:false,transparent:true,blending:T.CustomBlending,
      blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor})
    this.mesh=new T.Mesh(g,m)
    this.mesh.frustumCulled=false
  }

  private mark(x:number,z:number,yaw:number,rx:number,rz:number,ground:number,water:number,foam:number){
    if(this.count>=limit)return
    this.bounds.setXYZW(this.count,x,z,rx,rz)
    this.weights.setXYZW(this.count++,yaw,ground,water,foam)
  }

  render(r:T.WebGLRenderer,c:T.PerspectiveCamera,rigs:Rig[],w:World){
    const p=c.position
    c.getWorldDirection(center)
    this.area.x=Math.round((p.x+center.x*10)/grid)*grid
    this.area.y=Math.round((p.z+center.z*10)/grid)*grid
    this.count=0
    for(const rig of rigs){
      const a=rig.animal
      if(!rig.root.visible||a.air||Math.max(Math.abs(a.x-this.area.x),Math.abs(a.z-this.area.y))>31)continue
      const clearance=a.y-rig.feet.elevation(a.x,a.z)
      const torso=(1-smooth(.03,a.radius*2.7,clearance+a.spring))
      const dead=a.alive?0:smooth(.11,.76,a.progress)
      const width=a.radius
      this.mark(a.x,a.z,a.yaw,width*2.77,width*4.77,(.24+dead*.53)*torso,.21*torso,.0)
      if(!a.alive||a.falling)continue
      // Centre and breadth of the pad relative to the ankle, measured on
      // the bind meshes. Theropod claws extend well ahead of the pivot.
      for(const leg of rig.feet.legs){
        pad.setFromMatrixPosition(leg.foot.matrixWorld)
        const length=leg.extent
        const small=a.kind==='ptera'||a.kind==='raptor'
        const toes=small||a.kind==='rex'||a.kind==='spino'||a.kind==='para'&&!leg.forward
        const offset=length*(small?.328:toes?.254:.062)
        const breadth=length*(small?.44:toes?.58:1.04)
        const yaw=leg.planted?leg.yaw:a.yaw
        const floor=rig.feet.elevation(pad.x,pad.z)
        const height=pad.y-leg.sole
        const gap=Math.max(0,height-floor)
        const reach=1-smooth(.0,length*.68,gap)
        const contact=reach/(1+gap*5.4)
        if(contact>.003){
          this.mark(pad.x+Math.sin(yaw)*offset,pad.z+Math.cos(yaw)*offset,yaw,
            breadth*1.04+.72*gap,length*1.08+gap,.84*contact,0,0)
        }

        const level=surface(pad.x,pad.z,w.time,w.weather.flood)
        const submerged=smooth(-.04,.063,level-height)*smooth(.0,.11,level-floor)
        if(submerged<.001)continue
        atWater(leg,level,pad)
        const strength=clamp(.24+.27*a.motion+.28*w.weather.flood)
        const radius=Math.max(.086,breadth*.888)
        this.mark(pad.x,pad.z,yaw,radius,radius*1.13,0,.91*submerged,strength*submerged)
      }
    }
    this.bounds.needsUpdate=this.weights.needsUpdate=true
    this.mesh.geometry.instanceCount=this.count
    this.draw(r,c,this.mesh,0,resolution)
  }
  drawWakes(r:T.WebGLRenderer,c:T.Camera,quads:T.Mesh){
    if(!this.stamped&&this.coast.material.uniforms.map.value){
      const target=this.atlas
      target.viewport.set(resolution,waves,tideWidth,tideHeight)
      target.scissor.copy(target.viewport)
      r.setRenderTarget(target)
      r.render(this.coast,c)
      this.stamped=true
    }
    this.draw(r,c,quads,resolution,waves)
  }
  private draw(r:T.WebGLRenderer,c:T.Camera,mesh:T.Mesh,x:number,size:number){
    const target=this.atlas
    target.viewport.set(x,0,size,size)
    target.scissor.copy(target.viewport)
    r.setClearColor(0,0)
    r.setRenderTarget(target)
    r.render(mesh,c)
  }
}
