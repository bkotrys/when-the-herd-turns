import * as T from 'three'
import { clamp, random, TAU } from '../math.ts'
import type { World } from '../sim/world.ts'
import type { Signal } from '../sim/animal.ts'
import { ground, surface } from '../terrain.ts'
import { type Sky, skyParams } from './sky.ts'
import { probe } from './radiance.ts'
import {SplashRims} from './splash.ts'

const count=4932
const vertexShader=skyParams+`
  attribute vec4 positionTime;
  attribute vec4 velocitySize;
  attribute vec4 matter;
  varying vec2 coord;
  varying vec4 typeLife;
  varying vec3 hue;
  varying vec4 ambientSky;
  varying float cloud;
  void main(){
    float t=airClock.x-positionTime.w;
    float age=t/matter.w;
    if(t<0.||age>=1.||matter.w<=.0){
      gl_Position=vec4(0.,0.,2.,1.);
      return;
    }
    float kind=matter.x;
    float seed=matter.y;
    bool mist=kind>1.5&&kind<2.5;
    bool water=kind<.5;
    bool leaf=kind>2.5&&kind<3.5;
    bool fleck=kind>3.5;
    vec3 speed=velocitySize.xyz;
    vec3 p=positionTime.xyz+speed*t;
    float g=mist?.49:leaf?4.7:9.81;
    p.y-=.5*g*t*t;
    speed.y-=g*t;
    float drift=mist?.61:leaf?.83:water?.081:.019;
    p.xz+=windFlux.xy*windFlux.z*(drift*t*t);
    if(leaf)p.xz+=.18*vec2(sin(9.*t+seed*31.),cos(t*6.+seed*11.))*t;
    #ifdef SURFACE_MOTION
      float dt=min(deltaFrame,t);
      vPreviousShift=-dt*speed;
      vPreviousShift.y-=.5*g*dt*dt;
      vPreviousShift.xz-=windFlux.xy*windFlux.z*(drift*dt*(2.*t-dt));
      if(leaf)vPreviousShift.xz+=.18*((t-dt)*vec2(sin(9.*(t-dt)+seed*31.),cos((t-dt)*6.+seed*11.))-
        t*vec2(sin(9.*t+seed*31.),cos(t*6.+seed*11.)));
    #endif
    vec4 view=viewMatrix*vec4(p,1.);
    vec3 move=mat3(viewMatrix)*speed;
    vec2 dir=normalize(move.xy+vec2(.0001));
    float size=velocitySize.w*(mist?.42+1.79*age:1.);
    float radius=max(size,min(.00086*abs(view.z),2.32*size));
    float reach=water||fleck?min(.047,.00487*length(move.xy)):0.;
    float spin=seed*21.+t*(4.+12.*seed);
    if(!water&&!fleck)dir=vec2(sin(spin),cos(spin));
    vec2 axis=vec2(dir.y,-dir.x);
    float taper=leaf?.31+.28*abs(cos(spin*1.6)):1.;
    view.xy+=axis*position.x*radius*taper+dir*position.y*(radius+reach);
    float sun=pow(max(.0,dot(normalize(p-cameraPosition),sunDirection)),3.);
    cloud=cloudSun(p);
    vec3 direct=sunPower*cloud*(.56+.71*sun)*(.61+seed*.78);
    ambientSky=valleyLight(p);
    vec3 tint=skyTint(vec3(0.,1.,0.),ambientSky);
    hue=water?((horizon*.213+zenith*.317)*tint+direct*.067):
      fleck?vec3(.243,.017,.007)*((.23+airClock.y*.54)*tint+.31*direct):
      leaf?vec3(.11,.15,.043)*((.11+airClock.y*.676)*tint+.33*direct):
      mist?(horizon*.38*tint+direct*.067):vec3(.146,.077,.037)*((.11+airClock.y*.55)*tint+.21*direct);
    float fade=smoothstep(.0,.053,age)*(1.-smoothstep(mist?.23:.67,1.,age))*min(1.,size/radius);
    typeLife=vec4(kind,seed,matter.z*fade,age);
    coord=position.xy;
    gl_Position=projectionMatrix*view;
  }
`
const fragmentShader=skyParams+probe+`
  varying vec2 coord;
  varying vec4 typeLife;
  varying vec3 hue;
  varying vec4 ambientSky;
  varying float cloud;
  void main(){
    float r=dot(coord,coord);
    if(r>1.)discard;
    float kind=typeLife.x;
    float seed=typeLife.y;
    float alpha=typeLife.z;
    vec3 normal=normalize(vec3(coord,sqrt(max(.0,1.-r)))*mat3(viewMatrix));
    vec3 bounce=indirectLight(bentSky(normal,ambientSky))*skyTint(normal,ambientSky);
    vec3 c=hue*(.83+.47*bounce);
    if(kind<.5||kind>3.5){
      vec3 dir=reflect(vec3(.0,.0,-1.)*mat3(viewMatrix),normal);
      vec3 reflected=radiance(dir,.174)*skySpecular(dir,ambientSky,.174);
      float film=kind<.5?1.:.31;
      float lens=pow(max(0.,dot(dir,sunDirection)),33.);
      c=mix(c*(.59+.47*r),reflected,(.247+.64*r*r)*film);
      c+=sunPower*cloud*lens*(.089+.528*seed)*film;
      alpha*=(.791+.181*seed)*(1.-smoothstep(.37,1.,r));
    }else if(kind>1.5&&kind<2.5){
      float puff=texture2D(worldNoise,coord*.096+seed*1.8).g;
      alpha*=pow(max(.0,1.-r),1.85)*(.14+puff*1.21);
    }else{
      alpha*=1.-smoothstep(.54,.91,r);
      c*=.89+.44*coord.y;
    }
    gl_FragColor=vec4(c,alpha);
  }
`

/** Each foot contact emits one short, gravity-driven sheet of droplets.
 * Branch stripping, drinking, splinters and falling silt use the same pool. */
export class Spray {
  base=new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage)
  speed=new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage)
  kind=new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage)
  head=0
  until=0
  mesh:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
  rng=random(8862)
  private rims:SplashRims
  constructor(scene:T.Scene,sky:Sky){
    this.rims=new SplashRims(scene,sky)
    const material=new T.ShaderMaterial({
      vertexShader,fragmentShader,transparent:true,depthWrite:false,uniforms:sky.params
    })
    const g=new T.InstancedBufferGeometry()
    const plane=new T.PlaneGeometry(2,2)
    g.setAttribute('position',plane.getAttribute('position'))
    g.setIndex(plane.getIndex())
    g.setAttribute('positionTime',this.base)
    g.setAttribute('velocitySize',this.speed)
    g.setAttribute('matter',this.kind)
    g.instanceCount=0
    const mesh=this.mesh=new T.Mesh(g,material)
    mesh.frustumCulled=false
    mesh.renderOrder=612
    scene.add(mesh)
  }
  emit(x:number,y:number,z:number,t:number,vx:number,vy:number,vz:number,size:number,kind:number,opacity:number,life:number){
    const n=this.head
    this.base.setXYZW(n,x,y,z,t)
    this.speed.setXYZW(n,vx,vy,vz,size)
    this.kind.setXYZW(n,kind,this.rng(),opacity,life)
    this.head=(n+1)%count
    this.until=Math.max(this.until,t+life)
    this.mesh.geometry.instanceCount=Math.max(this.mesh.geometry.instanceCount,n+1)
  }

  private splash(e:Signal,h:number,speed:number){
    if(e.type==='step'||e.type==='collapse')this.rims.disturb(e,h,speed)
    const u=this.rng
    const sip=e.type==='drink'
    const power=clamp(Math.sqrt(e.strength)*(sip?.17:1),.093,1.44)
    const extent=.33*(e.length||.31)
    const depth=clamp((h-e.y)/.26)
    const size=.47+.79*power
    const n=Math.floor((22+135*power)*(.61+.39*depth))
    const offset=u()*TAU
    for(let i=0;i<n;i++){
      const arc=offset+i/n*TAU
      const x=Math.sin(arc),z=Math.cos(arc)
      const reach=extent*(.65+.74*u())
      const spray=u()
      const v=size*(.43+.64*u()+1.29*spray)*(.71+.29*depth)
      const up=(.73+2.42*u()**1.8)*size*(.84+.16*depth)
      const drop=(.0037+u()**3*.0131)*size
      const along=.203*speed*spray
      this.emit(e.x+x*reach,h-.014,e.z+z*reach,e.time+u()*.079,
        x*v+Math.sin(e.yaw||0)*along,up,z*v+Math.cos(e.yaw||0)*along,drop,0,.318+.538*u(),up*.211+.021)
    }
    // A very fine spray hangs briefly over heavier impacts.
    for(let i=0;i<Math.floor(11*power);i++){
      const angle=TAU*u()
      const dx=Math.cos(angle),dz=Math.sin(angle)
      this.emit(e.x+dx*extent,h+.04,e.z+dz*extent,e.time+.04*u(),dx*power,.51*size,dz*power,
        (.129+.244*u())*size,2,(e.type==='collapse'?.062:.124)*power,.396+.166*u())
    }
  }

  update(w:World,c:T.PerspectiveCamera,events:Signal[]){
    const previous=this.head
    const u=this.rng
    for(const e of events){
      if(Math.hypot(e.x-c.position.x,e.z-c.position.z)>54)continue
      const a=w.animals[e.source]
      if(e.type==='hit'){
        // A short scatter of moisture at the contact, carried by the
        // relative motion of the two bodies. No lingering particle cloud.
        const n=Math.ceil((e.injury==='bite'?16:10)*e.strength)
        const scale=clamp(a.radius,.25,1.14)
        for(let i=0;i<n;i++){
          const theta=(e.yaw??0)+3.36*(u()-.5)
          const v=(.92+u()*2.36)*Math.sqrt(scale)
          const dx=Math.sin(theta),dz=Math.cos(theta)
          const size=(.006+u()*.014)*scale
          const wet=e.injury==='bruise'||i%3!==0
          const life=.136+.211*u()
          this.emit(e.x+.056*dx,e.y+.032*u(),e.z+.056*dz,e.time+.039*u(),
            v*dx+a.vector.x*.38,(-.49+2.34*u())*scale,v*dz+a.vector.z*.38,
            size,wet?0:4,wet?.73:.94,life)
        }
      }else if(e.type==='rise'){
        if(e.strength>.085)this.splash(e,surface(e.x,e.z,e.time,w.weather.flood),1.2)
      }else if(e.type==='stroke'){
        const leg=e.foot!=null
        if(leg)this.rims.disturb(e,e.y,8.19*e.strength)
        for(let i=0;i<e.strength*(leg?37:23);i++){
          const heading=(e.yaw??0)+(leg?3.46:.861)*(u()-.5)
          const ds=.27*(u()-.5)
          const x=Math.sin(heading),z=Math.cos(heading)
          const speed=.481+e.strength*(.581+2.94*u())
          const up=.318+u()*(leg?3.25:1.97)*e.strength
          const radius=leg?(e.length??.42)*.446:0
          const forward=leg?1.87*e.strength:0
          this.emit(e.x+z*ds+radius*x,e.y-.008,e.z-x*ds+radius*z,e.time+u()*.043,
            speed*x+Math.sin(e.yaw??0)*forward,up,speed*z+Math.cos(e.yaw??0)*forward,
            (.005+.011*u())*(leg?1.28:1),0,.47+.389*u(),up*.207)
        }
      }else if(e.type==='drip'){
        for(let i=0;i<Math.floor(1.034+e.strength*13);i++){
          const size=clamp(Math.sqrt(a.radius),.38,1.08)
          const dx=size*(u()-.5),dz=size*(u()-.5)
          const life=Math.min(1.356,Math.sqrt(Math.max(.12,e.y-a.waterLine)*.208))
          this.emit(e.x+dx*.17,e.y,e.z+dz*.17,e.time+u()*.05,dx+a.vector.x*.79,
            -.43+.853*u(),dz+a.vector.z*.79,size*(.0047+u()*.0139),0,.37+.47*u(),life)
        }
      }else if(e.type==='collapse'&&e.material==='water'){
        const yaw=e.yaw??0,span=e.length??.6
        for(const t of [.71,.231,-.217,-.684]){
          const x=e.x+Math.sin(yaw)*span*t,z=e.z+Math.cos(yaw)*span*t
          const at=e.time+.053*(.71-t)
          const h=surface(x,z,at,w.weather.flood),y=ground(x,z)
          if(h>y+.01)this.splash({...e,time:at,x,y,z,strength:e.strength*(1-.472*Math.abs(t))},h,0)
        }
      }else if(e.type==='splash'||e.type==='drink'||(e.type==='step'&&e.material==='water')){
        const h=surface(e.x,e.z,e.time,w.weather.flood)
        this.splash(e,h,Math.abs(a.speed))
      }else if(e.type==='step'||e.type==='collapse'){
        const s=Math.sqrt(e.strength)
        const y=e.y+.041
        for(let i=0;i<(e.type==='collapse'?68:17)*s;i++){
          const arc=u()*TAU
          const x=Math.sin(arc),z=Math.cos(arc)
          const r=(.11+.42*u())*(e.length||.32)
          const v=s*(.47+u()*1.64)
          const up=(.32+u()*1.66)*s
          this.emit(e.x+x*r,y,e.z+z*r,e.time+u()*.076,x*v,up,z*v,s*(.011+.023*u()),e.material==='leaf'?3:1,.93,up*.215+.04)
        }
      }else if(e.type==='eat'&&a.species.diet==='crown'){
        for(let i=0;i<213;i++){
          const scattered=u(),dx=u()-.5,dz=u()-.5
          const leaf=i<14
          const h=e.y+u()*.94
          const x=e.x+dx*2.7,z=e.z+dz*1.91
          const wet=clamp(w.weather.wet+.14)
          this.emit(x,h,z,e.time+u()*.53,dx*2.63,-.17+2.42*scattered,dz*2.3,
            leaf?.085+.108*u():.008+.017*u(),leaf?3:0,leaf?.99:wet*.84,leaf?2.45:1.55)
        }
      }else if(e.type==='eat'&&a.species.diet==='fern'){
        for(let i=0;i<13;i++){
          this.emit(e.x,e.y,e.z,e.time+.29*u(),u()-.5,.29+u(),u()-.5,.048*u()+.023,3,.94,.33+.63*u())
        }
      }
    }
    this.mesh.visible=w.time<this.until
    this.rims.update(w.time)
    if(this.head!==previous)this.base.needsUpdate=this.speed.needsUpdate=this.kind.needsUpdate=true
  }
}
