import * as T from 'three'
import {random} from '../math.ts'
import {ground,seaX} from '../terrain.ts'
import {flowSource} from './river.ts'
import {skyParams,type Sky} from './sky.ts'

type Site={x:number;z:number;nx:number;nz:number}

// Sample edges crossing the water rather than surface area. This puts
// the spray at the feet of the pillars, including inside the arch.
export function rockSites(arch:T.BufferGeometry){
  const pos=arch.getAttribute('position'),normal=arch.getAttribute('normal')
  const ids=arch.index!.array,spots:Site[]=[]
  const edges=new Set<number>()
  for(let i=0;i<ids.length;i++){
    const a=ids[i],b=ids[i+(i%3===2?-2:1)]
    const y=pos.getY(a),other=pos.getY(b)
    if(y<0||other>=0)continue
    const key=a*pos.count+b
    if(edges.has(key))continue
    edges.add(key)
    const t=y/(y-other)
    const nx=normal.getX(a)*(1-t)+normal.getX(b)*t
    const nz=normal.getZ(a)*(1-t)+normal.getZ(b)*t
    const size=Math.hypot(nx,nz)
    if(size<.422)continue
    spots.push({x:pos.getX(a)*(1-t)+pos.getX(b)*t,z:pos.getZ(a)*(1-t)+pos.getZ(b)*t,nx:nx/size,nz:nz/size})
  }
  return spots
}

export function shoalSites(side:number){
  const spots:Site[]=[]
  // Exposed, steep parts of the headland. On the flat beach the wave
  // runs up as a sheet of foam and doesn't throw any water into the air.
  for(let i=0;i<235;i++){
    const z=side*(52.84+.531*i)
    let hi=seaX(z)+11,lo=hi-22
    if(ground(lo,z)<0||ground(hi,z)>0)continue
    for(let j=0;j<10;j++){
      const m=(lo+hi)*.5
      if(ground(m,z)>0)lo=m
      else hi=m
    }
    const x=(lo+hi)*.5
    const nx=ground(x-.73,z)-ground(x+.73,z)
    const nz=ground(x,z-.73)-ground(x,z+.73)
    const size=Math.hypot(nx,nz)
    if(size>1.17)spots.push({x,z,nx:nx/size,nz:nz/size})
  }
  return spots
}

const vertex=skyParams+flowSource+`
  attribute vec4 outcrop;
  attribute vec4 jet;
  varying vec2 spot;
  varying vec3 veil;
  varying vec3 light;
  void main(){
    float t=fract(airClock.x*jet.x+jet.y)/jet.x;
    float storm=airClock.z;
    bool mist=jet.w>.643;
    vec2 origin=outcrop.xy;
    vec2 face=outcrop.zw;
    // Keep launch energy constant on a ballistic trajectory by evaluating
    // the same wave train at the original impact, even several frames on.
    vec3 impact=swellAt(origin,airClock.x-t);
    float pulse=smoothstep(-.044,.32,impact.x+impact.y*.74+.037*storm);
    float windward=.79+.257*face.x+.064*face.y;
    float power=(.23+.82*pulse)*windward*(1.+.374*storm);
    float up=(mist?2.16+1.54*jet.z:3.471+4.917*jet.z)*power;
    float gravity=mist?3.7:9.81;
    float age=.5*t*gravity/max(.001,up);
    if(age>1.||power<.176){
      gl_Position=vec4(0.,0.,2.,1.);
      return;
    }
    vec2 speed=face*(.773+power*.918+jet.w)+vec2(face.y,-face.x)*3.1*(jet.y-.5);
    vec2 wind=windFlux.xy*windFlux.z*(mist?.34:.068);
    vec2 xz=origin+face*.257+speed*t+wind*t*t;
    vec3 p=vec3(xz.x,impact.x+t*(up-.5*gravity*t),xz.y);
    #ifdef SURFACE_MOTION
      float dt=min(deltaFrame,t);
      vec2 past=-dt*(speed+wind*(2.*t-dt));
      vPreviousShift=vec3(past.x,-dt*(up-gravity*(t-.5*dt)),past.y);
    #endif
    vec4 view=viewMatrix*vec4(p,1.);
    float radius=mist?(.61+.93*t)*(.557+.731*jet.y):(.071+.338*jet.w)*(1.36-.712*age);
    radius*=.81+.34*power;
    float size=max(radius,min(1.84*radius,-.00089*view.z));
    float angle=jet.z*41.+t*1.12;
    spot=position.xy;
    vec2 corner=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*spot;
    view.xy+=size*corner*vec2(1.,mist?1.13:1.72);
    float fade=smoothstep(.0,.08,age)*(1.-smoothstep(mist?.22:.59,1.,age));
    fade*=1.-smoothstep(.88,1.,t*jet.x);
    fade*=1.-smoothstep(144.,197.,length(cameraPosition-p));
    float opacity=mist?.229:.913;
    veil=vec3(jet.w,jet.y,opacity*fade*radius/size*min(1.,power*1.62));
    vec3 sun=sunPower*cloudSun(p)*beyondLight(p);
    light=zenith*.547+.268*horizon+sun*(.172+.316*pow(max(.0,dot(normalize(p-cameraPosition),sunDirection)),5.));
    gl_Position=projectionMatrix*view;
  }
`
const fragment=skyParams+`
  varying vec2 spot;
  varying vec3 veil;
  varying vec3 light;
  void main(){
    float radius=dot(spot,spot);
    if(radius>1.)discard;
    vec2 sampleAt=spot*vec2(.123,.207)+veil.xy*2.35;
    vec3 noise=texture2D(worldNoise,sampleAt).gab;
    vec4 fleck=texture2D(worldNoise,sampleAt*2.41+noise.yz*.104);
    float envelope=1.-radius;
    float coverage;
    if(veil.x>.643){
      float puff=.353*noise.x+.367*noise.y+.249*noise.z+.164*fleck.g;
      coverage=smoothstep(.219,.823,puff)*envelope*envelope;
    }else{
      // The leading edge shears into a fan of isolated droplets. Let
      // the interior block the light, then break the silhouette with
      // small, sparse specular specks instead of a soft oval sprite.
      float body=.381*noise.y+.237*noise.z+.198*fleck.b+.191*fleck.r;
      float tear=smoothstep(.512,.697,body+.31*envelope-.234);
      float pearls=smoothstep(.681,.86,fleck.r*.76+fleck.b*.416);
      coverage=envelope*(.153+.881*tear+.513*pearls);
    }
    gl_FragColor=vec4(light*(.781+.451*noise.z),coverage*veil.z);
  }
`

function mist(sites:Site[],m:T.ShaderMaterial){
  const draw=random(109+sites.length),g=new T.InstancedBufferGeometry()
  const origin=[],variations=[]
  const limits=new T.Box3()
  for(const s of sites){
    limits.expandByPoint(new T.Vector3(s.x,0,s.z))
    for(let i=0;i<14;i++){
      const shift=draw()-.5
      origin.push(s.x+s.nz*shift,s.z-s.nx*shift,s.nx,s.nz)
      variations.push(.359+draw()*.132,draw(),draw()**1.61,draw())
    }
  }
  const quad=new T.PlaneGeometry(2,2)
  g.setAttribute('position',quad.getAttribute('position'))
  g.setIndex(quad.getIndex())
  g.setAttribute('outcrop',new T.InstancedBufferAttribute(new Float32Array(origin),4))
  g.setAttribute('jet',new T.InstancedBufferAttribute(new Float32Array(variations),4))
  g.instanceCount=origin.length/4
  g.boundingBox=limits.expandByScalar(19)
  g.boundingSphere=limits.getBoundingSphere(new T.Sphere())
  const mesh=new T.Mesh(g,m)
  mesh.name='Spindrift'
  mesh.renderOrder=603
  return mesh
}

export class Spindrift {
  plumes:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>[]
  constructor(scene:T.Scene,sky:Sky,arch:T.BufferGeometry){
    const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
      uniforms:sky.params,depthWrite:false,transparent:true})
    this.plumes=[rockSites(arch),shoalSites(-1),shoalSites(1)].map(sites=>mist(sites,material))
    scene.add(...this.plumes)
  }
  update(c:T.PerspectiveCamera){
    for(const mesh of this.plumes)mesh.visible=mesh.geometry.boundingBox!.distanceToPoint(c.position)<197
  }
}
