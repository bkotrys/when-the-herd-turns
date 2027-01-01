import { dielectric,probe } from './radiance.ts'

// Unpolarised Fresnel power at a dielectric boundary. The transmitted
// direction uses the same cosine as the two polarisation terms. Incidence
// is measured from the normal pointing toward the camera. Full internal
// reflection has no ray on the far side of the interface.
export const snell=`
  const float waterIndex=1.333;
  float waterBoundary(vec3 incident,vec3 n,bool underwater,out vec3 transmitted){
    float eta=underwater?waterIndex:1./waterIndex;
    float ci=clamp(-dot(incident,n),0.,1.);
    float k=1.-eta*eta*(1.-ci*ci);
    if(k<=0.){
      transmitted=vec3(0.);
      return 1.;
    }
    float ct=sqrt(k);
    transmitted=eta*incident+(eta*ci-ct)*n;
    float rs=(eta*ci-ct)/(eta*ci+ct);
    float rp=(ci-eta*ct)/(ci+eta*ct);
    return .5*(rs*rs+rp*rp);
  }
`

export const interfaceOptics=snell+probe+dielectric+`
  uniform sampler2D reflected;
  uniform sampler2D mirrorMotion;
  uniform sampler2D mirrorDepth;
  uniform sampler2D displacement;
  uniform float motionAge;
  uniform mat4 mirrorClip;
  uniform mat4 mirrorWorld;
  uniform float mirrorWeight;
  uniform float mirrorHeight;
  uniform float diving;
  uniform float waterDetail;
  float border(vec2 uv){
    vec2 gap=min(uv,1.-uv);
    return min(gap.x,gap.y);
  }
  // Interpolate in *projective* depth. Filtering metres would spread an
  // infinite sky sample across an entire near silhouette. Sampling just
  // one low-resolution depth value leaves stair steps around ankles.
  float alongMirror(vec2 uv,float planeDepth){
    ivec2 dims=textureSize(mirrorDepth,0);
    vec2 px=clamp(uv*vec2(dims)-.5,vec2(.0),vec2(dims)-1.001);
    ivec2 i=ivec2(px);
    vec2 f=fract(px);
    float a=texelFetch(mirrorDepth,i,0).r;
    float b=texelFetch(mirrorDepth,i+ivec2(1,0),0).r;
    float c=texelFetch(mirrorDepth,i+ivec2(0,1),0).r;
    float d=texelFetch(mirrorDepth,i+ivec2(1,1),0).r;
    float depth=mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
    float inverseZ=(mirrorWorld*vec4(uv*2.-1.,depth*2.-1.,1.)).w;
    return clamp(1.-planeDepth*max(.00001,inverseZ),.0,.994);
  }
  // Estimate the distance from the wave to the reflected object using the
  // mirrored depth buffer. A foot in the water barely shifts; clouds far
  // behind it can travel many pixels under the very same surface normal.
  vec3 waterReflection(vec3 p,vec3 r,float dist,float rough,vec3 scatter,vec3 extinction,out vec3 movement){
    movement=vec3(.0);
    bool under=diving>.5;
    float width=length(fwidth(r));
    vec3 sky=under?scatter:skyDome(r);
    vec3 alternative=under?scatter:mix(sky,radiance(r,rough),
      .52*(1.-smoothstep(-.062,.282,r.y)));
    float weight=mirrorWeight*(1.-smoothstep(1.5,3.,abs(p.y-mirrorHeight)));
    if(weight<=.001)return alternative;
    vec4 origin=mirrorClip*vec4(p,1.);
    vec4 delta=mirrorClip*vec4(r,0.);
    vec2 uv=origin.xy/max(.01,origin.w)*.5+.5;
    if(border(uv)<=.0||origin.w<.01)return alternative;
    if(delta.w<.061)return alternative;
    vec2 farUV=delta.xy/delta.w*.5+.5;
    vec2 offset=farUV-uv;
    float at=alongMirror(uv,origin.w);
    vec2 base=uv;
    float shift=clamp(at,.005,.99);
    if(waterDetail>.5&&dist<51.){
      // Probe at several distances along the projected reflection ray.
      // Keep the first crossing of a foreground surface.
      float nearer=.0,prior=.0;
      for(int i=1;i<=5;i++){
        float k=float(i)*.2;
        float hit=alongMirror(base+offset*k,origin.w);
        if(k>=hit){
          float contact=k-.2*clamp((k-hit)/max(.001,k-hit+prior),0.,1.);
          float next=alongMirror(base+offset*contact,origin.w);
          nearer=mix(contact,next,.58*(1.-smoothstep(.0,.21,abs(next-contact))));
          break;
        }
        prior=hit-k;
      }
      shift=mix(shift,nearer,.881);
    }
    uv=base+offset*shift;
    float travel=min(174.,origin.w*shift/(delta.w*max(.005,1.-shift)));
    float valid=weight*smoothstep(.002,.047,border(uv));
    if(valid<=.001)return alternative;
    float pixels=float(textureSize(reflected,0).y)*travel/(dist+travel+.01);
    float lod=clamp(log2(1.+pixels*(.227*width+.091*rough*rough)),.0,2.7);
    vec3 reflectedLight=textureLod(reflected,uv,lod).rgb;
    if(enableHistory>.5&&dist<82.){
      // Motion of a reflection belongs to a virtual object on the far
      // side of the water plane. Retain the camera parallax even when
      // the last mirror image is reused for a second frame.
      vec3 hit=p+r*travel;
      hit.y=2.*mirrorHeight-hit.y;
      vec3 deltaWorld=textureLod(mirrorMotion,uv,.0).xyz*motionAge;
      deltaWorld.y=-deltaWorld.y;
      vec3 shift=pixelMotion(hit,deltaWorld);
      float confidence=valid*step(.001,shift.z)*(1.-smoothstep(.021,.116,length(shift.xy)));
      movement=vec3(shift.xy,confidence);
    }
    if(under){
      vec3 attenuation=exp(-extinction*min(17.,travel));
      reflectedLight=mix(scatter,reflectedLight,attenuation);
    }else if(travel>2.7&&textureLod(mirrorDepth,uv,.0).x<1.){
      // Sky texels already contain the integrated light to space.
      reflectedLight=valleyAir(reflectedLight,sky,r,travel,heightProfile(p.y,p.y+r.y*travel));
    }
    if(!under)reflectedLight=foothillMist(reflectedLight,p,r,travel);
    return mix(alternative,reflectedLight,valid);
  }

  vec3 pathPoint(vec3 origin,vec3 stepDir,float lengthHere){
    vec3 p=origin+lengthHere*stepDir;
    return vec3(.5+.5*p.xy/max(.001,p.z),p.z);
  }
  float bedDepth(vec2 uv){
    return perspectiveDepth(uv,textureLod(cameraDepth,uv,0.).r);
  }
  // Refract from the surface into the depth of the opaque pass. Return
  // optical distance, not just view-axis depth. At a silhouette a pixel
  // may belong to a dry animal in front of this wave; do not pull it into
  // the submerged image. The conservative fallback is the unbent sample.
  vec3 riverBed(vec2 uv,vec3 p,vec3 ray,vec3 direction,float unbent,float dist){
    vec3 origin=vec3((uv*2.-1.)*vDown,vDown);
    vec3 stepDir=(clipFromWorld*vec4(direction,0.)).xyw;
    float maximum=min(24.,unbent*dist/max(.01,vDown));
    float path=maximum*clamp(abs(ray.y)/max(.13,abs(direction.y)),.08,1.6);
    vec3 fallback=vec3(uv,mix(path,maximum,.281));
    if(unbent<.026||dist>82.)return fallback;
    int count=waterDetail>.5&&dist<34.?8:4;
    float extent=min(13.,max(.71,.381+path*1.46));
    float last=.0;
    for(int i=1;i<=8;i++){
      if(i>count)break;
      float k=float(i)/float(count);
      float t=extent*k*k;
      vec3 q=pathPoint(origin,stepDir,t);
      if(border(q.xy)<.002||q.z<.08)break;
      float z=bedDepth(q.xy);
      if(z<=q.z){
        float lo=last,hi=t;
        if(z<vDown-.004&&stepDir.z>0.)return fallback;
        for(int j=0;j<3;j++){
          float mid=.5*(lo+hi);
          vec3 test=pathPoint(origin,stepDir,mid);
          if(test.z<bedDepth(test.xy))lo=mid;
          else{hi=mid;q=test;}
        }
        float d=textureLod(cameraDepth,q.xy,0.).r;
        vec3 point=fromDepth(q.xy,d);
        float error=abs(q.z-perspectiveDepth(q.xy,d));
        if(point.y>p.y+.019||error>max(.074,.21*hi))return fallback;
        float fade=smoothstep(.003,.051,border(q.xy))*(1.-smoothstep(45.,82.,dist));
        return mix(fallback,vec3(q.xy,length(point-p)),fade);
      }
      last=t;
    }
    return fallback;
  }
  // Snell's window seen from below. The visible sky beyond the screen
  // continues in the direction of refraction using the scene's sky model.
  vec3 airBeyond(vec2 uv,vec3 p,vec3 direction,float depth){
    float t=min(140.,depth);
    vec3 shot=pathPoint(vec3((uv*2.-1.)*vDown,vDown),
      (clipFromWorld*vec4(direction,0.)).xyw,t);
    vec3 background=skyView(direction);
    if(shot.z<.04||border(shot.xy)<.0)return background;
    float d=textureLod(cameraDepth,shot.xy,0.).r;
    vec3 hit=fromDepth(shot.xy,d);
    if(hit.y<p.y-.016)return background;
    vec3 c=textureLod(bottom,shot.xy,0.).rgb;
    return mix(background,c,smoothstep(.001,.036,border(shot.xy)));
  }
`
