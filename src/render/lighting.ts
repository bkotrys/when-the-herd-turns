import * as T from 'three'
import { footprint } from './penumbra.ts'
import type { Sky } from './sky.ts'

/** Fade the moving shadow window into distant baked shade. */
export function fadeShadows(source:string,place:string){
  const shadow=T.ShaderChunk.shadowmap_pars_fragment.replace(
    'return mix( 1.0, shadow, shadowIntensity );',
    `vec2 margin=min(shadowCoord.xy,1.-shadowCoord.xy);
     float blend=smoothstep(.0,.103,min(margin.x,margin.y))*step(.0,shadowCoord.z)*step(shadowCoord.z,1.);
     float remote=blend>.995?1.:beyondLight(${place});
     return mix(remote,shadow,shadowIntensity*blend);`
  )
  return source.replace('#include <shadowmap_pars_fragment>',shadow)
}

export const depthSource=`
  uniform sampler2D cameraDepth;
  uniform mat4 worldFromClip;
  uniform mat4 clipFromWorld;
  uniform vec2 texel;
  float perspectiveDepth(vec2 p,float d){
    return 1./max(.0001,dot(vec4(worldFromClip[0][3],worldFromClip[1][3],worldFromClip[2][3],worldFromClip[3][3]),vec4(p*2.-1.,d*2.-1.,1.)));
  }
  vec3 fromDepth(vec2 p,float depthValue){
    vec4 world=worldFromClip*vec4(p*2.-1.,depthValue*2.-1.,1.);
    return world.xyz/world.w;
  }
`
export const sunSource=footprint+`
  uniform highp sampler2DShadow canopyShadow;
  uniform mat4 sunCamera;
  float softShadow(vec3 p,float distanceToEye,float column){
    vec3 q=(sunCamera*vec4(p,1.)).xyz;
    vec2 d=min(q.xy,1.-q.xy);
    float margin=min(d.x,d.y);
    if(margin<0.||q.z<0.||q.z>1.)return beyondLight(p);
    q.z-=.00018;
    float range=smoothstep(.0,76.,distanceToEye);
    // A submerged column scatters a broader footprint of incident light.
    // Keep fine shadows at the shoreline, under feet and under a floating log.
    float spread=smoothstep(.22,2.6,column);
    float radius=lightFootprint.w>.5?penumbra(q,vec2(.0)):lightFootprint.x*1.632;
    float stepSize=length(vec3(radius,.00171*range,.0046*spread));
    float filtered=sunFilter(canopyShadow,q,vec2(.0),stepSize);
    return mix(margin>.064?1.:beyondLight(p),filtered,smoothstep(.0,.065,margin));
  }
  // Light through a volume has no receiving surface to alias. One
  // bilinear comparison per page suffices outside the near shadow.
  float remoteRay(float page,vec3 spot){
    vec2 d=min(spot.xy,1.-spot.xy);
    float edge=min(d.x,d.y);
    if(edge<=.0||spot.z>1.||spot.z<.0)return .791;
    spot.x=(clamp(spot.x,.002,.998)+page)*.5;
    return mix(.791,texture(horizonDepth,spot),smoothstep(.0,.109,edge));
  }
  float visibility(vec3 p){
    vec3 q=(sunCamera*vec4(p,1.)).xyz;
    vec2 d=min(q.xy,1.-q.xy);
    float margin=min(d.x,d.y);
    float inside=smoothstep(.0,.066,min(margin,min(q.z,1.-q.z)));
    float distant=1.;
    if(inside<.999){
      vec4 w=vec4(p,1.);
      float a=remoteRay(horizonPages.x,(firstHorizon*w).xyz);
      float b=remoteRay(horizonPages.y,(secondHorizon*w).xyz);
      distant=mix(a,b,horizonBlend);
    }
    if(inside<.001)return distant;
    return mix(distant,texture(canopyShadow,q+vec3(0.,0.,-.00018)),inside);
  }
`

export class Sunlight {
  params={
    canopyShadow:{value:null as T.Texture|null},
    sunCamera:{value:new T.Matrix4()},
    worldFromClip:{value:new T.Matrix4()},
    clipFromWorld:{value:new T.Matrix4()},
    texel:{value:new T.Vector2(1,1)}
  }
  update(c:T.PerspectiveCamera,sky:Sky,w:number,h:number){
    const p=this.params
    p.worldFromClip.value.multiplyMatrices(c.matrixWorld,c.projectionMatrixInverse)
    p.clipFromWorld.value.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
    p.sunCamera.value.copy(sky.sun.shadow.matrix)
    p.canopyShadow.value=sky.sun.shadow.map?.depthTexture??null
    p.texel.value.set(1/w,1/h)
  }
}
