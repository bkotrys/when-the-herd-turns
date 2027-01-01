import * as T from 'three'
import {clamp,hash,mix,smooth,TAU} from '../math.ts'
import type {Rig} from './pose.ts'
import {posedPoint,type Anchor} from './impact.ts'
import {microstructure} from './microstructure.ts'

const bands=29,around=24
const start=new T.Vector3(),end=new T.Vector3(),jaw=new T.Vector3(),tip=new T.Vector3()
const across=new T.Vector3(),along=new T.Vector3(),normal=new T.Vector3(),tangent=new T.Vector3()
const cap=new T.Vector3(),p=new T.Vector3(),core=new T.Vector3(),flesh=new T.Color()
const dark=new T.Color('#441c17'),cut=new T.Color('#95271c'),marrow=new T.Color('#b27052')
const exterior=new T.Color('#4b423a')
const dynamic=()=>new T.BufferAttribute(new Float32Array(around*(bands+1)*3),3).setUsage(T.DynamicDrawUsage)

function material(){
  const m=new T.MeshStandardMaterial({roughness:.358,vertexColors:true,side:T.DoubleSide})
  m.customProgramCacheKey=()=>'food transfer'
  m.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 prior;varying vec2 vStrip;\n'+shader.vertexShader
      .replace('#include <project_vertex>',`
        #include <project_vertex>
        vStrip=uv;
        vPreviousShift=prior-position;
      `)
    shader.fragmentShader='varying vec2 vStrip;\n'+shader.fragmentShader
    microstructure(shader,'shell','vStrip*vec2(3.69,.55)','1.',.861,.674)
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec4 fold=texture2D(microstructure,vStrip*vec2(1.13,.37));
      float phase=vStrip.x*87.+sin(vStrip.y*6.)+2.7*fold.w;
      float tendon=pow(max(0.,cos(phase)),8.);
      float stripe=sin(phase*3.+9.*fold.y);
      diffuseColor.rgb*=max(.15,.359+.98*fold.w+.227*stripe);
      diffuseColor.rgb+=vec3(.11,.028,.021)*tendon*fold.w;
    `)
  }
  return m
}

// A short strip of tissue initially shares the body contact. The last
// pull puts tension on its lower end, then the torn end follows the
// moving jaws. All vertices are in world space, including motion history.
class Strip {
  private position=dynamic()
  private previous=dynamic()
  private color=dynamic()
  private geometry=new T.BufferGeometry()
  private last?:Anchor
  private at=-100
  mesh:T.Mesh
  constructor(scene:T.Scene,surface:T.MeshStandardMaterial){
    const g=this.geometry,uv:number[]=[],triangles:number[]=[]
    for(let i=0;i<=bands;i++)for(let j=0;j<around;j++){
      const a=i*around+j,b=i*around+(j+1)%around
      uv.push(j/around,i/bands)
      if(i<bands)triangles.push(a,b,b+around,a,b+around,a+around)
    }
    g.setAttribute('position',this.position)
    g.setAttribute('prior',this.previous)
    g.setAttribute('color',this.color)
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(triangles)
    this.mesh=new T.Mesh(g,surface)
    this.mesh.castShadow=this.mesh.receiveShadow=true
    this.mesh.visible=false
    scene.add(this.mesh)
  }
  show(rig:Rig,site:Anchor,time:number){
    const a=rig.animal,t=a.progress
    const detach=smooth(.738,.789,t)
    const gulp=smooth(.808,.927,t)
    const presence=smooth(.604,.692,t)*(1-smooth(.874,.932,t))
    tip.setFromMatrixPosition(rig.bones.get('Jaw_End')!.matrixWorld)
    jaw.setFromMatrixPosition(rig.bones.get('Jaw')!.matrixWorld)
    along.subVectors(tip,jaw).normalize()
    if(a.kind==='rex'){
      // The leading pair of maxillary teeth brackets the lower jaw tip.
      const head=rig.meshes.get('Head_1')!
      head.localToWorld(head.getVertexPosition(5291,cap))
      head.localToWorld(head.getVertexPosition(2383,p))
      cap.lerp(p,.5)
    }else{
      cap.setFromMatrixPosition(rig.bones.get('Head_End')!.matrixWorld)
      cap.sub(tip).clampLength(0,.29*a.radius).add(tip)
    }
    const size=a.radius
    const gap=clamp(cap.distanceTo(tip)/size,0,.285)
    start.lerpVectors(cap,tip,.45).addScaledVector(along,-size*(.197+.594*gulp))
    if(!posedPoint(site,end))return
    if(!detach&&end.distanceTo(tip)>.82*size)return
    const surge=Math.sin((t-.771)*31)*.096*(1-gulp)
    p.copy(start).addScaledVector(along,(.405+.146*(1-gulp))*size)
    p.y-=size*(.175+surge)
    end.lerp(p,detach)
    tangent.subVectors(end,start)
    const span=tangent.length()/size
    if(span<.001)return
    tangent.normalize()
    across.set(Math.cos(a.yaw),0,-Math.sin(a.yaw))
    normal.crossVectors(tangent,across).normalize()
    across.crossVectors(normal,tangent).normalize()
    const adjacent=site===this.last&&time-this.at<.126
    this.last=site
    this.at=time
    if(adjacent)this.previous.copyArray(this.position.array)

    for(let i=0;i<=bands;i++){
      const u=i/bands,ring=Math.pow(Math.sin(Math.PI*u),.421)*presence*size
      const taper=1-smooth(.17,.95,u)*.583
      const curl=.39*Math.cos(9.23*u+1.6)+.23*Math.sin(u*11.1)
      core.lerpVectors(start,end,u)
      core.y-=.042*ring*(1+detach)*Math.sin(Math.PI*u)
      core.addScaledVector(across,ring*.054*(curl+.64*detach))
      const pull=mix(1,clamp(.41/span,.52,1),smooth(.39,.92,u))
      const width=ring*taper*pull*.18
      const depth=ring*pull*(.061+gap*.396)*(.872+.158*Math.sin(13*u+.521))
      for(let j=0;j<around;j++){
        const k=i*around+j
        const angle=j/around*TAU+.638*u+.246*curl
        const vein=hash(j,881)
        const grain=hash(i,j,721)
        const broken=.525+.574*vein+.328*grain+.26*hash(j,Math.floor(i*.305))
        p.copy(core).addScaledVector(across,width*broken*Math.cos(angle))
          .addScaledVector(normal,depth*broken*Math.sin(angle))
          .addScaledVector(tangent,.223*ring*(vein-.5)*smooth(.227,.96,u))
        this.position.setXYZ(k,p.x,p.y,p.z)
        flesh.copy(dark).lerp(cut,.652*vein+.287*grain)
          .lerp(marrow,smooth(.877,.983,vein)*grain*.86)
          .lerp(exterior,smooth(.12,.79,Math.cos(angle))*(1-smooth(.46,.79,u)))
          .multiplyScalar(.69+.40*grain)
        this.color.setXYZ(k,flesh.r,flesh.g,flesh.b)
      }
    }
    if(!adjacent)this.previous.copyArray(this.position.array)
    this.position.needsUpdate=this.previous.needsUpdate=this.color.needsUpdate=true
    this.geometry.computeVertexNormals()
    this.geometry.computeBoundingSphere()
    this.mesh.visible=true
  }
}

export class Mouthfuls {
  private surface=material()
  private scene:T.Scene
  private strips:Strip[]=[]
  constructor(scene:T.Scene){
    this.scene=scene
    this.strips.push(new Strip(scene,this.surface))
  }
  update(rigs:Rig[],time:number){
    let n=0
    for(const strip of this.strips)strip.mesh.visible=false
    for(const rig of rigs){
      const a=rig.animal
      if(a.action!=='eat'||!a.hit||!rig.root.visible||rig.lastUpdate!==time)continue
      const site=rig.mealAnchor
      if(!site||a.progress<=.574||a.progress>=.954)continue
      const strip=this.strips[n++]??this.more()
      strip.show(rig,site,time)
    }
  }
  private more(){
    const strip=new Strip(this.scene,this.surface)
    this.strips.push(strip)
    return strip
  }
}
