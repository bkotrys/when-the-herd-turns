import * as T from 'three'
import { clamp } from '../math.ts'
import { ground } from '../terrain.ts'
import type { Forest } from './stands.ts'
import type { Leaves } from './leaves.ts'

const shadowAtlas=()=>{
  const n=2048
  const depth=new T.DepthTexture(2*n,n,T.UnsignedIntType)
  depth.compareFunction=T.LessEqualCompare
  depth.magFilter=depth.minFilter=T.LinearFilter
  const target=new T.WebGLRenderTarget(2*n,n,{depthTexture:depth})
  target.scissorTest=true
  return target
}
export const rangeShader=`
  uniform highp sampler2DShadow horizonDepth;
  uniform vec2 horizonPages;
  uniform mat4 firstHorizon;
  uniform mat4 secondHorizon;
  uniform float horizonBlend;
  float distantExposure(float page,vec3 spot){
    vec2 margin=min(spot.xy,1.-spot.xy);
    float edge=min(margin.x,margin.y);
    if(edge<=.0||spot.z>1.||spot.z<.0)return .791;
    // Keep comparison taps and their bilinear footprints on one page.
    spot.x=(clamp(spot.x,.002,.998)+page)*.5;
    float s=texture(horizonDepth,spot);
    s+=texture(horizonDepth,spot+vec3(.000295,.00026,.0));
    s+=texture(horizonDepth,spot+vec3(-.000162,.00062,.0));
    s+=texture(horizonDepth,spot+vec3(-.0001315,-.000543,.0));
    return mix(.791,.272+.182*s,smoothstep(.0,.113,edge));
  }
  float beyondLight(vec3 world){
    vec4 p=vec4(world+vec3(0.,.179,0.),1.);
    float a=distantExposure(horizonPages.x,(firstHorizon*p).xyz);
    float b=distantExposure(horizonPages.y,(secondHorizon*p).xyz);
    return mix(a,b,horizonBlend);
  }
`
const identity=new T.Matrix4().set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1)
const centre=new T.Vector3(),forward=new T.Vector3(),ray=new T.Vector3()

/** A pair of wide, staggered light views. Each uses an inexpensive
 * self-contained representation of the ridge and canopy. Only one map
 * updates per interval. Blend between them as the sun and clouds move. */
export class Range {
  atlas=shadowAtlas()
  scene=new T.Scene()
  camera=new T.OrthographicCamera(-191,191,191,-191,3,736)
  last=-1
  next=0
  ready=false
  centre=new T.Vector3()
  uniforms={
    horizonDepth:{value:this.atlas.depthTexture},
    horizonPages:{value:new T.Vector2()},
    firstHorizon:{value:new T.Matrix4()},
    secondHorizon:{value:new T.Matrix4()},
    horizonBlend:{value:1}
  }
  populate(forest:Forest,leaves:Leaves){
    const soil=new T.PlaneGeometry(734,613,232,193).rotateX(-Math.PI*.5)
    const p=soil.getAttribute('position')
    for(let i=0;i<p.count;i++){
      const h=ground(p.getX(i),p.getZ(i))
      // Allow for the wide sampling interval of the far mesh.
      p.setY(i,h-.57)
    }
    const solid=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})
    const brush=new T.MeshBasicMaterial({side:T.DoubleSide,map:leaves.needles.uniforms.spray.value,alphaTest:.238,colorWrite:false})
    this.scene.add(new T.Mesh(soil,solid))
    for(const {trunks,crowns,group} of forest.sets){
      for(const row of [trunks,crowns]){
        const mesh=new T.InstancedMesh(row[2].mesh.geometry,row===trunks?solid:brush,group.length)
        for(let i=0;i<group.length;i++)mesh.setMatrixAt(i,group[i].base)
        this.scene.add(mesh)
      }
    }
    this.ready=true
  }
  refresh(renderer:T.WebGLRenderer,c:T.PerspectiveCamera,sun:T.Vector3,time:number){
    if(!this.ready)return
    const elapsed=time-this.last
    const u=this.uniforms
    u.horizonBlend.value=clamp(elapsed/.91)
    const travel=this.centre.distanceTo(c.position)
    if(this.last>=0&&elapsed>=0&&elapsed<1.01&&travel<32)return
    const discontinuous=this.last<0||elapsed<0||elapsed>2.31||travel>86
    this.centre.copy(c.position)
    c.getWorldDirection(forward)
    centre.copy(c.position).addScaledVector(forward,27)
    centre.y=8
    ray.copy(sun).normalize()
    this.camera.position.copy(centre).addScaledVector(ray,372)
    this.camera.lookAt(centre)
    this.camera.updateMatrixWorld()
    const slot=this.next
    this.next=1-this.next
    u.firstHorizon.value.copy(u.secondHorizon.value)
    u.secondHorizon.value.copy(identity).multiply(this.camera.projectionMatrix).multiply(this.camera.matrixWorldInverse)
    // Only the scissored page can be cleared or written. Retain the
    // other light transform for the blend without a second texture unit.
    const n=renderer.capabilities.maxTextureSize>=4096?2048:1024
    this.atlas.setSize(n*2,n)
    this.atlas.viewport.set(slot*n,0,n,n)
    this.atlas.scissor.copy(this.atlas.viewport)
    renderer.setRenderTarget(this.atlas)
    renderer.render(this.scene,this.camera)
    u.horizonPages.value.set(1-slot,slot)
    u.horizonBlend.value=discontinuous?1:0
    if(discontinuous){
      u.firstHorizon.value.copy(u.secondHorizon.value)
      u.horizonPages.value.x=slot
    }
    this.last=time
  }
}
