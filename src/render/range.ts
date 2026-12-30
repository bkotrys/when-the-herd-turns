import * as T from 'three'
import { clamp } from '../math.ts'
import { ground } from '../terrain.ts'
import type { Forest } from './stands.ts'
import type { Leaves } from './leaves.ts'

const shadowTexture=()=>{
  const n=2048
  const depth=new T.DepthTexture(n,n,T.UnsignedIntType)
  depth.compareFunction=T.LessEqualCompare
  depth.magFilter=depth.minFilter=T.LinearFilter
  return new T.WebGLRenderTarget(n,n,{depthTexture:depth})
}
export const rangeShader=`
  uniform highp sampler2DShadow lastHorizon;
  uniform highp sampler2DShadow nextHorizon;
  uniform mat4 firstHorizon;
  uniform mat4 secondHorizon;
  uniform float horizonBlend;
  float distantExposure(highp sampler2DShadow field,vec3 spot){
    vec2 margin=min(spot.xy,1.-spot.xy);
    float edge=min(margin.x,margin.y);
    if(edge<=.0||spot.z>1.||spot.z<.0)return .791;
    float s=texture(field,spot);
    s+=texture(field,spot+vec3(.00059,.00026,.0));
    s+=texture(field,spot+vec3(-.000324,.00062,.0));
    s+=texture(field,spot+vec3(-.000263,-.000543,.0));
    return mix(.791,.272+.182*s,smoothstep(.0,.113,edge));
  }
  float beyondLight(vec3 world){
    vec4 p=vec4(world+vec3(0.,.179,0.),1.);
    float a=distantExposure(lastHorizon,(firstHorizon*p).xyz);
    float b=distantExposure(nextHorizon,(secondHorizon*p).xyz);
    return mix(a,b,horizonBlend);
  }
`
const identity=new T.Matrix4().set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1)
const centre=new T.Vector3(),forward=new T.Vector3(),ray=new T.Vector3()

/** A pair of wide, staggered light views. Each uses an inexpensive
 * self-contained representation of the ridge and canopy. Only one map
 * updates per interval. Blend between them as the sun and clouds move. */
export class Range {
  shadows=[shadowTexture(),shadowTexture()]
  scene=new T.Scene()
  camera=new T.OrthographicCamera(-191,191,191,-191,3,736)
  last=-1
  next=0
  ready=false
  centre=new T.Vector3()
  uniforms={
    lastHorizon:{value:this.shadows[1].depthTexture},
    nextHorizon:{value:this.shadows[0].depthTexture},
    firstHorizon:{value:new T.Matrix4()},
    secondHorizon:{value:new T.Matrix4()},
    horizonBlend:{value:1}
  }
  populate(forest:Forest,leaves:Leaves){
    const soil=new T.PlaneGeometry(734,613,232,193).rotateX(-Math.PI*.5)
    const p=soil.getAttribute('position')
    for(let i=0;i<p.count;i++){
      const h=ground(p.getX(i),p.getZ(i))
      // Keep ridges at the edge from extinguishing all of the low,
      // scattered morning light. These heights only drive the broad penumbra.
      p.setY(i,Math.min(25,h)-.83)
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
    ray.copy(sun)
    ray.y=Math.max(.251,ray.y)
    ray.normalize()
    this.camera.position.copy(centre).addScaledVector(ray,372)
    this.camera.lookAt(centre)
    this.camera.updateMatrixWorld()
    const slot=this.next
    this.next=1-this.next
    u.firstHorizon.value.copy(u.secondHorizon.value)
    u.secondHorizon.value.copy(identity).multiply(this.camera.projectionMatrix).multiply(this.camera.matrixWorldInverse)
    renderer.setRenderTarget(this.shadows[slot])
    renderer.render(this.scene,this.camera)
    u.lastHorizon.value=this.shadows[1-slot].depthTexture
    u.nextHorizon.value=this.shadows[slot].depthTexture
    u.horizonBlend.value=discontinuous?1:0
    if(discontinuous){
      u.firstHorizon.value.copy(u.secondHorizon.value)
      u.lastHorizon.value=this.shadows[slot].depthTexture
    }
    this.last=time
  }
}
