import * as T from 'three'

// Minimise projected area error against a uniform solar disc over a
// sweep of straight edges. Emit constant offsets so the compiler can
// schedule all taps together without dynamically indexing an array.
const tight=[
  [.23761,.10251],[-.35784,.46315],[-.15174,-.56592],
  [.53897,.71394],[-.86951,-.22591],[.63352,-.48733]
]
const wide=[
  [.17144,.06589],[-.32354,.14329],[-.04773,-.44770],
  [.40277,.43467],[-.651,-.23385],[.47843,-.31035],
  [-.34037,.65240],[-.38208,-.74128],[.81935,.10184],
  [-.86703,.30168],[.46383,-.83901],[.25857,.85755]
]
function sampleDisc(points:number[][]){
  return points.map(([x,y])=>`
      offset=basis*vec2(${x},${y});
      total+=texture(field,q+vec3(offset,dot(offset,slope)));`).join('')+`
      return total/${points.length}.;`
}

// PCF's comparison sampler cannot return blocker distances. The same light
// pass already has an RGBA colour attachment. Store packed depth there,
// alongside the native comparison texture, with no second geometry pass.
export const footprint=`
  uniform highp sampler2D casterDistance;
  // inverse map size, depth scale in metres, apparent solar radius / width,
  // quality. The light is orthographic, hence linear z differences.
  uniform vec4 lightFootprint;
  float separation(vec3 q){
    vec2 uv=clamp(q.xy,vec2(.0),vec2(.99999));
    vec4 depth=texelFetch(casterDistance,ivec2(uv/lightFootprint.x),0);
    // Match Three's base-256 packing even in a standalone water shader.
    const vec3 unscale=(255./256.)/vec3(1.,256.,65536.);
    float z=dot(depth,vec4(unscale,1./16777216.));
    return clamp((q.z-z)*lightFootprint.y,.0,172.);
  }
  float penumbra(vec3 q,vec2 slope){
    float size=lightFootprint.x;
    float dz=separation(q);
    float weight=smoothstep(.04,.31,dz)*1.38;
    float sum=dz*weight;
    for(int i=0;i<4;i++){
      // Keep the search in world units on the lower shadow tiers.
      vec2 axis=i==0?vec2(1.,.37):i==1?vec2(-.37,1.):i==2?vec2(-1.,-.37):vec2(.37,-1.);
      vec2 offset=axis*min(3.24*size,.001046);
      float gap=separation(q+vec3(offset,dot(offset,slope)));
      float block=smoothstep(.073,.56,gap);
      weight+=block;
      sum+=block*gap;
    }
    // The local search is enough if the first blocker is close. On
    // either side of a distant ridge the sun spans many more texels.
    // Probe a wider ring so the light-facing half also has a penumbra.
    if(weight<.03){
      for(int i=0;i<8;i++){
        vec2 axis=i<4?vec2(.00229,.00167):vec2(.00562,-.00358);
        if((i&1)==1)axis=vec2(-axis.y,axis.x);
        if((i&2)==2)axis=-axis;
        float gap=separation(q+vec3(axis,dot(axis,slope)));
        float block=smoothstep(.0,1.,(gap-(i<4?8.:23.))*.1);
        sum+=gap*block;
        weight+=block;
      }
    }
    float radius=sum/max(.19,weight)*lightFootprint.z;
    return sqrt(.764*size*size+radius*radius);
  }
  // Thin, double-sided blades already carry their own transmission.
  // Three comparison taps and the centre distance avoid a full blocker
  // search for each overlapping fragment in a canopy.
  float thinShadow(highp sampler2DShadow field,vec3 q){
    if(lightFootprint.w<.5)return texture(field,q);
    float gap=separation(q);
    float radius=lightFootprint.x*.671+gap*lightFootprint.z*.67;
    float a=texture(field,q+vec3(radius*.69,radius*.437,.0));
    float b=texture(field,q+vec3(-radius*.727,radius*.386,.0));
    float c=texture(field,q+vec3(radius*.037,-radius*.823,.0));
    return (a+b+c)*.33333333;
  }
  // Estimate the receiver plane in shadow coordinates so a wide filter on
  // a shallow bank doesn't read the bank itself as an intervening object.
  vec2 slopeAt(vec3 q){
    vec3 a=dFdx(q),b=dFdy(q);
    float k=a.x*b.y-a.y*b.x;
    if(abs(k)<1.e-14)return vec2(.0);
    vec2 slope=vec2(b.y*a.z-a.y*b.z,a.x*b.z-b.x*a.z)/k;
    return slope*min(1.,1.24/max(.001,length(slope)));
  }
  float sunFilter(highp sampler2DShadow field,vec3 q,vec2 slope,float radius){
    float angle=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec2 axis=radius*vec2(cos(angle),sin(angle));
    mat2 basis=mat2(axis,vec2(-axis.y,axis.x));
    float total=.0;
    vec2 offset;
    if(lightFootprint.w<.5||radius<1.6*lightFootprint.x){
      ${sampleDisc(tight)}
    }
    ${sampleDisc(wide)}
  }
`
const windowPCF=`
  vec2 receiverSlope=slopeAt(shadowCoord.xyz);
  if(frustumTest){
    float radius=lightFootprint.w<.5?shadowRadius*lightFootprint.x:penumbra(shadowCoord.xyz,receiverSlope);
    shadow=sunFilter(shadowMap,shadowCoord.xyz,receiverSlope,radius);
  }
`
const raw=T.ShaderChunk.shadowmap_pars_fragment
const start=raw.indexOf('if ( frustumTest )',raw.indexOf('float getShadow( sampler2DShadow'))
const end=raw.indexOf('return mix(',start)
if(start<0||end<=start)throw Error('Missing directional PCF block')
const originalPCF=raw.slice(start,end)
export class Penumbra {
  depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  light:T.DirectionalLight
  params
  constructor(light:T.DirectionalLight){
    this.light=light
    this.params={
      // Three creates or replaces the target in its shadow pass, just
      // before material uniforms are uploaded for the main camera.
      casterDistance:{get value(){return light.shadow.map?.texture??null}},
      lightFootprint:{value:new T.Vector4()}
    }
  }
  update(){
    const {mapSize,camera}=this.light.shadow
    this.params.lightFootprint.value.set(1/mapSize.x,camera.far-camera.near,.00465/(camera.right-camera.left),mapSize.x>=2048?1:0)
  }
  prepare(r:T.WebGLRenderer,c:T.Camera,scene:T.Scene){
    // Three normally links the depth variants while drawing the very
    // first shadow. Queue a representative of each variant alongside
    // the colour shaders so first input isn't waiting for that work.
    const queued=new Set<string>()
    scene.traverse(o=>{
      if(!(o instanceof T.Mesh)||!o.castShadow||Array.isArray(o.material))return
      const depth=o.customDepthMaterial
      if(!(depth instanceof T.MeshDepthMaterial))return
      const surface=o.material as T.Material&{map?:T.Texture|null}
      const type=o instanceof T.SkinnedMesh?'skin':o instanceof T.InstancedMesh?o.instanceColor?'colour':'instance':'solid'
      const side=surface.shadowSide??(surface.side===T.DoubleSide?T.DoubleSide:surface.side===T.FrontSide?T.BackSide:T.FrontSide)
      const morph=o.geometry.morphAttributes
      const key=[depth.uuid,type,side,!!surface.map,!!surface.alphaTest,morph.position?.length,morph.normal?.length].join('/')
      if(queued.has(key))return
      queued.add(key)
      depth.map=surface.map??null
      depth.side=side
      depth.alphaTest=surface.alphaToCoverage ? .5 : surface.alphaTest
      o.material=depth
      try{r.compile(o,c,scene)}finally{o.material=surface}
    })
  }
  standard(shader:T.WebGLProgramParametersWithUniforms){
    Object.assign(shader.uniforms,this.params)
    shader.fragmentShader=footprint+shader.fragmentShader
      .replace('#include <shadowmap_pars_fragment>',raw)
      .replace(originalPCF,windowPCF)
  }
}
