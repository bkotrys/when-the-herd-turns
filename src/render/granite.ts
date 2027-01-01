import {profileTrace} from './earth-relief.ts'

const layers=`
  uniform highp sampler2DArray stratum;
  uniform highp sampler2DArray fracture;
`

// A tilted slab can fill the frame. Project along all three axes and
// combine slope vectors in world space before removing the normal part.
// This keeps strata continuous around the corners of the original scan.
export const granite=layers+`
  vec3 planeDetail(vec2 p,out vec3 n){
    n=texture(fracture,vec3(p,4.)).rgb;
    n.xy=n.xy*vec2(2.,-2.)+vec2(-1.,1.);
    return texture(stratum,vec3(p,4.)).rgb;
  }
  vec3 granite(vec3 p,vec3 n,out vec3 bump,out float rough){
    vec3 w=n*n;
    w*=w;
    w/=dot(w,vec3(1.));
    vec3 a,b,c;
    vec3 tex=planeDetail(p.zy,a)*w.x;
    tex+=planeDetail(p.xz,b)*w.y;
    tex+=planeDetail(p.xy,c)*w.z;
    vec3 g=vec3(.0,a.yx)*w.x+vec3(b.x,.0,b.y)*w.y+vec3(c.xy,.0)*w.z;
    bump=g-n*dot(n,g);
    rough=dot(w,vec3(a.z,b.z,c.z));
    return tex;
  }
`

// At arm's length the same scan supplies relief and crevice shading.
// Do not march a second, nearly invisible face at a steep angle. Read
// derivatives outside the branch so grazing views retain their mip level.
export const weatheredStone=layers+profileTrace+`
  vec3 joint(vec2 p,vec2 ray,vec2 dx,vec2 dy,float weight,out vec4 n){
    if(weight<.001){
      n=vec4(.0);
      return vec3(.0);
    }
    if(dot(ray,ray)>1.e-9&&weight>.046)
      p=traceSoil(fracture,p,4.,ray*smoothstep(.046,.43,weight),dx,dy);
    n=textureGrad(fracture,vec3(p,4.),dx,dy);
    n.xy=n.xy*vec2(2.,-2.)+vec2(-1.,1.);
    return textureGrad(stratum,vec3(p,4.),dx,dy).rgb;
  }
  vec3 splitRock(vec3 p,vec3 dx,vec3 dy,vec3 n,vec3 ray,out vec3 bump,out vec2 grain){
    vec3 w=n*n;
    w*=w;
    w/=dot(w,vec3(1.));
    vec4 a,b,c;
    vec3 tex=joint(p.zy,ray.zy,dx.zy,dy.zy,w.x,a)*w.x;
    tex+=joint(p.xz,ray.xz,dx.xz,dy.xz,w.y,b)*w.y;
    tex+=joint(p.xy,ray.xy,dx.xy,dy.xy,w.z,c)*w.z;
    vec3 g=vec3(.0,a.yx)*w.x+vec3(b.x,.0,b.y)*w.y+vec3(c.xy,.0)*w.z;
    bump=g-n*dot(n,g);
    grain=a.zw*w.x+b.zw*w.y+c.zw*w.z;
    return tex;
  }
`
