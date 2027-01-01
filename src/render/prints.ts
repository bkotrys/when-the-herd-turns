import * as T from 'three'
import { clamp, mix, noise, smooth } from '../math.ts'
import type { World } from '../sim/world.ts'
import type { Kind } from '../sim/species.ts'
import {freshness} from '../sim/tracking.ts'

const soles:Record<Kind,[number,number]>={
  rex:[0,0],trike:[1,5],raptor:[2,2],brachio:[3,6],ptera:[4,4],
  anky:[7,8],para:[9,10],stego:[11,8],spino:[12,12]
}
const layers=13
type Impression=(x:number,y:number)=>number
function pad(x:number,z:number,r:number,d:number):Impression{
  return (u,v)=>(Math.sqrt(((u-x)/r)**2+((v-z)/d)**2)-1)*Math.min(r,d)
}
function toe(x:number,z:number,tx:number,tz:number,r:number,d:number):Impression{
  const a=tx-x,b=tz-z,scale=1/(a*a+b*b)
  return (u,v)=>{
    const t=clamp(((u-x)*a+(v-z)*b)*scale)
    return Math.hypot(u-x-a*t,v-z-b*t)-mix(r,d,t)
  }
}
function rounded(fore:boolean,sauropod:boolean){
  const n=sauropod?3:fore?5:4
  const w=sauropod?.426:fore?.388:.412
  const h=fore?.354:.451
  const foot=[pad(0,-.031,w,h)]
  for(let i=0;i<n;i++){
    const angle=(i/(n-1)-.5)*(sauropod?1.31:1.923)
    const x=Math.sin(angle)*w*1.13,z=Math.cos(angle)*h
    foot.push(pad(x,z-.023,.101,.114))
  }
  return foot
}

/** Signed distances to the pads and digits. Index two leaves no impression
 * for the small hunter's raised sickle claw. X is anatomical left. */
function atlas(){
  const marks:Impression[][]=[
    [pad(.022,-.267,.183,.212),toe(.016,-.25,-.043,.283,.134,.086),
      toe(-.043,.282,-.065,.498,.081,.013),
      toe(-.046,-.235,-.334,.143,.092,.078),toe(-.334,.143,-.423,.244,.079,.014),
      toe(.083,-.236,.323,.119,.099,.068),toe(.323,.119,.394,.199,.067,.017)],
    rounded(false,false),
    [pad(.053,-.29,.134,.156),toe(-.008,-.25,-.106,.371,.086,.055),
      toe(-.106,.371,-.11,.497,.056,.011),toe(.093,-.237,.231,.266,.091,.053),
      toe(.231,.266,.259,.406,.049,.015)],
    rounded(false,true),
    [toe(.0,-.41,.0,.227,.081,.061),toe(.0,-.04,-.233,.318,.05,.024),
      toe(.0,.0,.256,.334,.051,.023),toe(.0,.04,.034,.456,.06,.02)],
    rounded(true,false),rounded(true,true),
    [pad(0,-.074,.44,.407),...[-.27,-.11,.107,.283].map(x=>pad(x,.298-.796*x*x,.115,.166))],
    [pad(0,-.067,.39,.39),...[-.29,-.16,0,.16,.29].map(x=>pad(x,.296-.86*x*x,.099,.149))],
    [pad(.012,-.19,.309,.269),toe(0,-.121,-.258,.233,.158,.092),toe(0,-.127,.254,.251,.175,.1),toe(0,-.081,0,.421,.183,.126)],
    [pad(0,.135,.34,.221),toe(-.253,.134,-.291,-.22,.13,.09),toe(.257,.151,.239,-.241,.129,.082)],
    [pad(.0,-.09,.391,.389),...[-.246,.0,.246].map(x=>pad(x,.244-1.446*x*x,.147,.194))],
    [pad(.005,-.286,.234,.192),pad(0,.043,.271,.256),
      toe(.0,-.08,-.033,.468,.129,.038),toe(0,-.09,-.359,.29,.135,.045),toe(0,-.138,.339,.251,.142,.054)]
  ]
  const n=160
  const data=new Uint8Array(n*n*4*marks.length)
  for(const [i,mark] of marks.entries())for(let row=0;row<n;row++)for(let col=0;col<n;col++){
    const x=((col+.5)/n-.5)*1.46,z=((row+.5)/n-.5)*1.46
    const grain=noise(x*46,z*46,i)
    const dx=x+.008*noise(x*15,z*15,i+28),dz=z+.014*noise(x*17,z*17,i+71)
    let d=99
    for(const shape of mark)d=Math.min(d,shape(dx,dz))
    d+=.0057*grain
    if(i===6)d=Math.max(d,-pad(0,-.31,.299,.192)(dx,dz))
    const depth=1-smooth(-.097,.01,d)
    const raised=smooth(-.029,.026,d)*(1-smooth(.027,.121,d))
    const edge=smooth(-.073,-.018,d)*(1-smooth(.008,.066,d))
    const k=4*((i*n+row)*n+col)
    data[k]=Math.round(255*depth*(.931+.069*grain))
    data[k+1]=Math.round(255*raised*(.632+.247*noise(x*16,z*17,i)+.116*grain))
    data[k+2]=Math.round(255*edge)
    data[k+3]=255
  }
  const image=new T.DataTexture(data,n,n*marks.length)
  image.magFilter=image.minFilter=T.LinearFilter
  image.needsUpdate=true
  return image
}

const vertexShader=`
  attribute vec4 stamp;
  attribute vec4 choice;
  varying vec2 brush;
  varying float pressure;
  uniform vec3 footprintSpace;
  void main(){
    float c=cos(stamp.z),s=sin(stamp.z);
    vec2 p=stamp.xy+mat2(c,-s,s,c)*position.xy*(stamp.w*.73);
    vec2 relative=(p-footprintSpace.xy)*footprintSpace.z;
    gl_Position=vec4(relative*2.,0.,1.);
    brush=position.xy*vec2(choice.y,1.)*.5+.5;
    if(choice.w<.001)brush.y=(brush.y+choice.x)/${layers}.;
    pressure=choice.z-choice.w;
  }
`
const fragmentShader=`
  varying vec2 brush;
  varying float pressure;
  uniform sampler2D stampMap;
  float drop(vec2 p,float size){
    return 1.-smoothstep(size*.54,size*1.23,length(p));
  }
  void main(){
    if(pressure<0.){
      vec2 p=brush*2.-1.;
      vec2 skew=vec2(1.16,.83);
      float film=drop((p+vec2(.237,.093))*skew,.178);
      film=max(film,drop(p+vec2(.156,.207),.109));
      film=max(film,drop((p-vec2(.137,.248))/skew,.12));
      film=max(film,drop(p-vec2(-.482,.366),.086));
      film=max(film,drop(p-vec2(.439,-.082),.064));
      gl_FragColor=vec4(0.,0.,0.,film*(-pressure));
      return;
    }
    vec3 clay=texture2D(stampMap,brush).rgb;
    gl_FragColor=vec4(clay*pressure,0.);
  }
`

const capacity=1456
const resolution=1792
export class Prints {
  buffer=new T.WebGLRenderTarget(resolution,resolution,{depthBuffer:false})
  private prior=this.buffer.clone()
  get buffers(){return [this.buffer,this.prior]}
  private drawnAt=new T.Vector3()
  uniforms={
    oldPrints:{value:this.prior.texture},
    oldPrintSpace:{value:new T.Vector3()},
    printChanged:{value:0},
    footprintSpace:{value:new T.Vector3(0,0,1/54)},
    footprintMap:{value:this.buffer.texture},
    focusSense:{value:0}
  }
  presses=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4).setUsage(T.DynamicDrawUsage)
  rules=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4).setUsage(T.DynamicDrawUsage)
  mesh:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
  last=1e6
  drawn=-1
  pending=true
  invalidate(){
    this.drawnAt.setScalar(0)
    this.pending=true
  }
  constructor(){
    const g=new T.InstancedBufferGeometry()
    const plane=new T.PlaneGeometry(2,2)
    g.setAttribute('position',plane.getAttribute('position'))
    g.setIndex(plane.getIndex())
    g.setAttribute('stamp',this.presses)
    g.setAttribute('choice',this.rules)
    const mat=new T.ShaderMaterial({
      vertexShader,fragmentShader,uniforms:{...this.uniforms,stampMap:{value:atlas()}},
      depthTest:false,depthWrite:false,transparent:true,blending:T.CustomBlending,
      blendEquation:T.MaxEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor
    })
    this.mesh=new T.Mesh(g,mat)
    this.mesh.frustumCulled=false
  }

  update(w:World,camera:T.PerspectiveCamera){
    const focus=w.playerAnimal
    this.uniforms.focusSense.value=w.observer?0:focus.focus
    const p=camera.position
    const tiny=focus.kind==='raptor'||(w.observer&&p.y<2)
    const span=tiny?28:56
    const center=this.uniforms.footprintSpace.value
    const jumped=Math.abs(1/center.z-span)>.01||Math.abs(center.x-p.x)>span*.11||Math.abs(center.y-p.z)>span*.11
    const current=w.tracks.at(-1)?.time??0
    if(!jumped&&w.erosion-this.drawn<.79){
      if(this.last===current)return
      let close=false
      for(let i=w.tracks.length-1;i>=0;i--){
        const e=w.tracks[i]
        if(e.time<=this.last)break
        if(Math.max(Math.abs(e.x-p.x),Math.abs(e.z-p.z))<span*.62){close=true;break}
      }
      this.last=current
      if(!close)return
    }
    this.drawn=w.erosion
    this.last=current
    if(jumped){
      const size=span/resolution
      center.set(Math.round(p.x/size)*size,Math.round(p.z/size)*size,1/span)
    }
    let n=0
    for(let i=w.tracks.length-1;i>=0&&n<capacity;i--){
      const e=w.tracks[i]
      if(Math.max(Math.abs(e.x-center.x),Math.abs(e.z-center.y))>span*.51+1)continue
      const a=w.animals[e.source],fore=(e.foot??0)>1
      const id=soles[a.kind][Number(fore)]
      const size=e.length??.48
      const age=w.erosion-(e.printedAt??0)
      const wet=e.material==='mud'?1:e.material==='stone'?.224:.601
      const pressure=clamp(.489+Math.sqrt(e.strength)*.73)*wet*(1-smooth(24,108,age))
      this.presses.setXYZW(n,e.x,e.z,e.yaw??0,size)
      this.rules.setXYZW(n,id,e.side??1,pressure,0)
      n++
      // Share the pressure map's unused channel. A stain must never
      // depress the ground, raise a rim or flatten a plant by itself.
      if(e.stain&&n<capacity){
        const fresh=freshness(w,e)
        if(fresh>.005){
          const stain=e.stain
          const r=.372+.175*clamp(size/.48)
          this.presses.setXYZW(n,stain.x,stain.z,stain.turn,r)
          this.rules.setXYZW(n,0,e.side??1,0,Math.sqrt(fresh))
          n++
        }
      }
    }
    this.mesh.geometry.instanceCount=n
    this.presses.needsUpdate=this.rules.needsUpdate=true
    this.pending=true
  }
  render(renderer:T.WebGLRenderer,c:T.Camera){
    const u=this.uniforms
    u.printChanged.value=0
    if(!this.pending)return
    if(this.drawnAt.z){
      // A stamp can suddenly fold a stem. Retain the previous pressure
      // image with its own snapped origin, even across a span change.
      const saved=this.buffer
      this.buffer=this.prior
      this.prior=saved
      u.footprintMap.value=this.buffer.texture
      u.oldPrints.value=this.prior.texture
      u.oldPrintSpace.value.copy(this.drawnAt)
      u.printChanged.value=1
    }else u.oldPrints.value=this.buffer.texture
    this.drawnAt.copy(u.footprintSpace.value)
    renderer.setClearColor(0,0)
    renderer.setRenderTarget(this.buffer)
    renderer.render(this.mesh,c)
    this.pending=false
  }
}
