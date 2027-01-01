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
    float h=sunDirection.y;
    if(h<.016){
      gl_FragColor=vec4(1.);
      return;
    }
    vec3 surface=((screen.x-.5)*beamEast+(screen.y-.5)*beamUp)*${span}.;
    vec3 bottom=cloudBase(surface,sunDirection,h);
    float threshold=cloudThreshold();
    vec3 shell=cloudShell(surface,sunDirection,h);
    float optical=.0;
    for(int i=0;i<cloudLimit;i++){
      vec3 uv;
      float z;
      optical+=parcel(bottom,sunDirection,h,threshold,shell,uv,z);
      if(z>=1.||optical>opaqueDepth)break;
    }
    float through=exp(-optical);
    float visible=mix(1.,through,cloudRange(sunDirection.y));
    // The solar disc disappears before the broad forward-scattered
    // light under a rain cloud. Keep its direct transmittance in R.
    // Estimate the wider lobe from the lower deck on the same rays so
    // moving bright patches reach the mist, the crowns and the ground.
    float incident=visible;
    if(airClock.z>.001){
      vec3 uv=vec3(bottom.x*shape.x+.373,.162,bottom.z*shape.z+.829);
      vec4 vapour=textureLod(cloudVolume,uv,.0);
      vec3 ragged=textureLod(cloudVolume,uv*3.07+vec3(.146,-airClock.x*.002238,.191),.0).gba;
      float cover=.267*vapour.r+.373*vapour.b+.36*vapour.g
        +dot(ragged-.5,vec3(.176,.089,.151));
      float aperture=1.-smoothstep(.335,.681,cover);
      float multiple=(.112+.622*aperture)*exp(-.034*min(optical,8.));
      incident+=airClock.z*(1.-visible)*multiple;
    }
    gl_FragColor=vec4(visible,incident,0.,1.);
  }
`

export const cloudLookup=`
  #ifndef SOLAR_FIELD
  #define SOLAR_FIELD
  ${axes}
  uniform highp sampler2D beamMap;
  uniform float beamFilter;
  float cloudSun(vec3 world){
    vec2 uv=vec2(dot(world,beamEast),dot(world,beamUp))/${span}.;
    float trans=textureLod(beamMap,uv+.5,beamFilter).y;
    float edge=smoothstep(.42,.5,max(abs(uv.x),abs(uv.y)));
    return mix(trans,1.,edge);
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
    beamFilter:{value:0}
  }
  quad=pass(cast,{...this.params})
  private previous=-1
  private sun=new T.Vector3()
  private storm=-1
  invalidate(){this.previous=-1}
  constructor(){
    this.field.texture.name='Sun through the cumulus layer'
  }
  bind(params:{airClock:T.IUniform<T.Vector4>;sunDirection:T.IUniform<T.Vector3>;cloudVolume:T.IUniform<T.Data3DTexture>}){
    const {airClock,sunDirection,cloudVolume}=params
    Object.assign(this.quad.material.uniforms,{airClock,sunDirection,cloudVolume})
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
    const diameter=.0093*432.4/Math.max(.016,dir.y)
    beamFilter.value=Math.max(0,Math.log2(diameter*side/span))
    const target=r.getRenderTarget()
    r.setRenderTarget(this.field)
    r.render(this.quad,c)
    r.setRenderTarget(target)
  }
}
