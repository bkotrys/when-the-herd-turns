import * as T from 'three'
import { mountainSource } from './hill-light.ts'
import { plumeBase } from './divide.ts'
import { volcano } from '../terrain.ts'
import { skyParams, type Sky } from './sky.ts'
import { probe } from './radiance.ts'

const vertexShader=`
  varying vec3 entry;
  void main(){
    entry=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(entry,1.);
  }`

const fragmentShader=skyParams+probe+mountainSource+`
  varying vec3 entry;
  uniform highp sampler3D densityVolume;
  uniform vec3 summit;
  uniform vec3 extent;
  uniform vec3 centre;
  // A continuous column rises out of the cone, folding in the wind.
  // Time drives the moving density rather than moving the whole plume.
  void main(){
    vec3 ray=normalize(entry-cameraPosition);
    vec3 surround=indirectLight(-ray)*skyTint(-ray,valleyLight(summit));
    vec3 inv=1./(ray+vec3(.0000001));
    vec3 next=(centre-entry+sign(inv)*extent)*inv;
    float path=min(min(next.x,next.y),next.z);
    float ash=windFlux.w;
    float height=124.+132.*ash;
    if(path<.1||entry.y>summit.y+height&&ray.y>=.0)discard;
    float sec=airClock.x;
    vec3 weather=vec3(3.21,6.51,.91)*sec;
    float jitter=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float stepLen=path/43.;
    float through=1.;
    float visible=1.;
    vec3 light=vec3(0.);
    for(int i=0;i<43;i++){
      vec3 p=entry-summit+ray*((float(i)+.421+.287*jitter)*stepLen);
      if(p.y<.0||p.y>=height)continue;
      // The box can begin in front of the cone. Stop at the near lip,
      // otherwise the column is visible through the wall of the crater.
      if(p.y<29.&&dot(p.xz,p.xz)<86.*86.){
        float clearance=summit.y+p.y-mountainHeight(mountainUV(p.xz+summit.xz));
        visible=min(visible,smoothstep(-3.1,2.4,clearance));
        if(visible<.006)break;
      }
      float u=p.y/height;
      float jet=sin(.111*p.y-.874*sec)+.73*sin(.23*p.y-1.621*sec);
      vec2 bend=vec2(.126,.079)*p.y;
      bend+=p.y*p.y*vec2(.00631,.00251)/(1.+ash*1.52);
      bend+=sin(.061*p.y+vec2(.116,.177)*sec)*u*9.41;
      float stem=7.6+ash*6.4+p.y*(.147+.093*ash)+jet*(.57+.025*p.y);
      vec2 d=p.xz-bend;
      if(dot(d,d)>stem*stem*5.2)continue;
      vec3 where=(p-weather)*.00417+vec3(.511,.137,.941);
      vec4 puff=textureLod(densityVolume,where,.0);
      vec4 shreds=textureLod(densityVolume,where*2.114+vec3(.033,-sec*.00267,.411)+puff.gba*.079,.0);
      d+=stem*(puff.gb-.5)*1.61;
      float r=length(d)/stem;
      float noise=puff.r*.491+puff.g*.21+shreds.a*.182+shreds.g*.117;
      float mass=1.-smoothstep(.17,1.24,r+.493-noise*1.387);
      mass*=smoothstep(.227,.782,noise)*smoothstep(.0,.091,u)*(1.-smoothstep(.51,1.,u));
      mass*=visible;
      if(mass<=.002)continue;
      float alpha=1.-exp(-mass*stepLen*.133);
      float halo=.38+.623*shreds.g+.321*puff.b;
      float sun=clamp(.431+.842*dot(d,sunDirection.xz)/stem+.623*(shreds.a-.56),.0,1.);
      vec3 ambient=mix(zenith*.277,horizon*.388,.57)+surround*.131;
      vec3 colour=(ambient+sunPower*cloudSun(p+summit)*.073*sun)*halo;
      colour*=mix(vec3(1.,.976,.921),vec3(.533,.458,.422),ash);
      vec3 ember=vec3(1.,.192,.026)*(.6+.22*jet)*(.013+ash*.459);
      colour+=ember*(1.-smoothstep(.0,.419,u));
      vec3 veil=mix(horizon*.624,zenith*.922,.49);
      float tint=1.-exp(-.000816*distance(cameraPosition,entry));
      light+=through*alpha*mix(colour,veil,tint);
      through*=1.-alpha;
      if(through<.019)break;
    }
    gl_FragColor=vec4(light,1.-through);
  }`

export function vent(sky:Sky,mountainMap:{value:T.DataTexture|null}){
  const summit=new T.Vector3(volcano.x,plumeBase,volcano.z)
  const centre=summit.clone().add(new T.Vector3(103,131,43))
  const extent=new T.Vector3(183,131,127)
  const box=new T.BoxGeometry(extent.x*2,extent.y*2,extent.z*2)
  const material=new T.ShaderMaterial({
    vertexShader,fragmentShader,premultipliedAlpha:true,transparent:true,depthWrite:false,
    uniforms:{...sky.params,mountainMap,summit:{value:summit},centre:{value:centre},extent:{value:extent}}
  })
  const volume=new T.Mesh(box,material)
  volume.position.copy(centre)
  volume.name='Drifting ash above the caldera'
  volume.renderOrder=-2
  return volume
}
