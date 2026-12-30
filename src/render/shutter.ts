import {depthSource} from './lighting.ts'

/** History is stored in a bounded working space. The transfer is reversible
 * above display white, so the lens and bloom can still see bright highlights. */
export const optics=depthSource+`
  uniform sampler2D displacement;
  uniform mat4 previousFromHere;
  uniform mat4 previousFromWorld;
  uniform float enableHistory;
  vec3 compressLight(vec3 light){
    vec3 e=clamp(light,vec3(.0),vec3(127.));
    return sqrt(e/(1.+e));
  }
  vec3 expandLight(vec3 e){
    vec3 v=e*e;
    return v/max(vec3(.0078),1.-v);
  }
  vec4 previousPoint(float d,float z,float coverage){
    // Both projection matrices are unjittered. Recover camera travel from
    // depth and add the old world-space position relative to the current
    // one. The water masks the submerged portion of the dry velocity pass.
    vec4 old=previousFromHere*vec4(screen*2.-1.,d*2.-1.,1.);
    vec3 delta=texture2D(displacement,screen).xyz*coverage;
    return old+previousFromWorld*vec4(delta/max(.001,z),0.);
  }
`

/** Integrate the shutter and aperture together. All colour operations
 * here are in scene linear HDR, before bloom and the display transform. */
export const shutter=optics+`
  uniform sampler2D resolved;
  uniform sampler2D surfaces;
  uniform float exposureFraction;
  uniform vec2 glass;
  float coc(float z){
    return min(6.6,max(.0,abs(1./max(.11,z)-glass.x)-.048)*glass.y/texel.y);
  }
  void main(){
    vec4 center=texture2D(resolved,screen);
    float z=center.w;
    vec3 c=expandLight(center.rgb);
    float radius=coc(z);
    vec2 stroke=vec2(0.);
    if(exposureFraction>.0){
      float d=texture2D(cameraDepth,screen).r;
      float cover=texture2D(surfaces,screen).a;
      vec4 old=previousPoint(d,z,cover);
      vec2 pixels=(old.xy/max(.0001,old.w)*.5+.5-screen)/texel;
      float speed=length(pixels);
      float amount=smoothstep(.86,3.54,speed)*(1.-smoothstep(.067,.195,speed*texel.y));
      float maxTravel=.016/texel.y;
      float lengthHere=min(maxTravel,speed*exposureFraction);
      stroke=pixels*(amount*lengthHere/max(.001,speed))*step(.001,old.w);
    }
    float travel=length(stroke);
    if(radius<.412&&travel<.616){
      gl_FragColor=vec4(c,1.);
      return;
    }
    float seed=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec2 axis=vec2(cos(seed*6.283),sin(seed*6.283));
    float weight=1.;
    int count=radius>.63||travel>8.?12:6;
    for(int i=0;i<12;i++){
      if(i>=count)break;
      float k=(float(i)+.5)/float(count);
      vec2 disc=axis*sqrt(fract(k+.5))*radius;
      vec2 offset=(disc+stroke*(k-.5))*texel;
      vec4 tap=texture2D(resolved,screen+offset);
      // Do not drag a foreground animal across a distant sky silhouette,
      // or blur high-contrast water highlights over the snout of a drinker.
      float gap=abs(tap.w-z)/max(.26,min(tap.w,z));
      float near=1.-smoothstep(.026,.143,gap);
      float allow=tap.w<z?smoothstep(.0,.56+length(disc),coc(tap.w)):1.;
      float dof=smoothstep(.37,1.53,radius)*(1.-smoothstep(.71,2.1,travel));
      float w=mix(near,allow,dof)*(1.-.411*abs(2.*k-1.));
      c+=expandLight(tap.rgb)*w;
      weight+=w;
      axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
    }
    gl_FragColor=vec4(c/weight,1.);
  }
`
