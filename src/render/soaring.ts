import * as T from 'three'
import { hash, smooth, TAU } from '../math.ts'
import type { World } from '../sim/world.ts'

// The sea cliffs trap the prevailing wind. Further inland the animals
// bank into broad thermals high over the gorge and the northern saddle.
// Positions are metres. The direction is the derivative of the orbit,
// and roll is the coordinated turn angle at that airspeed.
const lifts=[
  {x:393,z:-43,y:52,r:39,rate:.271,offset:-1.44,count:7},
  {x:459,z:118,y:28,r:57,rate:-.197,offset:1.75,count:4},
  {x:-173,z:9,y:99,r:38,rate:-.284,offset:.46,count:5},
  {x:47,z:-201,y:98,r:54,rate:.189,offset:2.26,count:6}
]
export const colonies=lifts.flatMap((lift,j)=>Array.from({length:lift.count},(_,i)=>{
  const seed=j*31+i
  const spread=i-(lift.count-1)*.5
  return {
    lift,seed,
    distance:lift.r+(hash(seed,7)-.5)*12,
    delay:spread*11.83/lift.r,
    height:lift.y+spread*1.41+4.41*hash(seed,23),
    phase:hash(seed,218)*TAU,
    pulse:1.079+.373*hash(seed,633),
    size:.654+.314*hash(seed,191)
  }
}))
type Flyer=typeof colonies[number]

export class Soar {
  x=0;y=0;z=0
  yaw=0;pitch=0;roll=0
  cycle=0;stroke=0
  pose(f:Flyer,t:number,storm:number){
    const l=f.lift
    const a=t*l.rate+f.delay+l.offset
    const dir=Math.sign(l.rate)
    const climb=t*.308+f.phase
    const slip=t*.219+f.phase*3
    const r=f.distance+1.443*Math.sin(slip)
    const dr=.316017*Math.cos(slip)
    const velocity=r*l.rate
    const curving=a+.41*l.offset
    const x=Math.sin(curving),z=Math.cos(curving)
    // A slowly drifting centre and staggered climbs break up the circling
    // pattern. The wide turns leave several spans between neighbours.
    const breeze=t*.067+l.offset
    this.x=l.x+r*x+5.33*Math.sin(breeze)
    this.z=l.z+r*z+7.61*Math.cos(breeze)
    this.y=f.height+2.874*Math.sin(climb)+2.17*Math.sin(a)-storm*2.7
    const dx=velocity*z+dr*x+.35711*Math.cos(breeze)
    const dz=-velocity*x+dr*z-.50987*Math.sin(breeze)
    let vertical=.885192*Math.cos(climb)+2.17*l.rate*Math.cos(a)
    if(l===lifts[0]){
      // The windward pillar deflects the sea breeze upward. Gain height
      // before reaching its treetops, then pitch down on the lee side.
      const west=this.x-377,north=this.z+62
      const up=8.24*Math.exp(-(west*west+north*north)/945)
      this.y+=up
      vertical-=2*up*(west*dx+north*dz)/945
    }
    const speed=Math.hypot(dx,dz)
    this.yaw=Math.atan2(dx,dz)
    this.pitch=Math.atan2(vertical,speed)
    this.roll=-dir*Math.atan2(speed*speed,9.81*r)+.051*Math.sin(climb*1.43)
    this.cycle=(t*f.pulse+f.phase)%1
    const beat=Math.sin(t*.897+f.phase+2.14*Math.sin(a))
    this.stroke=smooth(.511-.28*storm,.962,beat)
    return this
  }
}

/** Row zero is a glide. The rest make up a seamless stroke of the
 * production rig. Sample the old transform and both old wing positions
 * for the same animal so small silhouettes remain sharp against the sky. */
const sample=`
  uniform highp sampler2D wingAtlas;
  attribute mat4 previousFlight;
  attribute vec4 stroke;
  attribute float membrane;
  varying float veil;
  vec3 flightSample(vec2 state,int mode){
    int steps=textureSize(wingAtlas,0).y-1;
    int x=gl_VertexID*2+mode;
    vec3 neutral=texelFetch(wingAtlas,ivec2(x,0),0).xyz;
    if(state.y<.001)return neutral;
    float t=fract(state.x)*float(steps);
    int a=int(t)%steps;
    int b=(a+1)%steps;
    vec3 p=texelFetch(wingAtlas,ivec2(x,1+a),0).xyz;
    vec3 q=texelFetch(wingAtlas,ivec2(x,1+b),0).xyz;
    return mix(neutral,mix(p,q,fract(t)),state.y);
  }
`

export function flightGeometry(data:ArrayBuffer){
  const [signature,count,indices,steps]=new Uint32Array(data,0,4)
  const offset=16+4*count
  const faces=offset+8*count*(steps+1)
  if(signature!==0x31524150||!count||!steps||!indices||faces+2*indices!==data.byteLength){
    throw Error('Incomplete long-range wing poses')
  }
  const bytes=new Uint8Array(data,16,count*4)
  const texels=new Float32Array(count*8*(steps+1))
  const sheet=new DataView(data,offset)
  const colour=new Float32Array(count*3),membrane=new Uint8Array(count)
  const c=new T.Color(),n=new T.Vector3()
  for(let i=0;i<count;i++){
    c.setRGB(bytes[i*4]/255,bytes[i*4+1]/255,bytes[i*4+2]/255,T.SRGBColorSpace)
    c.toArray(colour,i*3)
    membrane[i]=bytes[i*4+3]
  }
  for(let i=0;i<texels.length;i+=8){
    for(let d=0;d<3;d++)texels[i+d]=sheet.getInt16(i+2*d,true)/8192
    const x=sheet.getUint8(i+6)/127.5-1,y=sheet.getUint8(i+7)/127.5-1
    const z=1-Math.abs(x)-Math.abs(y)
    if(z<0)n.set((1-Math.abs(y))*Math.sign(x),(1-Math.abs(x))*Math.sign(y),z)
    else n.set(x,y,z)
    n.normalize().toArray(texels,i+4)
  }
  const field=new T.DataTexture(texels,2*count,steps+1,T.RGBAFormat,T.FloatType)
  field.needsUpdate=true
  const geo=new T.BufferGeometry()
  const p=new Float32Array(3*count)
  for(let i=0;i<count;i++)for(let d=0;d<3;d++)p[i*3+d]=texels[i*8+d]
  geo.setAttribute('position',new T.BufferAttribute(p,3))
  geo.setAttribute('color',new T.BufferAttribute(colour,3))
  geo.setAttribute('membrane',new T.BufferAttribute(membrane,1,true))
  geo.setIndex(new T.BufferAttribute(new Uint16Array(data,faces,indices),1))
  return {geo,field}
}

const count=colonies.length
const orientation=new T.Euler(0,0,0,'YXZ'),matrix=new T.Matrix4(),size=new T.Vector3()

export class Soaring {
  private flight=new Soar()
  private last=new T.Matrix4()
  private stroke=new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage)
  private previous=new T.InstancedBufferAttribute(new Float32Array(count*16),16).setUsage(T.DynamicDrawUsage)
  private birds:T.InstancedMesh
  private time=-1
  static async prepare(scene:T.Scene){
    const data=await fetch('/valley/soaring.bin')
    if(!data.ok)throw Error('Missing long-range wing poses')
    return new Soaring(scene,await data.arrayBuffer())
  }
  private constructor(scene:T.Scene,data:ArrayBuffer){
    const {geo,field}=flightGeometry(data)
    geo.setAttribute('previousFlight',this.previous)
    geo.setAttribute('stroke',this.stroke)
    const material=new T.MeshStandardMaterial({roughness:.693,vertexColors:true,side:T.DoubleSide})
    material.customProgramCacheKey=()=>'thermal flight'
    material.onBeforeCompile=shader=>{
      shader.uniforms.wingAtlas={value:field}
      shader.vertexShader=sample+shader.vertexShader
        .replace('#include <beginnormal_vertex>',`
          vec3 objectNormal=normalize(flightSample(stroke.xy,1));
          veil=membrane;
        `)
        .replace('#include <begin_vertex>',`
          vec3 transformed=flightSample(stroke.xy,0);
          #ifdef SURFACE_MOTION
            vec4 old=previousFlight*vec4(flightSample(stroke.zw,0),1.);
            vPreviousShift=deltaFrame>.0?old.xyz-(instanceMatrix*vec4(transformed,1.)).xyz:vec3(0.);
          #endif
        `)
      shader.fragmentShader='varying float veil;\n'+shader.fragmentShader
        .replace('#include <opaque_fragment>',`
          outgoingLight+=diffuseColor.rgb*irradiance*.14*veil;
          #include <opaque_fragment>
        `)
    }
    const group=this.birds=new T.InstancedMesh(geo,material,count)
    group.name='Pteranodons on the thermals'
    group.frustumCulled=false
    group.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(group)
  }
  update(w:World){
    const {time:t,weather}=w
    if(t===this.time)return
    const adjacent=t>this.time&&t-this.time<.21
    this.time=t
    for(let i=0;i<count;i++){
      const flyer=colonies[i]
      const a=this.flight.pose(flyer,t,weather.storm)
      matrix.makeRotationFromEuler(orientation.set(-a.pitch,a.yaw,a.roll))
      matrix.scale(size.setScalar(flyer.size)).setPosition(a.x,a.y,a.z)
      if(adjacent)this.birds.getMatrixAt(i,this.last)
      this.previous.set((adjacent?this.last:matrix).elements,i*16)
      const phase=adjacent?this.stroke.getX(i):a.cycle
      const power=adjacent?this.stroke.getY(i):a.stroke
      this.stroke.setXYZW(i,a.cycle,a.stroke,phase,power)
      this.birds.setMatrixAt(i,matrix)
    }
    this.previous.needsUpdate=this.stroke.needsUpdate=this.birds.instanceMatrix.needsUpdate=true
  }
}
