import * as T from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'

// Horizontal first moment of sky radiance in the equirectangular image.
// Weight by solid angle and by the horizontal projection. A broad gap in
// the canopy is a better heading than the single brightest texel.
function heading(source:T.DataTexture){
  const {data,width:w,height:h}=source.image
  if(!(data instanceof Uint16Array))throw Error('Missing half-float panorama')
  let x=0,z=0
  for(let j=2;j<h*.5;j+=4){
    const c=Math.sin((j+.5)*Math.PI/h)
    for(let i=2;i<w;i+=4){
      const offset=(i+j*w)*4
      const l=.2126*T.DataUtils.fromHalfFloat(data[offset])+.7152*T.DataUtils.fromHalfFloat(data[offset+1])+
        .0722*T.DataUtils.fromHalfFloat(data[offset+2])
      const phi=((i+.5)/w-.5)*Math.PI*2
      x+=l*c*c*Math.cos(phi)
      z+=l*c*c*Math.sin(phi)
    }
  }
  return Math.atan2(x,-z)
}

/** The standard materials and our foliage, foam and river shaders all
 * reference the same prefiltered half-float panorama in linear light.
 * Never refilter the panorama per frame or render it as a sky backdrop. */
export class Radiance {
  params={
    // WebGLRenderer binds the same preintegrated GGX table here that it
    // uses on the standard animal, rock and terrain materials.
    dfgLUT:{value:null as T.Texture|null},
    canopyLightMap:{value:null as T.Texture|null},
    canopySpace:{value:new T.Matrix3()},
    canopySize:{value:new T.Vector4()},
    indirectUpper:{value:new T.Color()},
    indirectLower:{value:new T.Color()}
  }
  private yaw=0
  private rotation=new T.Matrix4()
  private panorama?:T.DataTexture
  async load(r:T.WebGLRenderer,scene:T.Scene){
    const generator=new T.PMREMGenerator(r)
    const loading=this.panorama??new HDRLoader().loadAsync('/valley/canopy.hdr')
    try{
      // PMREM draws to a linear target. Queue that variant rather than
      // compiling an unused display-space program while the HDR decodes.
      const current=r.getRenderTarget()
      const linear=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:T.HalfFloatType})
      try{
        r.setRenderTarget(linear)
        generator.compileEquirectangularShader()
        r.getContext().flush()
      }finally{
        r.setRenderTarget(current)
        linear.dispose()
      }
      // Only the prefiltered map is kept on the GPU. Retain the decoded
      // pixels for reconstruction, even if the network is now offline.
      const source=this.panorama=await loading
      try{
        source.needsUpdate=true
        this.yaw=heading(source)
        source.mapping=T.EquirectangularReflectionMapping
        const env=generator.fromEquirectangular(source)
        this.params.canopySize.value.set(1/env.width,1/env.height,Math.log2(env.height)-2,scene.environmentIntensity)
        this.params.canopyLightMap.value=scene.environment=env.texture
      }finally{source.dispose()}
    }finally{generator.dispose()}
  }
  update(scene:T.Scene,sunYaw:number,fill:T.HemisphereLight){
    const theta=this.yaw-sunYaw
    scene.environmentRotation.y=theta
    this.params.canopySpace.value.setFromMatrix4(this.rotation.makeRotationY(-theta))
    this.params.canopySize.value.w=scene.environmentIntensity
    this.params.indirectUpper.value.copy(fill.color).multiplyScalar(fill.intensity/Math.PI)
    this.params.indirectLower.value.copy(fill.groundColor).multiplyScalar(fill.intensity/Math.PI)
  }
}

// Split-sum weight of the prefiltered incident radiance. The lobe contains
// many half vectors at grazing angles. Applying mirror Fresnel to the whole
// lobe produces bright, flat silver patches on rough, backlit fronds.
export const preintegrated=`
  uniform sampler2D dfgLUT;
  float specularWeight(float cosine,float roughness,float f0){
    vec2 dfg=textureLod(dfgLUT,clamp(vec2(roughness,cosine),.0,1.),.0).rg;
    return f0*dfg.x+dfg.y;
  }
`

// Match the renderer's CubeUV tile layout, roughness levels and sign of
// the environment rotation. The last mip is diffuse irradiance divided by pi.
export const probe=`
  uniform sampler2D canopyLightMap;
  uniform mat3 canopySpace;
  uniform vec4 canopySize;
  uniform vec3 indirectUpper;
  uniform vec3 indirectLower;
  #ifndef ENVMAP_TYPE_CUBE_UV
    #define ENVMAP_TYPE_CUBE_UV
    #define CUBEUV_TEXEL_WIDTH canopySize.x
    #define CUBEUV_TEXEL_HEIGHT canopySize.y
    #define CUBEUV_MAX_MIP canopySize.z
    #include <cube_uv_reflection_fragment>
  #endif
  vec3 radiance(vec3 dir,float rough){
    return textureCubeUV(canopyLightMap,canopySpace*dir,rough).rgb*canopySize.w;
  }
  vec3 indirectLight(vec3 n){
    return radiance(n,1.)+mix(indirectLower,indirectUpper,.5+.5*n.y);
  }
`

// GGX with height-correlated Smith masking and Schlick dielectric Fresnel.
// Returns reflected direct light per unit sun power (including N dot L).
export const dielectric=`
  float surfaceFresnel(float f0,float cosTheta){
    float t=clamp(1.-cosTheta,0.,1.);
    return f0+(1.-f0)*t*t*t*t*t;
  }
  float directGGX(vec3 n,vec3 v,vec3 l,float rough,float f0){
    float nl=max(dot(n,l),0.);
    float nv=max(dot(n,v),.001);
    vec3 h=normalize(v+l);
    float nh=clamp(dot(n,h),.0,1.);
    float a=rough*rough;
    float a2=a*a;
    float f=nh*nh*(a2-1.)+1.;
    float d=a2/(3.14159265*f*f);
    float k=nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2);
    return nl*d*surfaceFresnel(f0,dot(v,h))*.5/max(.0001,k);
  }
`
