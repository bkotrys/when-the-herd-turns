import * as T from 'three'
import { clamp, hash, mix, smooth } from '../math.ts'

/** Tileable density volume built from five superimposed fields.
 * The noise is shared by the overcast layer and the volcanic column. */
export function density(){
  const n=64,count=n*n*n
  const pixels=new Uint8Array(count*4)
  function channel(size:number,seed:number){
    const data=new Float32Array(count)
    const grid=new Float32Array((size+1)**3)
    const width=size+1,plane=width*width
    for(let k=0;k<=size;k++)for(let j=0;j<=size;j++)for(let i=0;i<=size;i++){
      grid[i+width*j+plane*k]=hash(i%size,j%size,Math.imul(seed+k%size,214013))
    }
    const index=new Uint8Array(n),blend=new Float32Array(n)
    for(let i=0;i<n;i++){
      const u=size*i/n
      index[i]=u
      blend[i]=smooth(0,1,u-index[i])
    }
    let at=0
    for(let k=0;k<n;k++)for(let j=0;j<n;j++){
      const row=index[k]*plane+index[j]*width
      const v=blend[j],w=blend[k]
      for(let i=0;i<n;i++){
        const s=index[i]+row,u=blend[i],t=s+plane
        const a=mix(grid[s],grid[s+1],u)
        const b=mix(grid[s+width],grid[s+width+1],u)
        const c=mix(grid[t],grid[t+1],u)
        const d=mix(grid[t+width],grid[t+width+1],u)
        data[at++]=mix(mix(a,b,v),mix(c,d,v),w)
      }
    }
    return data
  }
  const cover=channel(4,627),wave=channel(7,853),pock=channel(13,165)
  const tuft=channel(23,471),dust=channel(39,81)
  for(let i=0;i<count;i++){
    const a=cover[i],b=wave[i],c=pock[i],d=tuft[i],e=dust[i]
    pixels[i*4]=clamp(a*.502+b*.294+c*.143+d*.061)*255
    pixels[i*4+1]=(c*.51+d*.32+e*.17)*255
    pixels[i*4+2]=(d*.519+e*.481)*255
    pixels[i*4+3]=255*(1.-Math.abs(2*b-1)*.52-Math.abs(2*c-1)*.28-Math.abs(2*d-1)*.2)
  }
  const volume=new T.Data3DTexture(pixels,n,n,n)
  volume.wrapS=volume.wrapT=volume.wrapR=T.RepeatWrapping
  volume.minFilter=volume.magFilter=T.LinearFilter
  volume.unpackAlignment=1
  volume.needsUpdate=true
  return volume
}

// Both views of the deck integrate the same twelve altitude samples.
// Including the smaller eddies here keeps a gap in a glowing edge from
// casting a solid shadow over the ground.
export const deck=`
  uniform highp sampler3D densityVolume;
  const vec3 shape=vec3(.000587,.001094,.000587);
  vec3 cloudBase(vec3 eye,vec3 ray,float h){
    return eye+ray*((314.-eye.y)/h)-vec3(1.71,.0,.427)*airClock.x;
  }
  float cloudRange(float y){
    return smoothstep(.018,.317,y)*.788+.212*smoothstep(.0,.081,y);
  }
  float cloudMass(vec3 p,float z,float threshold,out vec3 uv,out float edge){
    float time=airClock.x;
    uv=p*shape+vec3(.373,.185,.829);
    vec4 base=texture(densityVolume,uv);
    vec4 curl=texture(densityVolume,uv*3.07+vec3(.146,-time*.002238,.191)+(base.gba-.5)*.064);
    float billow=.717*base.r+.136*base.g+.08*curl.g+.067*curl.a;
    edge=(1.-smoothstep(.21,.98,z))*.158+smoothstep(.62,1.,z)*.037;
    float load=(billow+edge-threshold)*smoothstep(.0,.13,z);
    if(load<-.073)return .0;
    vec3 grain=texture(densityVolume,uv*11.37+curl.agr*.122-vec3(time*.0041,.0,.0)).gab;
    load+=.131*(grain.x-.5)+.108*(curl.z-.5)+.046*(grain.y-.529);
    return clamp(load*6.21,.0,1.);
  }
`
export const clouds=deck+`
  // A low deck of cumulus. Accumulate extinction and inscattered sky light
  // front to back along the actual ray. A second sample towards the key
  // makes the edges light up while the underside remains in shade.
  vec3 cloudsAbove(vec3 dir,vec3 sky){
    float y=dir.y;
    if(y<.016)return sky;
    float storm=airClock.z;
    float h=clamp(y,.064,1.);
    float cosine=max(dot(dir,sunDirection),0.);
    float forward=pow(cosine,5.)*.46+pow(cosine,32.)*2.7;
    vec3 bottom=cloudBase(cameraPosition,dir,h);
    float threshold=.693-.185*storm;
    vec3 stepCloud=dir*(14.4/h);
    vec3 scatter=vec3(.0);
    float transmit=1.;
    float path=mix(1.,1.4,storm)*min(3.,1./h);
    for(int i=0;i<12;i++){
      float f=float(i)+.5;
      float z=f/12.;
      vec3 uv;
      float edge;
      float mass=cloudMass(bottom+stepCloud*f,z,threshold,uv,edge);
      if(mass<=.0)continue;
      float through=exp(-mass*path*.617);
      vec3 lightUV=uv+sunDirection*shape*93.;
      vec4 lit=texture(densityVolume,lightUV);
      float curtain=clamp((lit.r*.729+lit.g*.229+.024+edge-threshold)*4.84,0.,1.);
      float reveal=mix(1.,exp(-curtain*2.14),.92-.59*sunDirection.y*z);
      float scattered=(.31+.46*reveal+.396*z)*(.991-.54*storm);
      vec3 ambient=mix(horizon*.68,zenith,.45)*scattered;
      vec3 direct=sunPower*(.027+.262*reveal+.13*z)*(.586+.49*forward);
      vec3 col=ambient+direct*(1.-storm*.64);
      col+=vec3(.54,.65,1.)*airClock.w*(.236+.69*reveal);
      scatter+=transmit*col*(1.-through);
      transmit*=through;
      if(transmit<.019)break;
    }
    float range=cloudRange(y);
    vec3 radiance=scatter+transmit*sky;
    return mix(sky,radiance,range);
  }
`
