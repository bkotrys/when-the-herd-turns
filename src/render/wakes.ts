import * as T from 'three'
import { clamp, smooth } from '../math.ts'
import { channelSpeed, ground, surface } from '../terrain.ts'
import type {Crossing} from './wading.ts'
import type { World } from '../sim/world.ts'
import type { Signal } from '../sim/animal.ts'
import { waveRegion } from './contact.ts'
import type { Sky } from './sky.ts'

interface Wake {
  x:number
  z:number
  radius:number
  start:number
  strength:number
  speed:number
  silt:number
  spray:boolean
}

const capacity=420, span=61.44
const vertexShader=`
  attribute vec4 origin;
  attribute vec4 impulse;
  uniform vec3 field;
  flat varying vec2 centre;
  flat varying vec4 source;
  flat varying float power;
  flat varying float stream;
  void main(){
    float width=impulse.y>0.?1.41+4.2*origin.w:origin.w+1.6*origin.z+1.37;
    centre=origin.xy-field.xy;
    vec2 p=(centre+position.xy*width)*field.z;
    gl_Position=vec4(p*2.,0.,1.);
    source=vec4(origin.zw,impulse.zw);
    power=impulse.x;
    stream=impulse.y;
  }
`
const fragmentShader=`
  flat varying vec2 centre;
  flat varying vec4 source;
  flat varying float power;
  flat varying float stream;
  uniform sampler2D worldNoise;
  uniform float tileStart;
  void main(){
    // Evaluate the analytic wave at the centre of its texel, independent
    // of viewport placement and interpolation across the quad diagonal.
    vec2 pixel=gl_FragCoord.xy-vec2(tileStart,.0);
    vec2 offset=(pixel-${waveRegion.size*.5}.)*${span/waveRegion.size}-centre;
    float age=source.x;
    float size=source.y;
    float distanceToFoot=length(offset);
    if(stream>1.5){
      // Flow is relative to the moving leg. Steer both the bow wave and
      // the trailing V with it, then rotate the slope back into the river.
      vec2 axis=vec2(sin(source.w),cos(source.w));
      vec2 side=vec2(-axis.y,axis.x);
      vec2 p=vec2(dot(offset,axis),dot(offset,side));
      float behind=max(.0,p.x);
      float lead=min(.0,p.x);
      float swift=smoothstep(.35,6.42,source.z);
      vec3 n=texture2D(worldNoise,offset*.263-vec2(.051,.008)*age).gab;
      float trail=(.39-.197*swift)*behind;
      float band=length(vec2(lead,p.y))-.89*size-trail+.071*(n.x-.5);
      float width=.11+.58*size+.044*behind;
      float reach=1.-smoothstep(.0,.44+2.6*size+swift*.741,behind);
      float k=band/width;
      float push=power*reach*exp(-1.32*abs(k));
      vec2 flow=normalize(vec2(lead-.187*behind-.0001,p.y));
      float wave=sin(k*3.1+.73*n.y);
      vec2 slope=push*(wave*(flow.x*axis+flow.y*side)*.821+.36*(n.yz-.5));
      float churn=.099+.479*smoothstep(.35,.8,n.x+.34*(.5-n.z));
      gl_FragColor=vec4(slope,.068*swift*push,churn*push);
      return;
    }
    if(stream>0.){
      // A standing bow wave and two widening strands of eddies. Aerated
      // streaks travel with the water even when the obstacle is still.
      float speed=source.z;
      vec2 pos=offset-vec2(speed*age,0.);
      vec3 n=texture2D(worldNoise,pos*vec2(.093,.17)+source.w).gab;
      float behind=max(.0,offset.x);
      float fore=max(.0,-offset.x);
      float waist=.82*size+.262*behind;
      float dist=length(vec2(abs(offset.y),fore))+.114*(n.z-.5);
      float band=dist-waist;
      float reach=1.-smoothstep(.0,.813+3.46*size,behind);
      float local=1.-smoothstep(.04,.391+.317*size,abs(band));
      float eddy=.62+sin(age*3.1+offset.x*4.+n.x*5.7)*.36;
      float crest=sin(23.8*band+eddy)*exp(-4.4*abs(band));
      float push=local*power*reach;
      vec2 axis=normalize(vec2(-fore-.213*behind-.0001,offset.y));
      vec2 slope=(crest*axis*.79+(.51*n.yz-.254))*push;
      float lace=smoothstep(.329,.833,n.y+(.5-n.z)*.311);
      float foam=max(.0,1.-4.27*abs(band))*(.336+eddy*.41)*lace;
      gl_FragColor=vec4(slope,0.,foam*push);
      return;
    }
    vec3 n=texture2D(worldNoise,offset*.26+vec2(age*.029,-age*.023)).gab;
    float r=distanceToFoot+(.073+.095*age)*(n.x-.5);
    float t=r-(size*.768+age*(1.182+.19*size));
    float omega=18.3-5.8*size;
    float band=t*omega;
    float wave=sin(band)*exp(-.096*abs(band))*smoothstep(-2.2,-.82,t)*(1.-smoothstep(.0,.317,t));
    float fade=power*exp(-age*.821)*smoothstep(.036,.16,distanceToFoot);
    vec2 slope=offset/(distanceToFoot+.001)*wave*fade;
    float cloud=1.-smoothstep(-.16,1.14,r/(size*1.41+.84*sqrt(age)+.001)+.493*(n.y-.51));
    float foam=pow(max(0.,1.-abs(t)/(size*.34+.21)),.81)*smoothstep(.368,.79,n.y+.31*(n.z-.5));
    foam+=cloud*(1.-smoothstep(.0,.72,age))*max(0.,n.z-.22);
    gl_FragColor=vec4(slope,cloud*source.w*exp(-age*.446),foam*fade);
  }
`

/** A small camera-centred patch of water stores signed slope, sediment and
 * aeration independently. Overlapping disturbances add, including opposing waves. */
export class Wakes {
  legs:Crossing[]=[]
  peakLift=0
  field=new T.Vector3(0,0,1/span)
  waves:Wake[]=[]
  cadence:number[]=[]
  quads:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
  origins=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage)
  impulses=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage)
  constructor(sky:Sky){
    const geometry=new T.InstancedBufferGeometry()
    const plane=new T.PlaneGeometry(2,2)
    geometry.setAttribute('position',plane.getAttribute('position'))
    geometry.setIndex(plane.getIndex())
    geometry.setAttribute('origin',this.origins)
    geometry.setAttribute('impulse',this.impulses)
    geometry.instanceCount=0
    const material=new T.ShaderMaterial({
      vertexShader,fragmentShader,uniforms:{
        field:{value:this.field},worldNoise:sky.params.worldNoise,tileStart:{value:waveRegion.start}},
      depthTest:false,depthWrite:false,transparent:true,premultipliedAlpha:true,blending:T.AdditiveBlending
    })
    this.quads=new T.Mesh(geometry,material)
    this.quads.frustumCulled=false
  }
  disturb(w:World,x:number,z:number,radius:number,strength:number,silt:number,start=w.time,spray=false){
    const speed=channelSpeed(x,z,w.weather.flood)
    this.waves.push({x,z,radius,start,strength,speed,silt,spray})
  }
  update(w:World,c:T.PerspectiveCamera,events:Signal[]){
    const t=w.time
    for(const e of events){
      if(e.type==='rise'){
        this.disturb(w,e.x,e.z,(e.length||.4)*.249,.243+Math.sqrt(e.strength)*1.61,0,e.time)
      }else if(e.type==='stroke'){
        if(e.foot==null)this.disturb(w,e.x,e.z,(e.length||.31)*.72,.217+e.strength*1.697,0,e.time)
        else this.disturb(w,e.x,e.z,(e.length||.31)*.56,e.strength*.487,e.strength*.136,e.time,true)
      }else if(e.type==='collapse'&&e.material==='water'){
        const yaw=e.yaw??0,span=e.length??.6
        // A rolling torso displaces a band of water. Start at the
        // leading shoulder and let the crest trail toward the hips.
        for(const t of [.74,.38,0,-.4,-.79]){
          const x=e.x+Math.sin(yaw)*span*t,z=e.z+Math.cos(yaw)*span*t
          if(surface(x,z,e.time,w.weather.flood)<=ground(x,z)+.01)continue
          const load=e.strength*(1-.41*Math.abs(t))
          this.disturb(w,x,z,span*.344,.61+load*1.78,load*.61,e.time+.038*(.74-t))
        }
      }else if(e.type==='step'&&e.material==='water'){
        const s=Math.sqrt(e.strength)
        const depth=surface(e.x,e.z,t,w.weather.flood)-e.y
        this.disturb(w,e.x,e.z,(e.length||.31)*.67,.42+s*1.95,s*(1-smooth(.5,2.1,depth)),e.time)
      }else if(e.type==='splash'||e.type==='fish'||e.type==='drink'){
        this.disturb(w,e.x,e.z,.217,.43+Math.sqrt(e.strength)*1.13,.14,e.time)
      }
    }
    for(const a of w.animals){
      if(a.air||a.retired||t<(this.cadence[a.id]??0))continue
      const depth=a.waterLine-a.y
      if(depth<.024)continue
      const speed=clamp(Math.abs(a.speed)*.29)
      const thrust=a.swim*speed
      const reach=a.radius*(.23+thrust)
      if(a.swim>.1||!a.alive){
        this.disturb(w,a.x+Math.sin(a.yaw)*reach,a.z+Math.cos(a.yaw)*reach,
          a.radius*.61,.15+.17*a.radius+thrust*1.32,0)
      }
      this.cadence[a.id]=t+.137+.619*(1-speed)+.25*(a.id%4)*.1
    }
    const p=c.position
    const pixel=span/waveRegion.size
    this.field.x=Math.round(p.x/pixel)*pixel
    this.field.y=Math.round(p.z/pixel)*pixel
    // Conservative upper bound on the height added in the water vertex
    // shader. Splash foam is at most 1.78 times the fading impulse, bow
    // foam less than .75. Include overlapping splashes and half-float error.
    let write=0,draw=0,foam=0
    const eddy=(x:number,z:number,r:number,strength:number)=>{
      if(draw>=capacity||r<.057)return
      const speed=channelSpeed(x,z,w.weather.flood)
      if(speed<.037)return
      const v=strength*smooth(0,.27,speed)*(.843+.476*speed)
      foam+=.75*v
      this.origins.setXYZW(draw,x,z,t,r)
      this.impulses.setXYZW(draw++,v,1,speed,x*.13+z*.37)
    }
    const flood=w.weather.flood
    w.habitat.solid.near(p.x,p.z,34,o=>{
      if(o.type==='fernTree')return
      const y=surface(o.x,o.z,t,flood)-o.y
      if(y<0||y>o.height+.09)return
      const strength=smooth(.0,.25,y)*(1-smooth(.83,1.072,y/o.height))
      const log=o.type==='log'
      eddy(o.x,o.z,o.r*(log?.44:.85),strength*(log?1.073:1.291))
    })
    for(const leg of this.legs){
      if(draw>=capacity||Math.max(Math.abs(leg.x-p.x),Math.abs(leg.z-p.z))>32)continue
      foam+=.75*leg.power
      this.origins.setXYZW(draw,leg.x,leg.z,t,leg.radius)
      this.impulses.setXYZW(draw++,leg.power,2,leg.speed,leg.yaw)
    }
    // Keep scheduled crests of a rolling fall. They enter the field on
    // different frames, unlike the ripples from individual footfalls.
    for(const ring of this.waves){
      if(t-ring.start<=(ring.spray?1.52:6.1))this.waves[write++]=ring
    }
    this.waves.length=write
    // Keep current obstacles and fresh impressions visible through a
    // crowded crossing, dropping the oldest ripples first at capacity.
    for(let i=write-1;i>=0&&draw<capacity;i--){
      const ring=this.waves[i],age=t-ring.start
      if(age<0)continue
      const x=ring.x+age*ring.speed*.712,z=ring.z
      if(Math.max(Math.abs(x-p.x),Math.abs(z-p.z))>span*.57)continue
      const fade=ring.spray?1-smooth(.421,1.52,age):1
      const strength=ring.strength*fade
      foam+=1.8*strength*Math.exp(-age*.821)
      this.origins.setXYZW(draw,x,z,age,ring.radius)
      this.impulses.setXYZW(draw++,strength,0,ring.speed,ring.silt*fade)
    }
    this.peakLift=.021*foam
    this.quads.geometry.instanceCount=draw
    this.origins.needsUpdate=this.impulses.needsUpdate=true
  }
}
