import * as T from 'three'
import { clamp, mix, noise, smooth, sq } from '../math.ts'
import { ground, riverZ, volcano } from '../terrain.ts'
import { beaten } from '../sim/pass.ts'
import { cover, type Habitat } from '../sim/habitat.ts'
import { Sky, skyParams } from './sky.ts'
import { fadeShadows } from './lighting.ts'
import { Prints } from './prints.ts'
import { ContactField, contactSource } from './contact.ts'
import { columns } from './basalt.ts'
import { rings } from './caustics.ts'

/** One atlas per material property on disk. Individual layers on the GPU
 * permit seamless filtering, mip maps and repeat across the banks. */
let unpacked:Promise<[Uint8Array,Uint8Array]>|undefined
export function prepareGround(){
  unpacked??=new Promise((resolve,reject)=>{
    const task=new Worker(new URL('./atlas-worker.ts',import.meta.url),{type:'module'})
    task.onerror=error=>{task.terminate();reject(error)}
    task.onmessage=({data})=>{
      task.terminate()
      if(typeof data==='string')reject(Error(data))
      else resolve(data)
    }
    task.postMessage(['beds','facets'].map(key=>new URL('/valley/'+key+'.webp',location.href).href))
  })
  return unpacked
}

function layers(pixels:Uint8Array,colour:boolean){
  const n=1024
  const map=new T.DataArrayTexture(pixels,n,n,9)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  if(colour)map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  map.needsUpdate=true
  return map
}

// Ground, boulders and eroded scarps share these two arrays. A zoomed-in
// ledge should not need a second copy of the ground's 18 texture layers.
let groundLayers:Promise<T.DataArrayTexture[]>|undefined
export function terrainMaps(){
  return groundLayers??=prepareGround().then(([beds,facets])=>[layers(beds,true),layers(facets,false)])
}

// Broad paths persist between weather events. The local track layer is separate.
export function trail(x:number,z:number){
  const sweep=1-smooth(.94,3.98,Math.abs(x-.54-Math.sin(z*.167)*2.34+noise(x*.22,z*.29)*.64))
  const bank=1-smooth(1.42,3.806,Math.abs(Math.abs(z-riverZ(x))-15.25-noise(x*.072,17)*3.1))
  const side=1-smooth(.22,2.38,Math.abs(z+x*.478-17.23-5.3*noise(x*.041,-3.22)))
  return Math.max(.812*beaten(x,z),sweep*(1-smooth(25,82,Math.abs(z))),.742*bank*(1-smooth(104,201,Math.abs(x))),side)
}

const varying=`
varying vec3 vGround;
varying vec4 vField;
varying vec3 vUpright;
`
const textures=skyParams+contactSource+rings+varying+`
uniform highp sampler2DArray earth;
uniform highp sampler2DArray relief;
uniform sampler2D shelter;
uniform sampler2D footprintMap;
uniform vec3 footprintSpace;
uniform float focusSense;
float depthOfStep(vec2 p){
  return dot(texture2D(footprintMap,p).rg,vec2(1.,-.615));
}
struct SoilSample {vec3 col;vec2 grad;float friction;};
SoilSample sampleSoil(vec2 points,float id){
  vec3 c=texture(earth,vec3(points,id)).rgb;
  vec3 n=texture(relief,vec3(points,id)).rgb;
  return SoilSample(c,n.rg*vec2(2.,-2.)+vec2(-1.,1.),n.b);
}
SoilSample combine(SoilSample a,SoilSample b,float t){
  return SoilSample(mix(a.col,b.col,t),mix(a.grad,b.grad,t),mix(a.friction,b.friction,t));
}
float riverLevel(float x){
  return (x< -213.?29.:0.)+moisture.z*(1.-smoothstep(125.,244.,x));
}
`

// The channels are (base colour), (normal x, normal y, roughness).
// Layers are millimetre silt, small gravel, mud litter, moss, rock, sand,
// packed earth, damp needle duff and fine upland moss, each at its own scale.
const paint=`
  vec3 worldN=normalize(vUpright);
  vec2 flatPosition=vGround.xz;
  float water=riverLevel(vGround.x);
  float level=vGround.y-water;
  float dst=distance(cameraPosition,vGround);
  vec4 vein=texture2D(worldNoise,flatPosition*.0037);
  vec4 tuft=texture2D(worldNoise,flatPosition*.0259);
  vec4 grains=texture2D(worldNoise,flatPosition*.1213);
  float variation=(vein.g-.49)+.44*(vein.a-.54)+.21*(tuft.g-.5);
  float glade=vField.x;
  float rut=clamp(vField.y+1.236*(tuft.a-.512)+.241*(tuft.b-.56),0.,1.);
  float beach=smoothstep(129.,210.,vGround.x);
  vec2 exposure=texture2D(shelter,(flatPosition+384.)/768.).rg;
  float roof=1.-exposure.g;
  float shore=level+.881*(tuft.g-.54)+.293*(grains.a-.52);
  float moistureBand=1.-smoothstep(.064,.738,shore+.208*variation);
  float steep=smoothstep(.058,.367,1.-worldN.y+.099*variation);
  float rock=max(steep,smoothstep(13.,38.,level+variation*8.)*.537);
  float wet=clamp(1.-smoothstep(-.037,.338,level+.105*variation+.034*grains.b)+
    moisture.x*(.282+.203*tuft.g)+.122*moistureBand,0.,1.);
  float shelf=(1.-smoothstep(-.196,.128,shore));
  float gravel=clamp((tuft.a-.411)*1.78+(grains.a-.499)*.48+(.556-variation)*shelf,0.,1.);
  float meadow=smoothstep(.234,.994,shore)*glade;
  float fringe=smoothstep(.186,.879,shore+glade*.286-beach*.366);
  vec2 tc=flatPosition+vec2(vein.b,vein.a)*.193;
  SoilSample silt=sampleSoil(tc*.38,0.);
  SoilSample gravelBed=sampleSoil(tc*.41,1.);
  SoilSample sand=sampleSoil(tc*.322,5.);
  SoilSample litter=sampleSoil(tc*.444,2.);
  SoilSample moss=sampleSoil(tc*.251,3.);
  SoilSample packedBed=sampleSoil(tc*.289,6.);
  SoilSample duff=sampleSoil(mat2(.173,.238,-.238,.173)*tc,7.);
  SoilSample cushion=sampleSoil(tc*.093,8.);
  vec2 cliffFace=abs(worldN.x)>abs(worldN.z)?vGround.zy:vGround.xy;
  vec2 cliff=worldN.y<.862?cliffFace*vec2(1.,-1.):flatPosition;
  SoilSample granite=sampleSoil(cliff*.109+vec2(.11*vein.g),4.);
  // Break regular material repetition on open slopes using a second scale.
  vec3 strata=texture(earth,vec3(cliff*.031+vec2(vGround.y*.011,0.),4.)).rgb;
  granite.col=mix(granite.col,strata,.38)*vec3(.474,.6,.718);
  granite.col*=1.+.424*variation;
  float basin=1.-smoothstep(.184,.473,level);
  sand.col*=vec3(1.31,1.176,.982);
  silt.col*=vec3(1.026,.918,.81);
  gravelBed.col*=vec3(.911,.913,.843);
  litter.col*=vec3(1.26,1.459,1.281);
  moss.col*=vec3(.896,1.221,.812);
  packedBed.col*=vec3(.774,.819,.726);
  duff.col*=vec3(.354,.516,.293);
  cushion.col*=vec3(.693,.928,.916);
  cushion.grad*=1.24;
  float tracks=clamp(rut+basin*.35,0.,1.);
  SoilSample soil=combine(silt,sand,clamp(.321+.41*tuft.g+.48*beach-.48*tracks,0.,1.));
  soil=combine(soil,gravelBed,gravel*(.33+.67*shelf));
  float wood=clamp(.57+1.18*glade+variation*.34+tuft.g*.39-tracks*1.114+.754*roof,0.,1.);
  float edge=smoothstep(.193,.66,level)*smoothstep(.15,.83,tracks+tuft.b*.33);
  soil=combine(soil,packedBed,edge*(.47+.461*grains.g));
  // Humid cushions below the trees, fresh needle beds at their margins,
  // exposed gravel on grazed paths. Colour and relief wear together.
  float speckle=(grains.a-.5)*.443+(grains.b-.5)*.173+(tuft.g-.43)*.933;
  float verdant=.241+.442*glade+.13*meadow+1.037*variation+1.337*speckle+1.083*(vein.a-.52);
  verdant+=(.79-vField.z)*1.32+(grains.g-.53)*.804;
  verdant+=.101*roof-1.071*tracks-.24*beach;
  float age=smoothstep(.324,.79,tuft.a+.437*(vein.g-.52)-.43*roof+.15*(grains.b-.44));
  float needles=smoothstep(.294,.789,.42*glade+.718*roof+.241*tuft.g+.48*grains.a-.264*tracks);
  float green=smoothstep(.312,.691,verdant);
  float fine=smoothstep(.16,.71,verdant-.531*roof+.224*tuft.a);
  SoilSample floorMat=combine(moss,duff,.276+.694*age);
  floorMat=combine(floorMat,cushion,fine*(.341+.54*age));
  SoilSample mulch=combine(packedBed,litter,.289+.706*needles);
  SoilSample bed=combine(mulch,floorMat,green);
  soil=combine(soil,bed,wood*fringe);
  soil=combine(soil,granite,rock);
  vec3 natural=soil.col*(.924+variation*.764+(.115*tuft.a+.119*grains.a));
  float scuff=smoothstep(.52,.741,tuft.a+.195*(grains.a-.47))*.34*tracks;
  float shade=(.356+.644*exposure.r)*(.546+.454*exposure.g);
  natural*=mix(1.,.51,wet*.83+.17*moistureBand);
  natural*=1.-scuff*.61;
  natural*=shade*(.806+.218*vField.z);
  natural*=mix(vec3(1.),vec3(.927,1.029,.739),green*fringe*(1.-rock)*wood);
  natural=mix(natural,vec3(.126,.123,.119)*(.52+vein.a)*shade,moisture.w*.463*smoothstep(2.,16.,level));
  float sub=1.-smoothstep(-1.32,.05,level);
  natural=mix(natural,natural*vec3(.43,.64,.682)+vec3(.006,.011,.01),sub*.854);
  diffuseColor.rgb=max(natural,vec3(.002));
  if(vField.w>.1){
    vec2 fiber=vec2(dot(vGround.xz,vec2(.17,.234)),vGround.y*.061);
    vec3 fold=texture2D(worldNoise,fiber).gab;
    vec3 flake=texture2D(worldNoise,fiber*vec2(1.71,4.7)).gba;
    vec3 mineral=granite.col*vec3(.471,.639,.811)*(.662+.739*fold.x+.363*flake.y);
    float seam=sin(vGround.y*21.84+fold.y*16.+fold.z);
    mineral*=1.-.327*smoothstep(.851,.995,seam)*smoothstep(.341,.84,fold.x);
    float seep=1.-smoothstep(.134,.84,fold.y+.18*flake.y+.1*worldN.y);
    float sprayZone=1.-smoothstep(8.,23.,distance(vGround.xz,vec2(-209.,7.)));
    wet=clamp(max(wet,sprayZone*.36)+seep*.77,0.,1.);
    float growth=smoothstep(.476,.831,fold.x+.253*(flake.y-.5)+.57*max(.0,worldN.y));
    mineral=mix(mineral,vec3(.053,.081,.021)*(.42+.771*flake.y),growth*.72);
    diffuseColor.rgb=mineral*vField.w*(.204+.81*vField.z)*(1.-wet*.51);
    soil.grad=granite.grad+vec2(fold.z-.5,.557*flake.x-.28)*.422;
    soil.friction=.54+.314*flake.z;
  }
  float gleam=smoothstep(.448,.863,tuft.g+.33*grains.a+.112*(vein.a-.5))*moistureBand;
  float slick=wet*wet*(.434+.519*gleam);
  vec2 mudN=soil.grad*(.929+rock*.312)*(1.-slick*.581);
  mudN*=1.-.556*smoothstep(22.,76.,dst);
  vec2 stepCoord=(flatPosition-footprintSpace.xy)*footprintSpace.z;
  float marked=1.-smoothstep(.338,.477,max(abs(stepCoord.x),abs(stepCoord.y)));
  vec3 imprint=vec3(.0);
  vec2 rimSlope=vec2(.0);
  if(marked>.0){
    vec2 printUV=stepCoord+.5+(grains.aa+grains.rb-1.)*.023*footprintSpace.z;
    imprint=texture2D(footprintMap,printUV).rgb*marked;
    if(dot(imprint,vec3(1.))>.001){
      vec2 texUnit=1./vec2(textureSize(footprintMap,0));
      rimSlope=vec2(depthOfStep(printUV+vec2(texUnit.x,0.))-depthOfStep(printUV-vec2(texUnit.x,0.)),
        depthOfStep(printUV+vec2(0.,texUnit.y))-depthOfStep(printUV-vec2(0.,texUnit.y)));
      rimSlope*=marked*(.652+.48*grains.b)*(1.-.5*sub);
      float churn=clamp(.721*imprint.x+.661*imprint.z+.338*imprint.y,0.,1.);
      diffuseColor.rgb=mix(diffuseColor.rgb,silt.col*.256,churn*.651);
      diffuseColor.rgb*=max(.182,1.-(.488+.231*focusSense)*imprint.x-.324*imprint.z+.286*imprint.y);
      // Grains pushed up on the rim are paler and rougher than the
      // compacted, water-filled centre. Break up the ridge in the tread.
      float displaced=imprint.y*(.44+.91*grains.g)*(1.-imprint.x*.78);
      float bankFace=clamp(.787+dot(rimSlope,vec2(.638,.433)),.172,1.306);
      diffuseColor.rgb+=displaced*bankFace*(.197+.188*focusSense)*(sand.col+vec3(.108,.053,.024));
      mudN*=1.-.723*imprint.x;
    }
  }
  // Only saturated, shallow hollows retain a smooth film. Raised rims,
  // steep banks and broken vegetation keep their diffuse roughness.
  float flatness=smoothstep(.949,.996,worldN.y);
  float runoff=flatness*(1.-smoothstep(.07,.24,vField.w));
  float mud=1.-.813*green*wood*fringe;
  float depression=.643*tuft.g+.298*grains.g+.14*grains.a+.123*(vein.a-.5);
  float pool=smoothstep(.621,.688,depression+.096*moistureBand+.084*tracks-.164*imprint.y);
  float retained=smoothstep(.36,.943,moisture.x+.29*moistureBand);
  float skinOfWater=runoff*retained*max(mud*pool,.982*smoothstep(.21,.89,imprint.x));
  skinOfWater*=smoothstep(-.046,.044,level)*(1.-smoothstep(27.,53.,dst));
  diffuseColor.rgb*=1.-.411*skinOfWater;
`
const micro=`
  vec3 axis=normalize(abs(worldN.x)<.995?cross(worldN,vec3(0.,0.,1.)):cross(worldN,vec3(0.,1.,0.)));
  vec3 tangentB=normalize(cross(axis,worldN));
  vec3 physicalNormal=normalize(worldN+axis*mudN.x+tangentB*mudN.y+vec3(rimSlope.x,0.,rimSlope.y));
  if(skinOfWater>.006){
    vec2 ripple=.027*(grains.zw-.5);
    if(moisture.y>.006&&dst<22.)
      ripple+=moisture.y*(.38*raindrops(flatPosition*2.7)+.31*raindrops(flatPosition.yx*3.86+41.));
    vec3 surface=normalize(vec3(-ripple.x,1.,-ripple.y));
    physicalNormal=normalize(mix(physicalNormal,surface,.947*skinOfWater));
  }
  normal=normalize(mat3(viewMatrix)*physicalNormal);
`
const finish=`
  roughnessFactor=clamp(.471+.464*soil.friction-.152*wet-.396*slick+.029*grains.a,.164,.927);
  roughnessFactor=mix(roughnessFactor,.409+.208*(1.-moisture.x),imprint.x*.72);
  roughnessFactor=mix(roughnessFactor,.816,imprint.y*.71);
  roughnessFactor=mix(roughnessFactor,.893,1.-smoothstep(-.116,-.014,level));
  roughnessFactor=mix(roughnessFactor,.136+.077*moisture.y+.045*grains.b,skinOfWater);
`

function canopyMap(habitat:Habitat){
  const n=1792,s=n/768,texture=new Uint8Array(n*n*2).fill(255)
  for(const ob of habitat.obstacles){
    const cypress=ob.type==='cypress'
    const tree=cypress||ob.type==='conifer'||ob.type==='fernTree'
    const crown=tree?ob.height*(cypress?.21:.151):ob.r*.94
    const radius=Math.max(2.27*ob.r,crown)*1.34*s
    const u=n*.5+ob.x*s,v=n*.5+ob.z*s
    const baseWidth=ob.r*s*.17,maxWidth=ob.r*2.83*s+.362
    for(let j=Math.max(0,Math.floor(v-radius));j<=v+radius&&j<n;j++){
      const dz=j+.5-v
      const width=Math.sqrt(Math.max(0,radius*radius-dz*dz))
      for(let i=Math.max(0,Math.ceil(u-.5-width));i<=u-.5+width&&i<n;i++){
        const dx=i+.5-u
        const d=Math.sqrt(dx*dx+dz*dz)
        const base=1-smooth(baseWidth,maxWidth,d)
        const height=1-smooth(0,radius,d)
        const k=(j*n+i)*2
        texture[k]*=1-.943*base
        texture[k+1]*=1-.719*height
      }
    }
  }
  const map=new T.DataTexture(texture,n,n,T.RGFormat)
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

function beyond(x:number,z:number){
  if(Math.abs(x)<344&&Math.abs(z)<274)return ground(x,z)
  const d=Math.hypot(x-volcano.x,z-volcano.z)
  const ridge=noise(x*.009,z*.009,711)*17+noise(x*.029,z*.03,19)*11+noise(x*.079,z*.077,579)*4.1
  const rim=29+32*noise(x*.002,z*.003)+ridge+9*noise(z*.015,x*.021)
  const ocean=smooth(194,272,x+noise(x*.019,z*.018)*40)
  const high=mix(rim,-16+ridge*.19,ocean)
  const boundary=smooth(.15,1,Math.max((Math.abs(x)-328)/106,(Math.abs(z)-264)/99))
  const base=boundary===1?high:mix(ground(x,z),high,boundary)
  if(d>=282)return base
  const angle=Math.atan2(x-volcano.x,z-volcano.z)
  const teeth=noise(x*.067,z*.066,533)*1.1+noise(x*.151,z*.195,19)*.73
  const fluting=(Math.sin(angle*23.+noise(x/80,z/80))+.76*Math.sin(angle*41.42))*.037
  const range=Math.max(0,d*(1+fluting)+4*noise(x/18,z/19))
  const taper=Math.max(0,1-(Math.max(0,range-19)/233)**.846)
  const summit=19+108*taper**1.25+ridge*.194+teeth*1.6-18*(1-smooth(0,19,range))
  return mix(base,Math.max(base,summit),1-smooth(218,282,d))
}

const size=48
type Tile={x:number;z:number;mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;steps:number;distance:number;level:number}
const indexCache=new Map<number,T.BufferAttribute>()

/** Same two triangles per cell as the collision field. Skirts close the gaps
 * between levels. The outer edge of the player area blends into distant rock. */
function patch(x:number,z:number,width:number,n:number,depth=width){
  const step=width/n,stride=depth/n,l=n+1,rows=l*l,vertices=rows+4*l
  const pos=new T.BufferAttribute(new Float32Array(vertices*3),3)
  const normal=new T.BufferAttribute(new Float32Array(vertices*3),3)
  const data=new T.BufferAttribute(new Float32Array(vertices*4),4)
  const h=new Float32Array((l+2)*(l+2))
  const length=l+2
  for(let j=-1;j<=l;j++)for(let i=-1;i<=l;i++)h[(j+1)*length+i+1]=beyond(x+i*step,z+j*stride)
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const u=x+i*step,v=z+j*stride
    const k=j*l+i,m=(j+1)*length+i+1
    const y=h[m]
    const dx=h[m-1]-h[m+1],dz=h[m-length]-h[m+length]
    const ny=2*step,inv=1/Math.sqrt(dx*dx+dz*dz+ny*ny)
    const occlusion=clamp(.884-(h[m-1]+h[m+1]+h[m-length]+h[m+length]-4*y)*.26/step)
    pos.setXYZ(k,u,y,v)
    normal.setXYZ(k,dx*inv,ny*inv,dz*inv)
    const far=y>38||Math.abs(u)>367||Math.abs(v)>301
    data.setXYZW(k,far?.56:cover(u,v),far?0:trail(u,v),occlusion,0)
  }
  const sink=Math.min(9,.065+step*.67)
  for(let i=0;i<=n;i++){
    const rim=[i,i*l+n,rows-1-i,(n-i)*l]
    for(let edge=0;edge<4;edge++){
      const from=rim[edge],to=rows+edge*l+i
      pos.copyAt(to,pos,from)
      normal.copyAt(to,normal,from)
      data.copyAt(to,data,from)
      pos.setY(to,pos.getY(to)-sink)
    }
  }
  let index=indexCache.get(n)
  if(!index){
    const indices:number[]=[]
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const k=j*l+i
      indices.push(k,k+l,k+1,k+1,k+l,k+l+1)
    }
    for(let i=0;i<n;i++){
      const rim=[i,i*l+n,rows-1-i,(n-i)*l],d=[1,l,-1,-l]
      for(let edge=0;edge<4;edge++){
        const a=rim[edge],b=a+d[edge],c=rows+edge*l+i
        indices.push(a,b,c,c,b,c+1)
      }
    }
    index=new T.Uint16BufferAttribute(indices,1)
    indexCache.set(n,index)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',pos)
  g.setAttribute('normal',normal)
  g.setAttribute('bed',data)
  g.setIndex(index)
  g.computeBoundingSphere()
  return g
}

export class Soil {
  prints=new Prints()
  contacts=new ContactField()
  terrain:T.MeshStandardMaterial
  tiles:Tile[]=[]
  ring:T.Group
  shelter:T.DataTexture
  ready:Promise<void>
  private lastX=1e5
  private lastZ=1e5
  private pending:Tile[]=[]
  constructor(scene:T.Scene,sky:Sky,habitat:Habitat){
    const material=this.terrain=new T.MeshStandardMaterial({roughness:.78})
    this.shelter=canopyMap(habitat)
    const ring=this.ring=new T.Group()
    ring.name='Watershed'
    scene.add(ring)
    ring.add(columns(habitat,material))
    this.ready=terrainMaps().then(([earth,relief])=>{
      material.customProgramCacheKey=()=> 'bank'
      material.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,sky.params,this.prints.uniforms,this.contacts.uniforms,
          {earth:{value:earth},relief:{value:relief},shelter:{value:this.shelter}})
        shader.vertexShader='attribute vec4 bed;\n'+varying+shader.vertexShader
          .replace('#include <project_vertex>',`
            #include <project_vertex>
            vGround=position;
            vUpright=normal;
            vField=bed;
          `)
        shader.fragmentShader=textures+fadeShadows(shader.fragmentShader,'vGround')
          .replace('#include <color_fragment>','#include <color_fragment>\n'+paint)
          .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+finish)
          .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+micro)
          .replace('#include <lights_physical_fragment>',`
            #include <lights_physical_fragment>
            material.specularColor=mix(material.specularColor,vec3(.02037),skinOfWater);
          `)
          .replace('#include <opaque_fragment>',`
            float contactShade=contactAt(flatPosition).r*(1.-vField.w);
            outgoingLight*=1.-.84*contactShade;
            #include <opaque_fragment>
          `)
      }
      material.needsUpdate=true
    })
    for(let j=-7;j<7;j++)for(let i=-8;i<8;i++){
      const x=i*size,z=j*size
      const d=Math.hypot(x+size*.5,z+size*.5-18)
      const steps=d<67?96:d<135?48:d<244?24:12
      const mesh=new T.Mesh(patch(x,z,size,steps),material)
      mesh.receiveShadow=true
      mesh.castShadow=d<102
      ring.add(mesh)
      this.tiles.push({x,z,mesh,steps,distance:d,level:steps})
    }
    // Extensions beyond the watershed enclose the skyline without a flat sky card.
    for(let j=-4;j<4;j++)for(let i=-4;i<4;i++){
      if(j>=-1&&j<1&&i>=-1&&i<1)continue
      const mesh=new T.Mesh(patch(i*384,j*336,384,j===-2&&Math.abs(i)<=1?88:44,336),material)
      mesh.receiveShadow=false
      ring.add(mesh)
    }
  }

  /** Paint a low-frequency footprint of the long-lived understorey into
   * the static ambient texture, before the first upload to the GPU. */
  shelterPlant(x:number,z:number,r:number){
    const {width:n,data}=this.shelter.image
    if(!data)return
    const px=n/768
    const u=n*.5+x*px,v=n*.5+z*px
    const radius=.52+px*1.287*r
    if(r<.189)return
    for(let i=Math.max(0,Math.floor(u-radius));i<=u+radius&&i<n;i++){
      for(let j=Math.max(0,Math.floor(v-radius));j<=v+radius&&j<n;j++){
        const d=(sq(i+.5-u)+sq(j+.5-v))/(radius*radius)
        if(d>1)continue
        const k=(i+j*n)*2
        data[k]*=1-.54*(1-d)**2.8
        data[k+1]*=1-.186*(1-d)**1.43
      }
    }
  }

  update(p:T.Vector3){
    if(sq(p.x-this.lastX)+sq(p.z-this.lastZ)>sq(3)){
      this.lastX=p.x
      this.lastZ=p.z
      this.pending.length=0
      for(const tile of this.tiles){
        const d=tile.distance=Math.hypot(tile.x+size*.5-p.x,tile.z+size*.5-p.z)
        const last=tile.steps
        tile.mesh.castShadow=d<174
        tile.level=d<(last===96?86:76)?96:d<(last>=48?156:142)?48:d<(last>=24?249:232)?24:12
        if(tile.level!==last)this.pending.push(tile)
      }
      this.pending.sort((a,b)=>b.distance-a.distance)
    }
    for(let i=0;i<3;i++){
      const item=this.pending.pop()
      if(!item)break
      const old=item.mesh.geometry
      item.steps=item.level
      item.mesh.geometry=patch(item.x,item.z,size,item.steps)
      old.dispose()
      if(item.steps>=48)break
    }
  }
}
