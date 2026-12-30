// Resolved alongside the HDR colour and displacement, using identical
// coverage. Two bytes encode a world-space unit normal, one stores perceptual
// roughness and one stores dielectric reflectance at normal incidence.
// Zero alpha excludes the sky, fire, mist and other participating media.
export const surfaceHeader=`
  #define CAPTURE_SURFACES
  layout(location=2) out highp vec4 surfaceOutput;
  vec2 foldedNormal(vec3 n){
    n/=max(.00001,dot(abs(n),vec3(1.)));
    vec2 flipped=(1.-abs(n.yx))*mix(vec2(-1.),vec2(1.),step(vec2(.0),n.xy));
    return (n.z<0.?flipped:n.xy)*.5+.5;
  }
  void recordSurface(vec3 n,float r,float f){
    surfaceOutput=vec4(foldedNormal(n),r,.5+.5*sqrt(clamp(f,.0,1.)));
  }
`
export const standardSurface=`
  recordSurface(inverseTransformDirection(normal,viewMatrix),material.roughness,
    dot(material.specularColor,vec3(.2126,.7152,.0722)));
  #include <opaque_fragment>
`
export const surfaceRead=`
  uniform sampler2D geometryBuffer;
  vec3 unfold(vec2 rg){
    vec2 e=2.*rg-1.;
    vec3 n=vec3(e,1.-dot(abs(e),vec2(1.)));
    n.xy+=mix(vec2(1.),vec2(-1.),step(vec2(.0),e))*max(.0,-n.z);
    return normalize(n);
  }
  float reflectance(float code){
    float f=clamp(code*2.-1.,0.,1.);
    return f*f;
  }
`
