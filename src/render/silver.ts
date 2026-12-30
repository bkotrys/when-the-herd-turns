import * as T from 'three'
import { microstructure } from './microstructure.ts'
import { clamp, hash, mix, smooth, TAU } from '../math.ts'
import type { World } from '../sim/world.ts'
import { swallowTime } from '../sim/fishing.ts'
import type { Rig } from './pose.ts'
import type { Fish } from '../sim/shoals.ts'
import { Instances } from './instances.ts'

/** One continuous fusiform body, a narrow peduncle, forked caudal fin and
 * paired ray fins. Length is one model unit. Positive Z points to the nose. */
function fry(){
  const coords:number[]=[],colours:number[]=[],faces:number[]=[],zones:number[]=[]
  const vertex=(x:number,y:number,z:number,c:T.Color,zone=0)=>{
    coords.push(x,y,z)
    colours.push(c.r,c.g,c.b)
    zones.push(zone)
    return zones.length-1
  }
  const rings=[
    [-.381,.002,.013,.008],[-.335,.016,.029,.009],[-.273,.024,.035,.01],
    [-.207,.034,.048,.009],[-.135,.045,.066,.007],[-.034,.058,.087,.005],
    [.071,.067,.102,.008],[.171,.071,.11,.009],[.224,.074,.108,.008],
    [.269,.074,.101,.008],[.285,.072,.097,.009],[.301,.069,.096,.008],
    [.337,.065,.09,.007],[.386,.054,.072,.004],[.425,.04,.05,-.001],
    [.467,.028,.03,-.008],[.495,.014,.013,-.012],[.501,.001,.002,-.013]
  ]
  const N=16
  const back=new T.Color('#334844'),pearl=new T.Color('#ced8ce'),band=new T.Color('#709a97')
  for(let i=0;i<rings.length;i++)for(let j=0;j<N;j++){
    const [z,width,h,y]=rings[i]
    const tx=Math.cos(TAU*j/N),ty=Math.sin(TAU*j/N)
    const tint=band.clone().lerp(back,smooth(.24,.91,ty)).lerp(pearl,smooth(.06,-.73,ty))
    tint.multiplyScalar(i===10?.55:i===9?1.27:.984)
    const a=vertex(width*tx,y+h*ty,z,tint)
    const b=a+(j+1===N?1-N:1)
    if(i>0)faces.push(a-N,b-N,a,b-N,b,a)
  }
  const vanes=(ax:number,ay:number,az:number,bx:number,by:number,bz:number,
    x:number,y:number,z:number,tipX:number,tipY:number,tipZ:number,n:number,tail=false)=>{
    for(let i=0;i<=n;i++){
      const t=i/n,s=Math.sin(t*Math.PI)
      const r=tail?.095:.012
      const color=new T.Color('#9c744b').multiplyScalar(i%2?.72:1.04)
      const a=vertex(mix(ax,bx,t),mix(ay,by,t),mix(az,bz,t),color,1)
      const b=vertex(mix(x,tipX,t)+.008*s,mix(y,tipY,t),mix(z,tipZ,t)+r*s,
        color.clone().lerp(back,.38),1)
      if(i)faces.push(a-2,b-2,a,a,b-2,b)
    }
  }
  vanes(0,.026,-.289,0,-.013,-.289,0,.142,-.513,0,-.109,-.492,18,true)
  vanes(0,.085,.131,0,.056,-.124,0,.186,.018,0,.091,-.15,12)
  vanes(0,-.079,.004,0,-.036,-.207,0,-.121,-.132,0,-.068,-.25,8)
  for(const s of [-1,1]){
    vanes(s*.063,-.016,.26,s*.057,-.043,.219,s*.149,-.027,.087,s*.101,-.067,.099,9)
    vanes(s*.031,-.059,.026,s*.026,-.063,-.014,s*.083,-.119,-.112,s*.037,-.107,-.108,6)
    // Convex dark pupil in an ochre ring inset just aft of the upper lip.
    const eye=vertex(s*.061,.023,.383,new T.Color('#030607'),2)
    for(let k=0;k<4;k++){
      const r=[.009,.013,.017,.021][k]
      for(let j=0;j<12;j++){
        const color=new T.Color(['#060706','#b9ac74','#7a7245','#1e2826'][k])
        if(j===5&&k===0)color.set('#e5f4ed')
        const theta=TAU*j/12
        const a=vertex(s*(.061-.0017*k-.18*r*Math.sin(theta)),.023+r*Math.cos(theta),.383+r*Math.sin(theta),color,2)
        const b=a+(j===11?-11:1)
        if(k===0)faces.push(eye,a,b)
        else faces.push(a-12,b-12,a,b-12,b,a)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  g.setAttribute('part',new T.Float32BufferAttribute(zones,1))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

const bend=`
  attribute vec4 movement;
  float swimStroke(float t,vec2 stroke){
    float caudal=clamp(.364-t,0.,1.);
    return sin(stroke.x+6.6*t)*caudal*caudal*stroke.y+.013*stroke.y*sin(stroke.x*2.+t);
  }
  float curve(float t){
    return swimStroke(t,movement.xy);
  }
`
const offset=`
  #include <begin_vertex>
  transformed.x+=curve(position.z);
`
function material(){
  const m=new T.MeshStandardMaterial({roughness:.296,metalness:.224,vertexColors:true,side:T.DoubleSide})
  m.customProgramCacheKey=()=>'iridescent flank'
  m.onBeforeCompile=shader=>{
    shader.vertexShader=bend+`
      attribute float part;
      attribute mat4 previousFish;
      attribute vec2 previousStroke;
      varying vec4 vFlank;
      varying vec2 vMetal;
    `+shader.vertexShader
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        objectNormal.z-=objectNormal.x*50.*(curve(position.z+.01)-curve(position.z-.01));
      `)
      .replace('#include <begin_vertex>',offset+`
        vFlank=vec4(position,part);
        vMetal=movement.zw;
        #ifdef SURFACE_MOTION
          vec3 oldFish=position;
          oldFish.x+=swimStroke(position.z,previousStroke);
          vPreviousShift=deltaFrame>.0?(previousFish*vec4(oldFish,1.)-instanceMatrix*vec4(transformed,1.)).xyz:vec3(0.);
        #endif
      `)
    shader.fragmentShader='varying vec4 vFlank; varying vec2 vMetal;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 p=vFlank.xyz;
        float skin=1.-step(.4,vFlank.w);
        vec2 cell=p.zy*vec2(58.,77.);
        cell.x+=step(.5,fract(cell.y*.5))*.5;
        float crisp=1.-smoothstep(.19,.62,length(fwidth(cell)));
        float speck=length(fract(cell)-.5);
        float scaleMark=crisp*skin*(.12-.31*smoothstep(.35,.52,speck));
        float bar=.5+.5*cos(p.z*95.+cos(p.y*56.)+.74*vMetal.y);
        float stripe=1.-smoothstep(.0012,.006,abs(p.y-.011-.011*p.z));
        float mouth=smoothstep(.421,.447,p.z)*(1.-smoothstep(.002,.005,abs(p.y+.017)));
        float dark=1.-smoothstep(.008,.015,abs(p.y-.058));
        float flash=scaleMark+stripe*.251-mouth*.78-.42*bar*dark*(1.-smoothstep(.16,.27,p.z));
        diffuseColor.rgb*=1.+skin*flash;
        diffuseColor.rgb*=mix(vec3(1.47,1.16,.863),vec3(.894,.941,1.18),vMetal.y);
        float vane=1.-abs(1.-vFlank.w);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.331,.323,.196)*(.65+.25*bar),vane*.65);
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(.313+.241*scaleMark+.097*step(.6,vFlank.w)-.188*step(1.7,vFlank.w),.12,.52);
      `)
      .replace('#include <opaque_fragment>',`
        float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
        outgoingLight+=skin*diffuseColor.rgb*(.034+.183*fresnel+.067*stripe)*vMetal.x;
        outgoingLight+=vane*vec3(.126,.108,.074)*vMetal.x*(.66+.48*bar);
        #include <opaque_fragment>
      `)
    microstructure(shader,'scales','p.zy*vec2(7.25,9.625)','skin',.551,.334)
  }
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  depth.customProgramCacheKey=()=>'silver shadow'
  depth.onBeforeCompile=shader=>{
    shader.vertexShader=bend+shader.vertexShader.replace('#include <begin_vertex>',offset)
  }
  return {m,depth}
}

const rot=new T.Euler(0,0,0,'YXZ'),matrix=new T.Matrix4(),scale=new T.Vector3()
const tint=new T.Color(),up=new T.Vector3(),low=new T.Vector3(),jaw=new T.Vector3(),tip=new T.Vector3()

export class Silver{
  school:Instances
  carriers:Rig[]=[]
  stroke:T.InstancedBufferAttribute
  private lastStroke:T.InstancedBufferAttribute
  private lastTransform:T.InstancedBufferAttribute
  private history=new WeakMap<Fish,{matrix:T.Matrix4;phase:number;power:number;seen:number}>()
  private epoch=0
  constructor(scene:T.Scene,capacity:number){
    const geometry=fry()
    const {m,depth}=material()
    this.stroke=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4).setUsage(T.DynamicDrawUsage)
    this.lastStroke=new T.InstancedBufferAttribute(new Float32Array(2*capacity),2).setUsage(T.DynamicDrawUsage)
    this.lastTransform=new T.InstancedBufferAttribute(new Float32Array(16*capacity),16).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('movement',this.stroke)
    geometry.setAttribute('previousFish',this.lastTransform)
    geometry.setAttribute('previousStroke',this.lastStroke)
    this.school=new Instances(scene,geometry,m,capacity,true,depth)
  }

  private show(f:Fish,light:number,x:number,y:number,z:number,yaw:number,pitch:number,bank:number,
      phase:number,power:number,size=1){
    const length=f.length*size
    matrix.makeRotationFromEuler(rot.set(-pitch,yaw,bank))
    matrix.scale(scale.set(length,length*(.837+.32*f.depth),length))
    matrix.setPosition(x,y,z)
    const hue=hash(f.id,6207)
    const index=this.school.mesh.count
    // School slots change when the camera moves. Match individuals even
    // when a catch transfers one from the shoal to a moving bill.
    let old=this.history.get(f)
    if(!old){
      old={matrix:new T.Matrix4(),phase,power,seen:-1}
      this.history.set(f,old)
    }
    const adjacent=old.seen===this.epoch-1
    this.lastStroke.setXY(index,adjacent?old.phase:phase,adjacent?old.power:power)
    this.lastTransform.set((adjacent?old.matrix:matrix).elements,index*16)
    old.matrix.copy(matrix)
    old.phase=phase
    old.power=power
    old.seen=this.epoch
    this.stroke.setXYZW(index,phase,power,light,hue)
    this.school.add(matrix,tint.setScalar(.938+.23*hue))
  }

  update(w:World,camera:T.PerspectiveCamera){
    this.epoch++
    this.school.begin()
    const eye=camera.position
    for(const f of w.shoals.fish){
      if(f.amount<1||Math.abs(eye.x-f.x)>47||Math.abs(eye.z-f.z)>47)continue
      const speed=Math.hypot(f.vx,f.vz)
      const roll=.189*Math.sin(f.tail*.29)+.23*f.startle
      this.show(f,w.weather.light,f.x,f.y,f.z,f.yaw,f.pitch,roll,f.tail,
        .11+.091*clamp(speed,0,1.93))
    }
    for(const rig of this.carriers){
      const a=rig.animal
      const f=w.shoals.byId.get(a.catchId)
      if(!a.alive||!f||!rig.root.visible)continue
      const t=a.catchAge
      const flip=smooth(1.05,1.486,t)
      const swallow=smooth(1.31,swallowTime,t)
      const scale=1-smooth(1.49,swallowTime,t)
      if(scale<.01)continue
      up.setFromMatrixPosition(rig.bones.get('Head_End')!.matrixWorld)
      low.setFromMatrixPosition(rig.bones.get('Jaw_End')!.matrixWorld)
      jaw.setFromMatrixPosition(rig.bones.get('Jaw')!.matrixWorld)
      tip.copy(up).lerp(low,.53).lerp(jaw,.127*smooth(0,.27,t)+.92*swallow)
      tip.y+=Math.sin(Math.PI*flip)*a.size*(a.kind==='spino'?.284:.124)
      const twist=Math.sin(23*t)*.26
      this.show(f,w.weather.light,tip.x,tip.y,tip.z,a.yaw+Math.PI*(.5+.5*flip),
        (twist-.224)*(1-flip)-.21*flip,.722+twist,t*32.1,.19*(1-flip),scale)
    }
    this.school.end()
    this.stroke.needsUpdate=this.lastStroke.needsUpdate=this.lastTransform.needsUpdate=true
  }
}
