import * as T from 'three'
import {clamp,hash,smooth} from '../math.ts'
import type {Signal} from '../sim/animal.ts'
import {skyParams,type Sky} from './sky.ts'
import {probe} from './radiance.ts'

// A lifted rim forms between the incoming foot and the bow wave. Each
// strip stretches as its faster edge rises, perforates and falls back
// under gravity. Spray handles the detached droplets and finer mist.
const capacity=54
const vertex=skyParams+`
  attribute vec4 originTime;
  attribute vec4 launch;
  attribute float width;
  varying vec3 worldPoint;
  varying vec4 veil;
  varying vec2 noiseUV;
  varying vec3 sheetNormal;
  varying vec4 ambient;
  varying float cloud;
  vec3 rim(float t,vec2 outward,vec2 heading,float crest,float v,float lobe,float width){
    float power=launch.y;
    float top=crest*t-4.905*t*t;
    float push=power*(.49+.421*lobe+.857*v*v);
    float belly=1.-v;
    float radius=abs(width)+t*push-.061*power*belly*v*4.;
    vec2 spread=outward*radius+heading*launch.z*t*(.093+.173*v);
    float lift=top*v-.088*belly*belly;
    return originTime.xyz+vec3(spread.x,lift,spread.y);
  }
  void main(){
    float t=airClock.x-originTime.w;
    if(t<0.||t>1.176){
      gl_Position=vec4(0.,0.,2.,1.);
      return;
    }
    float power=launch.y;
    float seed=launch.w;
    float u=position.x+.5,v=position.y+.5;
    float arc=6.2831853*u+seed;
    vec2 axis=vec2(sin(launch.x),cos(launch.x));
    vec2 outward=vec2(sin(arc),cos(arc));
    vec3 lobes=vec3(7.,13.,21.)*arc+vec3(-1.,3.,-2.27)*seed;
    float lobe=.496+.185*sin(lobes.x)+.132*cos(lobes.y)+.066*sin(lobes.z);
    float slope=1.295*cos(lobes.x)-1.716*sin(lobes.y)+1.386*cos(lobes.z);
    float front=dot(outward,axis);
    float side=1.-front*front;
    float speed=.162+1.893*power;
    float crest=speed*(.466+.873*lobe+.413*side+.105*front);
    vec3 p=rim(t,outward,axis,crest,v,lobe,width);
    float phase=t*4.905/max(.001,crest);
    float edge=crest*t-4.905*t*t;
    float strength=clamp(.17+power*.69,0.,1.);
    // A leg sweeping through the water sheds a bow of spray ahead of
    // the shin. Only a downward impact should displace a complete ring.
    if(width<0.)strength*=smoothstep(-.41,.48,front);
    float age=smoothstep(.002,.059,t)*(1.-smoothstep(.49,.98,phase));
    age*=smoothstep(.004,.116,edge);
    veil=vec4(v,strength*age,lobe,phase);
    // Use the two derivatives of rim() for a continuous reflection.
    // Face normals would split the transparent sheet into bright facets.
    vec2 tangent=vec2(outward.y,-outward.x);
    float incline=speed*(.873*slope+(.105-.826*front)*dot(tangent,axis));
    float radius=dot((p.xz-originTime.xz)-axis*launch.z*t*(.093+.173*v),outward);
    vec2 da=tangent*radius+outward*(t*power*.421*slope);
    vec2 dv=outward*power*(1.714*t*v-.244*(1.-2.*v))+axis*launch.z*t*.173;
    sheetNormal=cross(vec3(da.x,t*v*incline,da.y),vec3(dv.x,edge+.176*(1.-v),dv.y));
    sheetNormal*=inversesqrt(max(1.e-10,dot(sheetNormal,sheetNormal)));
    noiseUV=outward*(.173+.214*v+.099*power)+seed*.923;
    ambient=valleyLight(p);
    cloud=cloudSun(p);
    worldPoint=p;
    #ifdef SURFACE_MOTION
      vPreviousShift=rim(max(.0,t-deltaFrame),outward,axis,crest,v,lobe,width)-p;
    #endif
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }
`
const fragment=skyParams+probe+`
  varying vec3 worldPoint;
  varying vec4 veil;
  varying vec2 noiseUV;
  varying vec3 sheetNormal;
  varying vec4 ambient;
  varying float cloud;
  void main(){
    vec2 q=noiseUV;
    float v=veil.x;
    vec3 broad=texture2D(worldNoise,q*.849).gba;
    vec3 grain=texture2D(worldNoise,q*3.756+.169*broad.xy+.019*veil.w).gba;
    float foam=.612*broad.x+.388*grain.x;
    float lace=foam+.123*(veil.z-.5)-.188*veil.w-.196*pow(v,4.);
    float holes=smoothstep(.173,.399,lace);
    float rim=1.-smoothstep(.734,1.,v);
    float alpha=veil.y*holes*smoothstep(.0,.176,v)*(.378+.622*rim);
    if(alpha<.007)discard;
    vec3 view=normalize(cameraPosition-worldPoint);
    vec3 n=sheetNormal+.465*(grain-.5)+.36*(broad-.5);
    n*=inversesqrt(max(1.e-8,dot(n,n)));
    if(dot(n,view)<0.)n=-n;
    float grazing=1.-clamp(abs(dot(n,view)),0.,1.);
    float f=.021+.979*pow(grazing,5.);
    vec3 ray=reflect(-view,n);
    float froth=smoothstep(.445,.73,foam+.168*v);
    float rough=.143+.233*froth;
    vec3 env=radiance(ray,rough)*skySpecular(ray,ambient,rough);
    vec3 light=indirectLight(bentSky(n,ambient))*skyTint(n,ambient);
    vec3 direct=sunPower*cloud;
    vec3 tint=skyTint(vec3(0.,1.,0.),ambient);
    vec3 diffuse=light*.479+horizon*.173*tint+direct*(.038+.108*abs(dot(n,sunDirection)));
    vec3 bubbles=diffuse*vec3(.817,.905,.916)*(.716+foam*.895);
    float spark=pow(max(0.,dot(ray,sunDirection)),143.);
    vec3 surface=mix(.321*bubbles,env,clamp(f+.199,.0,.936));
    surface+=direct*spark*(.427+f);
    surface=mix(surface,bubbles,.693*froth);
    gl_FragColor=vec4(surface,alpha*min(.96,.536+.53*froth+.211*f));
  }
`

export class SplashRims{
  private origin=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4).setUsage(T.DynamicDrawUsage)
  private speed=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4).setUsage(T.DynamicDrawUsage)
  private width=new T.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(T.DynamicDrawUsage)
  private next=0
  private until=0
  private mesh:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
  constructor(scene:T.Scene,sky:Sky){
    const geometry=new T.InstancedBufferGeometry()
    const plane=new T.PlaneGeometry(1,1,112,5)
    geometry.setAttribute('position',plane.getAttribute('position'))
    geometry.setIndex(plane.index)
    geometry.setAttribute('originTime',this.origin)
    geometry.setAttribute('launch',this.speed)
    geometry.setAttribute('width',this.width)
    geometry.instanceCount=0
    const material=new T.ShaderMaterial({
      vertexShader:vertex,fragmentShader:fragment,uniforms:sky.params,
      transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true
    })
    this.mesh=new T.Mesh(geometry,material)
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=610
    scene.add(this.mesh)
  }
  disturb(e:Signal,h:number,speed:number){
    const bow=e.type==='stroke'
    const power=bow?e.strength*.957:clamp(Math.sqrt(e.strength)*(.43+.57*smooth(.0,.38,h-e.y)),0,1.467)
    if(power<.33)return
    const n=this.next
    const seed=hash(e.source,e.time*1731,371)*6.283
    this.origin.setXYZW(n,e.x,h,e.z,e.time)
    this.speed.setXYZW(n,e.yaw??seed,power,speed,seed)
    const width=clamp((e.length??.32)*(e.type==='collapse'?.461:.381),.081,1.43)
    this.width.setX(n,bow?-width:width)
    this.next=(n+1)%capacity
    this.until=e.time+1.18
    this.mesh.geometry.instanceCount=Math.max(this.mesh.geometry.instanceCount,n+1)
    this.origin.needsUpdate=this.speed.needsUpdate=this.width.needsUpdate=true
  }
  update(time:number){
    this.mesh.visible=time<this.until
    if(!this.mesh.visible)this.mesh.geometry.instanceCount=this.next=0
  }
}
