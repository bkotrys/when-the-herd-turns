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
    float lit=texture(canopyShadow,q);
    float range=smoothstep(.0,76.,distanceToEye);
    // A submerged column scatters a broader footprint of incident light.
    // Keep fine shadows at the shoreline, under feet and under a floating log.
    float spread=smoothstep(.22,2.6,column);
    // The river already binds sixteen textures. Integrate an estimate of
    // blocker distance from the hardware comparison sampler itself. The
    // four depth intervals grow with distance from the receiving wave.
    float radius=lightFootprint.x*1.632;
    if(lightFootprint.w>.5){
      float gap=0.;
      for(int i=0;i<4;i++){
        float t=float(i);
        float extent=2.+4.*t;
        float mid=2.*t*t+.5*extent;
        vec2 axis=i==0?vec2(1.,.34):i==1?vec2(-.34,1.):i==2?vec2(-1.,-.34):vec2(.34,-1.);
        vec3 probePoint=q+vec3(axis*lightFootprint.x,-mid/lightFootprint.y);
        gap+=extent*(1.-texture(canopyShadow,probePoint));
      }
      vec2 disk=vec2(.874*lightFootprint.x,gap*lightFootprint.z);
      radius=length(disk);
    }
    float stepSize=radius+.00171*range+.0046*spread;
    vec2 axis=vec2(1.,0.);
    for(int i=1;i<=8;i++){
      axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
      lit+=texture(canopyShadow,q+vec3(axis*sqrt(float(i)*.125)*stepSize,.0));
    }
    return mix(margin>.064?1.:beyondLight(p),lit/9.,smoothstep(0.,.065,margin));
  }
  float visibility(vec3 p){
    vec3 q=(sunCamera*vec4(p,1.)).xyz;
    vec2 d=min(q.xy,1.-q.xy);
    float margin=min(d.x,d.y);
    if(margin<0.||q.z<0.||q.z>1.)return 1.;
    return mix(1.,texture(canopyShadow,q+vec3(0.,0.,-.00018)),smoothstep(0.,.065,margin));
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
