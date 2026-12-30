import * as T from 'three'
import {deck} from './clouds.ts'
import {pass} from './fullscreen.ts'

// Orthographic light plane. One field spans the whole playable area and
// the valley reflected by the river. No camera movement or temporal jitter
// may change a receiver's coordinate on the plane.
const span=824
const side=224
const axes=`
  uniform vec3 beamEast;
  uniform vec3 beamUp;
`
const cast=axes+`
  uniform vec4 airClock;
  uniform vec3 sunDirection;
`+deck+`
  void main(){
    float storm=airClock.z;
    float h=max(.064,sunDirection.y);
    vec3 surface=((screen.x-.5)*beamEast+(screen.y-.5)*beamUp)*${span}.;
    vec3 bottom=cloudBase(surface,sunDirection,h);
    vec3 stride=sunDirection*(14.4/h);
    float threshold=.693-.185*storm;
    float optical=.0;
    for(int i=0;i<12;i++){
      float f=float(i)+.5;
      vec3 uv;
      float edge;
      optical+=cloudMass(bottom+stride*f,f/12.,threshold,uv,edge);
    }
    float path=mix(1.,1.4,storm)*min(3.,1./h);
    float through=exp(-optical*path*.617);
    float visible=mix(1.,through,cloudRange(sunDirection.y));
    gl_FragColor=vec4(vec3(visible),1.);
  }
`

export const cloudLookup=`
  #ifndef SOLAR_FIELD
  #define SOLAR_FIELD
  ${axes}
  uniform highp sampler2D beamMap;
  uniform vec2 beamFilter;
  float cloudSun(vec3 world){
    vec2 uv=vec2(dot(world,beamEast),dot(world,beamUp))/${span}.;
    float trans=textureLod(beamMap,uv+.5,beamFilter.x).x;
    float edge=smoothstep(.42,.5,max(abs(uv.x),abs(uv.y)));
    return mix(1.,trans,beamFilter.y*(1.-edge));
  }
  #endif
`
// Attenuate only the directional source, upstream of the BSDF. This leaves
// sky irradiance, image lighting and the diffuse secondary bounce intact.
const incident=T.ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=sunTransmittance;'
)
const worldUp=new T.Vector3(0,1,0)
export class Insolation {
  field=new T.WebGLRenderTarget(side,side,{
    depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  params={
    beamMap:{value:this.field.texture},
    beamEast:{value:new T.Vector3()},
    beamUp:{value:new T.Vector3()},
    beamFilter:{value:new T.Vector2()}
  }
  quad=pass(cast,{...this.params})
  private previous=-1
  private sun=new T.Vector3()
  private storm=-1
  invalidate(){this.previous=-1}
  constructor(){
    this.field.texture.name='Sun through the cumulus layer'
  }
  bind(params:{airClock:T.IUniform<T.Vector4>;sunDirection:T.IUniform<T.Vector3>;densityVolume:T.IUniform<T.Data3DTexture>}){
    const {airClock,sunDirection,densityVolume}=params
    Object.assign(this.quad.material.uniforms,{airClock,sunDirection,densityVolume})
  }
  standard(shader:T.WebGLProgramParametersWithUniforms){
    Object.assign(shader.uniforms,this.params)
    shader.fragmentShader=cloudLookup+shader.fragmentShader
      .replace('#include <lights_fragment_begin>',`
        float sunTransmittance=cloudSun(cameraPosition-vViewPosition*mat3(viewMatrix));
        ${incident}
      `)
  }
  update(r:T.WebGLRenderer,c:T.PerspectiveCamera,dir:T.Vector3,clock:T.Vector4){
    if(clock.x===this.previous&&this.sun.equals(dir)&&this.storm===clock.z)return
    this.previous=clock.x
    this.sun.copy(dir)
    this.storm=clock.z
    const {beamEast,beamUp,beamFilter}=this.params
    beamEast.value.crossVectors(worldUp,dir).normalize()
    beamUp.value.crossVectors(dir,beamEast.value)
    // Project the solar diameter at the middle of the deck onto the
    // shadow plane. At a low elevation a much broader cone is visible.
    const diameter=.0093*400/Math.max(.064,dir.y)
    beamFilter.value.set(Math.max(0,Math.log2(diameter*side/span)),.76)
    const target=r.getRenderTarget()
    r.setRenderTarget(this.field)
    r.render(this.quad,c)
    r.setRenderTarget(target)
  }
}
