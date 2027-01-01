export const granite=`
  uniform highp sampler2DArray stratum;
  uniform highp sampler2DArray fracture;
  // A boulder can fill the frame. The scan supplies large forms and stains.
  // Blend the three faces of the cliff material for the smaller fractures.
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
