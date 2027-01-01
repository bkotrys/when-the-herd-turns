// Both the view and the sunlight march the same low deck. At oblique
// angles the distance between two fixed altitude slices can exceed the
// size of a cumulus. Take shorter steps there and remove eddies smaller
// than the interval before converting humidity to optical density.
export const deck=`
  uniform highp sampler3D densityVolume;
  const vec3 shape=vec3(.000587,.000826,.000587);
  const float deckHeight=236.8;
  const int cloudLimit=57;
  const float opaqueDepth=7.6;
  float cloudThreshold(){return .683-.185*airClock.z;}
  const float logGap=.027;
  const float shellRatio=exp2(logGap);
  const float shellSize=(shellRatio-1.)*inversesqrt(shellRatio);
  vec3 cloudBase(vec3 eye,vec3 ray,float h){
    return eye+vec3(-222.,.0,162.)+ray*((314.-eye.y)/h)-vec3(1.71,.0,.427)*airClock.x;
  }
  float cloudRange(float y){
    return smoothstep(.018,.317,y)*.788+.212*smoothstep(.016,.081,y);
  }
  // Anchor the integration intervals to planes of equal distance along
  // a ray. Adjacent rays stay on the same shells as they approach the
  // horizon. A camera advancing towards a cloud reuses those shells.
  vec3 cloudShell(vec3 eye,vec3 ray,float h){
    float start=max(176.,471.+dot(eye,ray)+(314.-eye.y)/h);
    float first=ceil(log2(start)/logGap)*logGap;
    return vec3(start,exp2(first),first+log2(shellSize/14.43));
  }
  float cloudOutline(float z){
    float crown=1.-smoothstep(.218,.969,z);
    return .151*crown-.147*smoothstep(.673,1.,z)-.112*(1.-smoothstep(.0,.119,z));
  }
  float cloudMass(vec3 p,float z,float threshold,float lod,out vec3 uv){
    uv=p*shape+vec3(.373,.277,.829);
    vec4 base=textureLod(densityVolume,uv,max(.0,lod-2.16));
    float load=.658*base.r+.096*base.g+.246*base.b+cloudOutline(z)-threshold;
    if(load<-.103)return .0;
    float time=airClock.x;
    vec3 warp=vec3(.146,-time*.002238,.191)+(base.gba-.5)*.064;
    vec4 curl=textureLod(densityVolume,uv*3.07+warp,max(.0,lod-1.21));
    load+=.061*(curl.g-.5)+.09*(curl.a-.5)+.119*(curl.b-.5);
    float detail=1.-smoothstep(1.04,2.53,lod);
    if(detail>.012&&load>-.064&&load<.214){
      vec3 grain=textureLod(densityVolume,uv*11.37+curl.agr*.122-vec3(time*.0041,.0,.0),max(0.,lod-.59)).gab;
      load+=detail*(.128*(grain.x-.5)+.069*(grain.y-.5));
    }
    float ramp=smoothstep(.0,.124,z)*(1.-smoothstep(.937,1.,z));
    return ramp*smoothstep(-.019,.176,load);
  }
  float opticalStep(float distanceHere){
    return distanceHere*mix(.028,.044,airClock.z);
  }
  float parcel(vec3 bottom,vec3 ray,float h,float threshold,inout vec3 shell,out vec3 uv,out float altitude){
    float t=shell.y-shell.x;
    float lod=shell.z;
    float interval=shell.y*shellSize;
    shell.y*=shellRatio;
    shell.z+=logGap;
    altitude=t*h/deckHeight;
    if(altitude>=1.)return .0;
    return cloudMass(bottom+ray*t,altitude,threshold,lod,uv)*opticalStep(interval);
  }
`
export const clouds=deck+`
  float towardSun(vec3 uv,float z,float separation,float threshold,float mip){
    float h=z+sunDirection.y*(separation/deckHeight);
    if(h>=1.)return .0;
    vec4 block=textureLod(densityVolume,uv+sunDirection*shape*separation,mip);
    float cover=.658*block.r+.096*block.g+.246*block.b+cloudOutline(h)-threshold;
    return smoothstep(-.046,.191,cover);
  }
  float dropletPhase(float mu,float g){
    float ss=g*g;
    float d=1.+ss-2.*g*mu;
    return .07957747*(1.-ss)*inversesqrt(d)/d;
  }
  vec3 cloudsAbove(vec3 eye,vec3 dir,vec3 sky){
    float y=dir.y;
    if(y<.016)return sky;
    float storm=airClock.z;
    float h=y;
    float cosine=clamp(dot(dir,sunDirection),-1.,1.);
    float phase=.691*dropletPhase(cosine,.576)+.228*dropletPhase(cosine,-.312)+.081*dropletPhase(cosine,.847);
    vec3 bottom=cloudBase(eye,dir,h);
    float threshold=cloudThreshold();
    vec3 shell=cloudShell(eye,dir,h);
    vec3 scatter=vec3(.0);
    float transmit=1.;
    for(int i=0;i<cloudLimit;i++){
      vec3 uv;
      float z;
      float depth=parcel(bottom,dir,h,threshold,shell,uv,z);
      if(z>=1.)break;
      if(depth<=.0)continue;
      float through=exp(-depth);
      float bulk=.64*towardSun(uv,z,18.,threshold,.0);
      bulk+=1.38*towardSun(uv,z,56.,threshold,.39);
      bulk+=2.76*towardSun(uv,z,137.,threshold,1.14);
      vec3 beam=exp(-bulk*vec3(1.,.33,.092));
      float exposure=dot(beam,vec3(.544,.279,.177));
      float fill=(.163+.374*exposure+.764*z)*(.99-.263*storm);
      vec3 ambient=mix(horizon*.62,zenith,.45)*fill;
      float gain=phase*beam.x+.11*beam.y+.13*beam.z*(.216+1.11*z);
      vec3 direct=sunPower*(gain/(1.+1.172*gain))*(1.-storm*.514);
      vec3 col=ambient+direct;
      col+=vec3(.54,.65,1.)*airClock.w*(.236+.69*exposure);
      scatter+=transmit*col*(1.-through);
      transmit*=through;
      if(transmit<exp(-opaqueDepth))break;
    }
    // The distant overcast is seen through a longer column of rain.
    // Luminous horizon light softens the dark lower edge of the deck.
    float horizonAir=storm*exp(-y*6.4);
    vec3 cell=mix(scatter,(1.-transmit)*horizon*.573,horizonAir)+transmit*sky;
    return mix(sky,cell,cloudRange(y));
  }
`
