import {cloudSpan,cloudHeight} from './cumulus.ts'

// Both the view and the sunlight march the same low deck. At oblique
// angles the distance between two fixed altitude slices can exceed the
// size of a cumulus. Take shorter steps there and remove eddies smaller
// than the interval before converting humidity to optical density.
export const deck=`
  uniform highp sampler3D cloudVolume;
  const vec3 shape=1./vec3(${cloudSpan}.,${cloudHeight}.,${cloudSpan}.);
  const float deckHeight=${cloudHeight}.;
  const int cloudLimit=57;
  const float opaqueDepth=7.6;
  float cloudThreshold(){return .524-.113*airClock.z;}
  const float logGap=.027;
  const float shellRatio=exp2(logGap);
  const float shellSize=(shellRatio-1.)*inversesqrt(shellRatio);
  vec3 cloudBase(vec3 eye,vec3 ray,float h){
    return eye+vec3(-302.,.0,532.)+ray*((314.-eye.y)/h)-vec3(1.71,.0,.427)*airClock.x;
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
  // A rain front fills the spaces between towers. Humidity follows
  // broad advected waves and the underside remains darker than the tops.
  float convection(vec4 gas,float z,float threshold){
    float fair=.426*(gas.r-.573)+.437*(gas.g-.51)+.268*(gas.b-.469)+.128*(gas.a-.492);
    fair-=.087*smoothstep(.33,.86,z);
    float source=.67*gas.g+.237*gas.b+.093*gas.a;
    float rain=source-.947+.444*airClock.z-.281*smoothstep(.22,.96,z);
    return max(fair,rain)+(.511-threshold);
  }
  float cloudMass(vec3 p,float z,float threshold,float lod,out vec3 uv){
    uv=vec3(p.x*shape.x+.373,z,p.z*shape.z+.829);
    vec4 base=textureLod(cloudVolume,uv,max(.0,lod-1.09));
    float load=convection(base,z,threshold);
    if(load<-.146)return .0;
    float time=airClock.x;
    vec3 warp=vec3(.146,-time*.002238,.191)+(base.gba-.5)*.043;
    vec3 q=uv*vec3(2.31,.871,2.31)+warp;
    vec3 curl=textureLod(cloudVolume,q,max(.0,lod-.592)).gba;
    load+=.204*(curl.x-.5)+.184*(curl.y-.441)+.087*(curl.z-.48);
    float detail=1.-smoothstep(1.34,2.72,lod);
    if(detail>.012&&load>-.113&&load<.192){
      vec3 grain=textureLod(cloudVolume,q*3.47+curl.zxy*.039-vec3(time*.00211,.0,.0),max(0.,lod-.06)).gba;
      load+=detail*(.097*(grain.y-.5)+.076*(grain.z-.5));
    }
    float ramp=smoothstep(.012,.148,z)*(1.-smoothstep(.714,.962,z));
    return ramp*smoothstep(-.057,.154,load);
  }
  float opticalStep(float distanceHere){
    return distanceHere*mix(.0277,.0462,airClock.z);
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
    vec4 block=textureLod(cloudVolume,uv+sunDirection*shape*separation,mip);
    float cover=convection(block,h,threshold);
    return smoothstep(-.079,.157,cover)*smoothstep(.0,.131,h);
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
      // Three increasingly wide samples toward the source. Lower
      // orders of scattering are attenuated faster inside a tower.
      float bulk=.653*towardSun(uv,z,17.,threshold,.0);
      bulk+=1.62*towardSun(uv,z,63.,threshold,.83);
      bulk+=3.118*towardSun(uv,z,157.,threshold,1.73);
      vec3 beam=exp(-bulk*vec3(1.,.488,.163));
      float exposure=dot(beam,vec3(.544,.279,.177));
      float fill=(.239+.342*exposure+.571*z)*(.91-.201*storm);
      vec3 ambient=mix(horizon*.45,zenith,.61)*fill*vec3(.846,.949,1.116);
      float gain=phase*beam.x+.162*beam.y+.112*beam.z*(.162+1.113*z);
      vec3 direct=sunPower*(gain/(1.+1.133*gain))*(1.-storm*.58);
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
