import {mountainSource} from './hill-light.ts'

// Moist air is lifted inland by the highlands. Trace only the shallow
// altitude range occupied by the scud. The layer remains fixed in space
// when the observer flies past the foreground trees or over a waterfall.
export const mountainCloud=mountainSource+`
  uniform highp sampler3D densityVolume;
  layout(location=1) out highp vec4 bankLight;
  vec4 bankAlong(vec3 eye,vec3 ray,float travel){
    float limit=min(883.,travel);
    float h=eye.y+limit*ray.y;
    if(limit<=94.||max(h,eye.y)<18.||min(h,eye.y)>211.)return vec4(.0);
    float storm=airClock.z;
    float dusk=1.-smoothstep(.17,.55,sunDirection.y);
    float vapour=.106+.433*moisture.x+.285*dusk+.284*storm;
    float scatter=max(.0,dot(ray,sunDirection));
    float lobe=.043+.029*pow(scatter,3.)+.084*pow(scatter,17.);
    vec3 light=vec3(.0);
    float through=1.;
    vec2 drift=.931*windTravel+vec2(.746,.112)*airClock.x;
    float t=94.;
    // Use fixed bins across all depths of a ray. A ridge entering the
    // last bin may shorten it but cannot displace the air in front.
    for(int i=0;i<24;i++,t+=33.){
      if(t>=limit)break;
      vec3 p=eye+ray*(t+16.5);
      if(p.y<16.||p.y>212.)continue;
      float radius=length(p.xz);
      if(radius<157.)continue;
      float upland=smoothstep(223.,438.,radius);
      float openSea=smoothstep(252.,463.,p.x);
      float base=69.+45.*upland-16.*storm-13.*dusk-32.*openSea;
      float rangeY=(p.y-base)/mix(23.,17.,openSea);
      if(abs(rangeY)>2.61)continue;
      vec3 sampleAt=vec3(p.x-drift.x,p.y*2.7,p.z-drift.y)*.00177;
      vec4 body=textureLod(densityVolume,sampleAt,.0);
      float centre=rangeY+1.53*(body.r-.5)+.52*(body.g-.5);
      float support=exp(-1.892*centre*centre);
      float curls=.45*body.r+.28*body.b+.27*body.g;
      float load=(.126+.89*support)*smoothstep(.372,.721,curls);
      if(load<.043)continue;
      vec3 thread=textureLod(densityVolume,3.187*sampleAt+.121*body.gba-vec3(.0,airClock.x*.0024,.0),.0).gba;
      float grain=dot(thread,vec3(.281,.357,.362));
      float mass=smoothstep(.136,.533,load+.465*(grain-.417));
      mass*=smoothstep(188.,312.,radius)*(1.-.823*openSea)*(1.-smoothstep(.12,1.623,abs(centre)));
      mass*=smoothstep(25.,55.,p.y)*(1.-smoothstep(1.86,2.565,abs(rangeY)));
      if(mass<=.001)continue;
      float ds=min(33.,limit-t);
      float opacity=1.-exp(-vapour*mass*ds*.0102);
      // The mountain itself interrupts the key light. A second tap
      // follows the light across the gap to the opposite ridge.
      vec3 a=p+sunDirection*36.;
      vec3 b=p+sunDirection*124.;
      float shade=min(a.y-mountainHeight(mountainUV(a.xz)),b.y-mountainHeight(mountainUV(b.xz)));
      float sunlight=(.18+.82*smoothstep(-13.,12.,shade))*cloudSun(p);
      vec3 ambient=mix(zenith*.626,horizon*.775,.511);
      vec3 colour=ambient*(.933+.23*centre)+sunPower*sunlight*lobe*(1.343-.641*mass);
      light+=through*opacity*colour;
      through*=1.-opacity;
    }
    return vec4(light,1.-through);
  }
`

// A separate confidence interval for the far layer keeps a luminous
// thread behind the branches. Local fog is integrated over just 62 m.
export const gatherBank=`
  uniform sampler2D bankBuffer;
  vec3 layerCloud(vec3 c,float z){
    if(z<49.)return c;
    vec2 size=vec2(textureSize(bankBuffer,0));
    vec2 q=screen*size-.5;
    vec2 f=fract(q);
    vec4 sum=vec4(0.);
    float total=.0;
    for(int i=0;i<4;i++){
      vec2 side=vec2(float(i&1),float(i>>1));
      vec2 uv=(floor(q)+side+.5)/size;
      vec2 k=mix(1.-f,f,side);
      float other=perspectiveDepth(uv,textureLod(cameraDepth,uv,0.).x);
      float delta=(min(z,830.)-min(other,830.))/(3.+.16*min(z,other));
      float weight=(k.x*k.y+.017)/(1.+delta*delta);
      total+=weight;
      sum+=weight*textureLod(bankBuffer,uv,.0);
    }
    vec4 layer=sum/max(.017,total);
    return c*(1.-layer.w)+layer.rgb;
  }
`
