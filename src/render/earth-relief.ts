// The scans are centred on the physical ground. Trace in the tangent
// plane of the slope. The measured height and the normal, colour and
// roughness samples must all move by the same amount under a low lens.
export const profileTrace=`
  vec3 lateral(vec3 n,vec3 direction){
    float facing=dot(direction,n);
    return (direction-n*facing)*(smoothstep(.043,.223,facing)/max(.156,facing));
  }
  vec2 traceSoil(highp sampler2DArray field,vec2 uv,float id,vec2 span,vec2 dx,vec2 dy){
    float level=.5;
    float previous=1.-textureGrad(field,vec3(uv+.5*span,id),dx,dy).a;
    const float stepSize=1./7.;
    for(int i=1;i<=7;i++){
      level=.5-float(i)*stepSize;
      float h=textureGrad(field,vec3(uv+level*span,id),dx,dy).a-.5;
      float gap=level-h;
      if(gap<=.0){
        level+=stepSize*clamp(-gap/max(.00001,previous-gap),0.,1.);
        break;
      }
      previous=gap;
    }
    return uv+level*span;
  }

`

export const earthRelief=profileTrace+`
  struct SoilSample {vec3 col;vec2 grad;float friction;float elevation;};
  SoilSample sampleSoil(vec2 points,float id,vec2 span,float share){
    vec2 dx=dFdx(points),dy=dFdy(points);
    // Take derivatives in the whole quad, even at layer boundaries.
    // combine() preserves exact 0 and 1 weights, so a hidden bed
    // contributes neither its height nor its surface attributes.
    if(share<=0.)return SoilSample(vec3(.0),vec2(.0),.0,.0);
    float weight=smoothstep(.047,.421,share);
    if(weight>.001&&dot(span,span)>1.e-9){
      points=traceSoil(relief,points,id,span*weight,dx,dy);
    }
    vec3 c=textureGrad(earth,vec3(points,id),dx,dy).rgb;
    vec4 n=textureGrad(relief,vec3(points,id),dx,dy);
    return SoilSample(c,n.rg*vec2(2.,-2.)+vec2(-1.,1.),n.b,n.a-.5);
  }
  SoilSample combine(SoilSample a,SoilSample b,float t){
    // Partially bury the lower layer where stones break through silt
    // and leaves sit on top of the soil. Preserve pure end materials.
    float w=clamp(t+(b.elevation-a.elevation)*(1.36*t*(1.-t)),.0,1.);
    return SoilSample(mix(a.col,b.col,w),mix(a.grad,b.grad,w),
                      mix(a.friction,b.friction,w),mix(a.elevation,b.elevation,w));
  }
`

// A footprint moves the plane of the finer material below it. Stick to
// the same pressure and rim channels used by the trampling animation.
export const printRelief=`
  float stepProfile(vec2 uv){
    return dot(textureLod(footprintMap,uv,0.).rg,vec2(-1.,.291));
  }
  float trackHeight(vec2 uv,vec2 ray){
    float centre=stepProfile(uv);
    // At an unpressed point only a lip above ground can intercept the
    // ray. A deeper part of the footprint behind the surface cannot.
    if(abs(centre)<.003&&stepProfile(uv+ray*.15)<.003)return .0;
    float previous=.31-stepProfile(uv+.31*ray);
    float level=.31;
    const float stepSize=1.31/8.;
    for(int i=1;i<=8;i++){
      level=.31-float(i)*stepSize;
      float gap=level-stepProfile(uv+ray*level);
      if(gap<=.0){
        level+=stepSize*clamp(-gap/max(.00001,previous-gap),0.,1.);
        break;
      }
      previous=gap;
    }
    return level;
  }
  float stepShadow(vec2 uv,vec2 sunRay,float height){
    float block=.0;
    for(int i=1;i<=5;i++){
      float r=float(i);
      float t=.05*r*r;
      if(height+t>.304)break;
      float above=stepProfile(uv+t*sunRay)-height-t;
      block=max(block,smoothstep(.026,.283,above));
    }
    return 1.-.682*block;
  }
`
