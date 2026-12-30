// Pixel-centre movement from the current view to the previous one. Keep
// the depth ratio alongside the UV displacement so reconstruction can
// distinguish travel towards the lens from a newly exposed background.
export const reprojection=`
  uniform mat4 currentStable;
  uniform mat4 previousStable;
  uniform float enableHistory;
  uniform float frameInterval;
  vec3 pixelMotion(vec3 world,vec3 displacement){
    if(enableHistory<.5)return vec3(0.,0.,1.);
    vec4 a=currentStable*vec4(world,1.);
    vec4 b=previousStable*vec4(world+displacement,1.);
    if(min(a.w,b.w)<.001)return vec3(.0);
    return vec3(.5*(b.xy/b.w-a.xy/a.w),b.w/a.w);
  }
`
export const compositeMotion=`
  layout(location=1) out highp vec4 historyMotion;
`
