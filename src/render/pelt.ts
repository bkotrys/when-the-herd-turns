import * as T from 'three'
import { microstructure } from './microstructure.ts'
import { clamp, mix, random, smooth, TAU } from '../math.ts'

/** Shoulder, hip, atlas and the four flexible segments of the tail. The
 * limb chains and the two ear bases are appended in left/right pairs. */
export const joints:[number,number,number,number][]=[
  [-1,0,.131,-.098],[0,0,.149,.044],[1,0,.168,.126],
  [0,0,.124,-.171],[3,0,.093,-.247],[4,0,.071,-.328],[5,0,.053,-.397]
]
for(const z of [-1,1])for(const x of [-1,1]){
  const rear=z<0
  const i=joints.length
  joints.push([rear?0:1,.046*x,.14,rear?-.101:.09],
    [i,.058*x,.079,rear?-.062:.069],[i+1,.057*x,.029,rear?-.131:.11])
}
for(const x of [-1,1])joints.push([2,.046*x,.194,.137])

type Skin=[primary:number,secondary:number,blend:number]
type Section=[z:number,y:number,width:number,depth:number]
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const pigment=(colour:string)=>new T.Color(colour)
const dark=pigment('#382417'),buff=pigment('#cab085'),sable=pigment('#79513c')
const russet=pigment('#a57246'),soot=pigment('#241912'),ivory=pigment('#ecd9ae')
const bare=pigment('#8a5c4d'),wet=pigment('#160e0a')
const linked=(bone:number):Skin=>[bone,0,0]

// A single surface narrows from rump to tail. Cheeks, brow arch, a black
// eye stripe and thin chin share the exact same cross sections as the muzzle.
const section:Section[]=[
  [-.484,.043,.001,.001],[-.469,.043,.008,.009],[-.437,.049,.015,.015],
  [-.399,.053,.018,.018],[-.335,.065,.017,.018],[-.286,.076,.019,.018],
  [-.249,.097,.022,.023],[-.205,.111,.023,.024],[-.184,.126,.034,.038],
  [-.172,.132,.051,.056],[-.146,.134,.068,.073],[-.11,.139,.077,.081],
  [-.071,.144,.069,.076],[-.032,.137,.064,.071],[.019,.14,.065,.069],
  [.059,.151,.068,.072],[.093,.157,.062,.066],[.118,.16,.054,.06],
  [.132,.167,.051,.055],[.152,.167,.058,.054],[.176,.163,.052,.048],
  [.191,.154,.043,.04],[.209,.148,.029,.029],[.227,.144,.022,.021],
  [.242,.144,.014,.013],[.252,.145,.004,.004]
]

function spine(z:number):Skin{
  if(z<-.35)return [6,5,smooth(-.421,-.351,z)]
  if(z<-.281)return [5,4,smooth(-.351,-.281,z)]
  if(z<-.212)return [4,3,smooth(-.281,-.212,z)]
  if(z<-.15)return [3,0,smooth(-.215,-.151,z)]
  if(z<.091)return [0,1,smooth(-.087,.071,z)]
  return [1,2,smooth(.091,.141,z)]
}

function pattern(z:number,up:number){
  const c=sable.clone()
  if(z<-.185){
    c.lerp(soot,.51+.31*Math.cos(z*117)).lerp(dark,smooth(-.41,-.46,z))
  }else{
    const shoulder=smooth(-.116,-.032,z)*(1-smooth(.029,.121,z))
    const throat=smooth(.08,.121,z)
    const rail=.19*Math.sin(52*z)+.039*Math.sin(123*z)
    c.lerp(russet,.28+.607*throat).lerp(dark,smooth(.16,.967,up)*(.96-.14*shoulder))
    c.lerp(buff,smooth(-.06,-.79,up)).lerp(ivory,throat*smooth(-.34,-.81,up))
    const stripe=1-smooth(.059,.201,Math.abs(up-.583-rail))
    c.lerp(buff,stripe*smooth(.104,.03,z)*.59)
    if(z>.121){
      const mask=smooth(.113,.149,z)*(1-smooth(.187,.224,z))
      c.lerp(soot,mask*(1-smooth(.101,.371,Math.abs(up-.193))))
      c.lerp(ivory,mask*.736*(1-smooth(.069,.247,Math.abs(up-.492))))
      if(z>.205)c.lerp(dark,(1-smooth(.014,.093,Math.abs(up+.41)))*.971)
      if(z>.239)c.lerp(wet,smooth(.231,.246,z))
    }
  }
  return c
}

class Coat {
  p:number[]=[]
  c:number[]=[]
  skin:number[]=[]
  weight:number[]=[]
  sheen:number[]=[]
  tris:number[]=[]
  u=random(17)
  emit(p:T.Vector3,c:T.Color,group:Skin,shine=0){
    this.p.push(p.x,p.y,p.z)
    this.c.push(c.r,c.g,c.b)
    const [a,b,t]=group
    this.skin.push(a,b,0,0)
    this.weight.push(1-t,t,0,0)
    this.sheen.push(shine)
    return this.sheen.length-1
  }
  band(n:number,rows:number,make:(i:number,j:number,a:number)=>void){
    const first=this.sheen.length
    for(let i=0;i<rows;i++)for(let j=0;j<n;j++){
      make(i,j,TAU*j/n)
      if(!i)continue
      const a=first+(i-1)*n+j,b=j===n-1?a+1-n:a+1
      this.tris.push(a,b,a+n,b,b+n,a+n)
    }
  }
  body(){
    this.band(32,section.length,(i,_j,theta)=>{
      const [z,y,w,h]=section[i]
      const up=Math.sin(theta),right=Math.cos(theta)
      const cheek=1+Math.exp(-((z-.164)**2)*8110)*.083*smooth(.249,-.741,up)
      this.emit(v(w*right*cheek,y+h*up,z),pattern(z,up),spine(z),z>.239?.6:0)
    })
    // Individual guard hairs break the contour. A skipped row of the large
    // mesh would show up as a seam, so interpolate between the same sections.
    const u=this.u
    for(let k=0;k<4917;k++){
      const along=k<1484?mix(-.481,-.154,u()):mix(-.193,.197,u())
      let i=0
      while(i<section.length-2&&section[i+1][0]<along)i++
      const lo=section[i],hi=section[i+1],t=(along-lo[0])/(hi[0]-lo[0])
      const theta=u()*TAU
      const rx=Math.cos(theta),ry=Math.sin(theta)
      const r=mix(lo[2],hi[2],t),m=mix(lo[3],hi[3],t)
      const p=v(rx*r,ry*m+mix(lo[1],hi[1],t),along)
      const length=(.005+.014*u())*(1-.726*smooth(.1,.18,along))
      const q=p.clone().add(v(rx*length*.39,ry*length*.46,-length*(.6+.47*u())))
      const across=v(-ry,rx,u()-.5).multiplyScalar(.00073+.00112*u())
      const col=pattern(along,ry).multiplyScalar(.756+.572*u())
      const group=spine(along)
      const a=this.emit(p.clone().sub(across),col,group)
      this.emit(p.add(across),col,group)
      this.emit(q,col.multiplyScalar(1.23),group)
      if(k%2===0)this.tris.push(a,a+1,a+2)
      else this.tris.push(a,a+2,a+1)
    }
  }
  detail(s:number){
    const head=linked(2)
    const u=this.u
    // Cup the auricle toward the muzzle. Both rims can turn independently.
    const ear=linked(s<0?19:20)
    const outlined=[.002,.249,.556,.79,.92,1]
    this.band(19,outlined.length,(i,_j,theta)=>{
      const r=outlined[i],dx=Math.cos(theta)*r,dy=Math.sin(theta)*r
      const p=v((.047+.021*dx+.009*dy)*s,.217+.033*dy,.139-.011*dy-.012*dx+.009*r*r)
      const c=i===5?russet:i===4?soot:bare.clone().lerp(dark,.69*(1-r))
      this.emit(p,c,ear)
    })
    this.band(16,8,(i,_j,theta)=>{
      const t=i/7,phi=t*Math.PI
      const dx=Math.cos(phi),y=Math.sin(phi)*Math.sin(theta)
      const z=Math.sin(phi)*Math.cos(theta)
      const p=v(s*(.0472+.0068*dx-.0017*y-.0046*z),.173+.0087*y,.18+.0095*z)
      const c=i<1?pigment('#080809'):i<3?pigment('#291806'):i===3?pigment('#73431a'):dark
      this.emit(p,c,head,1)
    })
    for(let i=0;i<8;i++){
      const p=v(s*(.016+.0021*u()),.138+u()*.014,.226+.008*u())
      const q=p.clone().add(v(s*(.031+.037*u()),(u()-.5)*.045,(u()-.56)*.041))
      const a=this.emit(p,ivory,head)
      this.emit(p.clone().add(v(0,.00076,.00016)),buff,head)
      this.emit(q,sable,head)
      this.tris.push(a,a+1,a+2)
    }
  }

  limb(front:boolean,s:number){
    const bone=(front?13:7)+(s>0?3:0)
    const hip=front?1:0
    const rear:Section[]=[
      [-.127,.194,.024,.024],[-.103,.162,.038,.06],[-.092,.133,.039,.061],
      [-.082,.104,.036,.044],[-.062,.081,.026,.034],[-.083,.062,.021,.027],
      [-.112,.045,.016,.026],[-.135,.031,.011,.021],[-.121,.017,.013,.024],
      [-.11,.009,.017,.028],[-.106,.004,.014,.026]]
    const fore:Section[]=[
      [.07,.19,.021,.026],[.087,.153,.026,.039],[.087,.122,.026,.03],
      [.073,.096,.019,.023],[.065,.079,.014,.021],[.079,.062,.014,.016],
      [.092,.043,.012,.014],[.106,.029,.01,.013],[.111,.016,.014,.018],
      [.124,.009,.017,.029],[.127,.004,.014,.022]]
    this.band(12,fore.length,(i,_j,theta)=>{
      const [z,y,w,h]=(front?fore:rear)[i]
      const x=s*mix(.039,.057,smooth(0,4,i))
      const q=v(x+w*Math.cos(theta),y,z+h*Math.sin(theta))
      const c=sable.clone().lerp(dark,i/10).multiplyScalar(.913+.113*Math.cos(theta))
      const group:Skin=i<3?[hip,bone,i*.5]:i<6?[bone,bone+1,smooth(3,5,i)]:[bone+1,bone+2,smooth(6,8,i)]
      this.emit(q,c,group)
    })
    const u=this.u
    const bands=front?fore:rear
    // Feather the same skin weights across the shoulder and haunch.
    for(let j=0;j<(front?427:631);j++){
      const n=.12+u()*5.13,i=Math.floor(n),t=n-i
      const lo=bands[i],hi=bands[i+1]
      const theta=u()*TAU
      const w=mix(lo[2],hi[2],t),h=mix(lo[3],hi[3],t)
      const dx=Math.cos(theta),dz=Math.sin(theta)
      const x=s*mix(.039,.057,smooth(0,4,n))
      const y=mix(lo[1],hi[1],t)
      const p=v(x+dx*w,y,mix(lo[0],hi[0],t)+dz*h)
      const shine=smooth(4.8,1.3,n)
      const c=sable.clone().lerp(dark,n*.14).lerp(pattern(p.z,clamp((y-.14)*10,-.66,.61)),shine*.82)
      c.multiplyScalar(.714+.48*u())
      const group:Skin=n<2?[hip,bone,n*.5]:[bone,bone+1,smooth(3,5,n)]
      const q=p.clone().add(v(dx*.004,.0-.007-.011*u(),dz*.004-.003))
      const across=v(dz,0,-dx).multiplyScalar(.00126)
      const a=this.emit(p.clone().sub(across),c,group)
      this.emit(p.add(across),c,group)
      this.emit(q,c.multiplyScalar(1.11),group)
      this.tris.push(a,a+1,a+2)
    }
    for(let i=0;i<4;i++){
      const x=.057*s+(i-1.5)*.0069,z=(front?.141:-.093)+.004*Math.sin(i)
      this.band(6,4,(j,_n,theta)=>{
        const r=[.004,.00371,.0023,.00046][j]
        this.emit(v(x+Math.cos(theta)*r,.009+.003*Math.sin(.63*j)-.0018*j+r*Math.sin(theta),z+j*.0068),
          j>1?buff:dark,linked(bone+2))
      })
    }
  }
  build(){
    this.body()
    for(const s of [-1,1]){
      this.limb(false,s)
      this.limb(true,s)
      this.detail(s)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.skin,4))
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(this.weight,4))
    g.setAttribute('sheen',new T.Float32BufferAttribute(this.sheen,1))
    g.setIndex(this.tris)
    g.computeVertexNormals()
    return g
  }
}

export function fur(){
  const geometry=new Coat().build()
  const material=new T.MeshStandardMaterial({roughness:.846,side:T.DoubleSide,vertexColors:true})
  material.customProgramCacheKey=()=>'guard hair'
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float sheen; varying vec4 pelt;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n pelt=vec4(position,sheen);')
    shader.fragmentShader='varying vec4 pelt;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        vec3 flow=pelt.xyz+vec3(pelt.z*.18,.23*pelt.z,0.);
        vec2 fibre=flow.xy*vec2(1432.,1661.)+flow.z*vec2(37.,62.);
        fibre+=.93*sin(236.*flow.yx+1.79*sin(flow.z*53.+flow.xy*95.));
        float hairs=.63*sin(fibre.y+2.*sin(fibre.x*.621))+.37*cos(fibre.x+.9*sin(fibre.y*.821));
        float strands=1.-smoothstep(.00041,.0017,length(fwidth(flow)));
        diffuseColor.rgb*=1.+(.201*strands*hairs)*(1.-pelt.w);
        float roughnessFactor=mix(.862,.136,pelt.w);
      `)
      .replace('#include <opaque_fragment>',`
        float rim=1.-abs(dot(normal,normalize(vViewPosition)));
        // The smooth eye carries the reflected sky. The coat is a rough,
        // backlit surface, so it only receives diffuse grazing scatter.
        outgoingLight+=rim*rim*reflectedLight.indirectDiffuse*.624*(1.-pelt.w);
        #ifdef USE_ENVMAP
          if(pelt.w>.1){
            // The tear film is much smoother than the fur and eyelid.
            vec3 tear=getIBLRadiance(normalize(vViewPosition),normal,.097);
            outgoingLight+=tear*(.041+.36*pow(max(.0,rim),5.))*pelt.w;
          }
        #endif
        #include <opaque_fragment>
      `)
    microstructure(shader,'fur','vec2(flow.y*9.1+flow.x*5.,flow.z*6.7)','1.-.982*pelt.w',.714,.235)
  }
  return {geometry,material}
}
