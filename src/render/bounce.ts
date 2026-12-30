// Near-field diffuse exchange. Each neighbour can remove part of the
// sky and, if its front faces the receiver, return some of its radiance.
// This reads the *current* HDR image before the bounce and the material
// buffer, never a tone-mapped image or the preceding frame.
export const ambient=`
  uniform sampler2D diffuseBuffer;
  uniform float exchange;

  vec3 incoming(vec2 uv,vec3 v,float d){
    vec4 m=textureLod(geometryBuffer,uv,0.);
    if(m.a<.535)return vec3(.0);
    float facing=dot(unfold(m.xy),-v)/max(.0001,d);
    if(facing<=.0)return vec3(.0);
    vec4 hit=textureLod(source,uv,0.);
    if(hit.a<.99)return vec3(.0);
    // Specular highlights are view-dependent. Bound the available
    // energy by an upper estimate of diffuse exitance under full sun.
    vec3 kd=textureLod(diffuseBuffer,uv,0.).rgb;
    vec3 incident=.31831*sunPower+indirectUpper+indirectLower+.03;
    vec3 colour=min(hit.rgb,kd*kd*incident);
    return colour*smoothstep(.0,.68,facing);
  }

  vec3 contact(vec3 c,vec3 p,float z,float jitter,float solid){
    vec3 dx=dFdx(p),dy=dFdy(p);
    if(z>69.||length(dx)+length(dy)>z*texel.y*12.)return c;
    vec3 plane=cross(dx,dy);
    vec3 n=plane*inversesqrt(max(1.e-24,dot(plane,plane)));
    float radius=.17+.92*smoothstep(1.,23.,z);
    float projected=min(.218,radius/(.93*z));
    vec2 axis=vec2(cos(jitter*6.283),sin(jitter*6.283));
    float strength=solid>.99?exchange*(1.-smoothstep(10.,23.,z)):0.;
    float occlusion=0.;
    vec3 returned=vec3(.0);
    for(int i=0;i<10;i++){
      float k=float(i)*.1+.079;
      vec2 offset=axis*max(2.*texel.y,projected*k*k)*vec2(texel.x/texel.y,1.);
      vec2 uv=screen+offset;
      axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
      if(marginAt(uv)<.0)continue;
      vec3 other=fromDepth(uv,textureLod(cameraDepth,uv,0.).r);
      vec3 v=other-p;
      float d=length(v);
      float bias=.0028+.00043*z;
      float facing=max(.0,(dot(n,v)-bias)/(d+.0001)-.047);
      float w=facing*(1.-smoothstep(.0,1.21*radius,d));
      occlusion+=w;
      if(strength>.001&&w>.003) returned+=w*incoming(uv,v,d);
    }
    float shade=(1.-smoothstep(34.,69.,z))*min(.49,occlusion*.215);
    // The free surface transmits and reflects. Its bottom and the
    // animals in it have their own contact shadows in the water pass.
    if(solid<.99)return c*(1.-.269*shade);
    if(strength<.001||shade<.0001)return c*(1.-shade);
    vec4 material=textureLod(diffuseBuffer,screen,0.);
    vec3 kd=material.rgb*material.rgb;
    // Ambient occlusion primarily masks the indirect component. Keep
    // a small amount on sunlit points to retain thin contact detail.
    float room=1.-mix(1.,.32+.68*material.a,strength)*shade;
    vec3 reflected=kd*returned*(shade/max(.001,occlusion));
    return c*room+strength*reflected;
  }
`
