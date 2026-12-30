// Two differently refracted sets of wave ridges. Both the underwater camera
// and the view through the surface sample these in bed coordinates.
export const caustics=`
  float refractedLight(vec3 bed,float time,float depth){
    vec2 p=bed.xz+bed.y*sunDirection.xz*.715;
    vec2 shear=texture2D(worldNoise,p*.096+time*vec2(.0162,-.0093)).ba-.5;
    p+=shear*.219;
    vec2 q=vec2(dot(p,vec2(.176,-.04)),dot(p,vec2(.04,.176)));
    vec3 n=texture2D(worldNoise,q*.42-vec2(.023,.0023)*time).gab;
    vec3 m=texture2D(worldNoise,q.yx*.37+vec2(.009,-.017)*time+shear*.061).gab;
    float line=abs(n.x-.477+.107*(m.z-.5)+.113*(n.y-.5));
    float seam=abs(m.x-.492+.078*(n.z-.5));
    float arc=exp(-19.*line)+exp(-24.*seam);
    float spots=.367+n.b*.56+.48*m.y;
    float glow=pow(arc*spots,1.161)*.69-.12;
    return glow*exp(-.267*depth)*smoothstep(.0,.32,depth)*(1.-airClock.z*.94);
  }
`

// The same raindrops perturb shallow pools on land and the flowing river.
export const rings=`
  vec2 raindrops(vec2 p){
    vec2 cell=floor(p);
    float random=texture2D(worldNoise,(cell+.5)/384.).r;
    float age=fract(airClock.x*1.68+random*127.);
    vec2 offset=fract(p)-.29-vec2(fract(random*5.18),fract(random*29.57))*.42;
    float d=length(offset);
    float crest=d-.264*age;
    float wave=sin(crest*105.)*exp(-abs(crest)*38.)*(1.-age);
    return offset*wave/(d+.03);
  }
`
