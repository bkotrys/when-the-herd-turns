import {probe,preintegrated} from './radiance.ts'
import {surfaceRead} from './surfaces.ts'

// Surfaces already have probe lighting. Amend only the specular lobe
// backed by a plausible on-screen hit. Screen edges, disocclusions,
// very rough materials and rays leaving the frustum keep the HDR probe.
export const localRays=probe+preintegrated+surfaceRead+`
  uniform vec2 rayQuality;

  // Screen coordinates of a world-space segment; w is camera depth in
  // metres. Avoid dividing by a near-zero w when looking past the eye.
  vec3 rayStep(vec3 origin,vec3 direction,float t){
    vec3 clip=origin+t*direction;
    return vec3(clip.xy*(.5/max(.001,clip.z))+.5,clip.z);
  }
  float marginAt(vec2 uv){
    vec2 gap=min(uv,1.-uv);
    return min(gap.x,gap.y);
  }
  float metricZ(vec2 uv){
    return perspectiveDepth(uv,textureLod(cameraDepth,uv,0.).x);
  }
  vec3 surfaceReflection(vec3 col,vec3 p,vec3 origin,vec3 ray,vec3 n,float r,float f){
    float z=origin.z;
    float amount=rayQuality.x*(1.-smoothstep(.294,.524,r))*(1.-smoothstep(11.,27.,z));
    if(amount<.009)return col;
    float nv=dot(n,-ray);
    if(nv<.044)return col;
    vec3 reflected=reflect(ray,n);
    vec3 velocity=(clipFromWorld*vec4(reflected,.0)).xyw;
    float start=.018+.003*z;
    float reach=mix(13.2,3.8,smoothstep(.15,.55,r));
    float lastT=start;
    float lastGap=-.01;
    int steps=rayQuality.x>.8?14:8;
    for(int i=1;i<=14;i++){
      if(i>steps)break;
      float dt=float(i)/float(steps);
      float t=start+reach*dt*dt;
      vec3 q=rayStep(origin,velocity,t);
      if(q.z<.1||marginAt(q.xy)<.001)break;
      float gap=q.z-metricZ(q.xy);
      if(gap>0.&&lastGap<=.0){
        // Refine against the actual depth field, not a constant view
        // distance. Reject crossings of a foreground silhouette.
        float lo=lastT,hi=t;
        float back=gap,front=lastGap;
        for(int k=0;k<3;k++){
          float u=mix(lo,hi,clamp(-front/(back-front+.0001),.266,.734));
          vec3 a=rayStep(origin,velocity,u);
          float error=a.z-metricZ(a.xy);
          if(error>0.){hi=u;back=error;q=a;}
          else{lo=u;front=error;}
        }
        float tolerance=.014+.009*q.z+.093*t;
        float confidence=1.-smoothstep(tolerance*.316,tolerance,back);
        confidence*=smoothstep(.003,.051,marginAt(q.xy));
        confidence*=smoothstep(start,start*3.76,hi)*(1.-smoothstep(.59,1.,hi/reach));
        if(confidence<.01)return col;

        // A filtered cone on the reflected surface. At grazing angles a
        // sharp wet edge stays legible while rough rock loses fine detail.
        vec2 radius=texel*min(10.,.082*r*r*hi/(q.z*texel.y));
        vec3 incoming=textureLod(source,q.xy,0.).rgb*.36;
        vec2 d=radius*vec2(.833,.52);
        incoming+=.16*(textureLod(source,q.xy+d,0.).rgb+textureLod(source,q.xy-d,0.).rgb);
        d=radius*vec2(-.52,.833);
        incoming+=.16*(textureLod(source,q.xy+d,0.).rgb+textureLod(source,q.xy-d,0.).rgb);
        // Remove the same GGX lobe used to light the original surface.
        // Keep the unresolved multiple-scattering term in the sky fill.
        float fresnel=specularWeight(nv,r,f);
        vec3 env=radiance(normalize(mix(reflected,n,r*r*r*r)),r);
        env*=skySpecular(reflected,valleyLight(p+n*.46+vec3(.0,.31,.0)),r);
        vec3 delta=(min(incoming,vec3(6.))-env)*fresnel;
        return col+max(-col*.411,delta)*(amount*confidence);
      }
      lastGap=gap;
      lastT=t;
    }
    return col;
  }
  float sunContact(vec3 origin,vec3 n,float jitter){
    float cosine=dot(sunDirection,n);
    float z=origin.z;
    float energy=rayQuality.y*(1.-smoothstep(13.,29.,z))*smoothstep(.005,.36,cosine);
    energy*=smoothstep(.21,3.75,sunPower.r);
    if(energy<.015)return 1.;
    vec3 dir=(clipFromWorld*vec4(sunDirection,0.)).xyw;
    float visibility=1.;
    float reach=.234+min(.206,.023*z);
    float bias=.0028+.0016*z;
    for(int i=0;i<7;i++){
      float k=(float(i)+.29+.48*jitter)/7.;
      vec3 q=rayStep(origin,dir,bias+reach*k*k);
      if(q.z<.026||marginAt(q.xy)<.001)break;
      float gap=q.z-metricZ(q.xy);
      float hit=smoothstep(bias,2.38*bias,gap)*(1.-smoothstep(.055,.117+.025*z,gap));
      visibility=min(visibility,1.-hit*(1.-k*k));
    }
    return 1.-(1.-visibility)*energy*.391;
  }
  vec3 localLight(vec3 c,vec3 p,vec3 ray,float z,float jitter,float solid){
    if(z>29.||solid<.99)return c;
    vec4 m=texture2D(geometryBuffer,screen);
    if(m.a<.535)return c;
    vec3 n=unfold(m.xy);
    vec3 origin=vec3((screen*2.-1.)*z,z);
    c*=mix(1.,sunContact(origin,n,jitter),cloudSun(p));
    return surfaceReflection(c,p,origin,ray,n,m.b,reflectance(m.a));
  }
`
