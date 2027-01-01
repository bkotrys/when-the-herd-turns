import * as T from 'three'
import {smooth,sq} from '../math.ts'
import type {Habitat} from '../sim/habitat.ts'
import {size,subdivisions,tileDistance,type Patch} from './landform.ts'
import {Shoreline} from './shoreline.ts'
import {catchment} from './watershed.ts'
import {hillLight,rockFace} from './hill-light.ts'
import {TerrainStream} from './terrain-stream.ts'
import {linkParent,TerrainMorph} from './terrain-morph.ts'
import { Sky, skyParams } from './sky.ts'
import { fadeShadows } from './lighting.ts'
import { Prints } from './prints.ts'
import { ContactField, contactSource } from './contact.ts'
import type {RockPlant} from './scree.ts'
import { columns } from './basalt.ts'
import { rings } from './caustics.ts'
import {earthRelief,printRelief} from './earth-relief.ts'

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
    task.postMessage(['beds','facets','heights'].map(key=>new URL('/valley/'+key+'.webp',location.href).href))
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

export {trail} from './landform.ts'

const varying=`
varying vec3 vGround;
varying vec4 vField;
varying vec3 vUpright;
varying vec3 vRidge;
`
const textures=skyParams+contactSource+rings+varying+`
uniform highp sampler2DArray earth;
uniform highp sampler2DArray relief;
uniform sampler2D shelter;
uniform sampler2D tributaries;
uniform sampler2D footprintMap;
uniform vec3 footprintSpace;
uniform float focusSense;
float depthOfStep(vec2 p){
  return dot(texture2D(footprintMap,p).rg,vec2(1.,-.615));
}
`+earthRelief+printRelief+`
float riverLevel(float x){
  return (x< -213.?29.:0.)+moisture.z*(1.-smoothstep(125.,244.,x));
}
`

// The channels are (base colour), (normal x, normal y, roughness, height).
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
  float rut=clamp(vField.y+1.336*(tuft.a-.512)+.476*(tuft.b-.56),0.,1.);
  float beach=smoothstep(129.,210.,vGround.x);
  vec2 exposure=texture2D(shelter,(flatPosition+384.)/768.).rg;
  float roof=1.-exposure.g;
  // A rooted clump breaks up the bare track at its margins. Smaller
  // hollows trap needles and moss. Coarse gravel remains in the open.
  float mound=smoothstep(.094,.594,1.-exposure.r+.369*roof);
  float braid=.671*(grains.z-.5)+.46*(tuft.w-.5)+.42*(grains.g-.5);
  rut*=1.-.744*mound;
  rut=smoothstep(.031,.994,rut+braid*.394);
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
  float basin=1.-smoothstep(.184,.473,level);
  float tracks=clamp(rut+basin*.35,0.,1.);
  float wood=clamp(.536+1.254*glade+variation*.48+tuft.g*.43-tracks*1.176+.754*roof+.334*mound,0.,1.);
  float edge=smoothstep(.193,.66,level)*smoothstep(.15,.83,tracks+tuft.b*.33);
  float speckle=(grains.a-.5)*.443+(grains.b-.5)*.173+(tuft.g-.43)*.933;
  float verdant=.241+.442*glade+.13*meadow+1.037*variation+1.337*speckle+1.083*(vein.a-.52);
  // Keep the grazing trails open. Local elevation, bare tracks and
  // the salt line outweigh the surrounding colour of the canopy.
  verdant+=(.79-vField.z)*1.32+(grains.g-.53)*.804;
  verdant+=.151*roof-.828*tracks-.24*beach+.198*fringe+.317*mound+.691*braid;
  float age=smoothstep(.324,.79,tuft.a+.437*(vein.g-.52)-.43*roof+.15*(grains.b-.44));
  float needles=smoothstep(.294,.789,.42*glade+.718*roof+.241*tuft.g+.48*grains.a-.264*tracks);
  float green=smoothstep(.312,.691,verdant);
  float fine=smoothstep(.16,.71,verdant-.531*roof+.224*tuft.a);
  float sandMix=clamp(.321+.41*tuft.g+.48*beach-.48*tracks,0.,1.);
  // Gravel sorts into narrow streaks along the high-water mark.
  // Leave furrows of fine damp silt between their raised edges.
  float levee=1.-smoothstep(.085,.61,abs(level-.105+.127*(tuft.b-.5)));
  float sorted=smoothstep(.417,.676,grains.g+.416*(tuft.a-.5)+.182*(grains.b-.5));
  float stones=mix(gravel*(.33+.67*shelf),.09+.823*sorted,levee*.836*(1.-beach));
  float packedShare=edge*(.47+.461*grains.g);
  float litterMix=.289+.706*needles;
  float duffMix=.276+.694*age;
  float fineMix=fine*(.341+.54*age);
  vec2 stepCoord=(flatPosition-footprintSpace.xy)*footprintSpace.z;
  float marked=1.-smoothstep(.338,.477,max(abs(stepCoord.x),abs(stepCoord.y)));
  vec2 printUV=stepCoord+.5+(grains.aa+grains.rb-1.)*.023*footprintSpace.z;
  vec3 imprint=vec3(.0);
  float residue=0.;
  float trackShade=1.;
  float close=reliefDetail*(1.-smoothstep(3.,11.,dst));
  vec3 eyeRay=lateral(worldN,(cameraPosition-vGround)/max(.001,dst));
  vec2 tc=flatPosition+vec2(vein.b,vein.a)*.193;
  if(marked>.0){
    float depth=.047*close*marked*smoothstep(-.19,.142,level);
    if(depth>.0001){
      vec2 ray=eyeRay.xz*(depth*footprintSpace.z);
      float trench=trackHeight(printUV,ray);
      printUV+=ray*trench;
      tc+=eyeRay.xz*depth*trench;
      if(trench<-.021&&dot(worldN,sunDirection)>.062){
        vec2 light=lateral(worldN,sunDirection).xz*(depth*footprintSpace.z);
        trackShade=mix(1.,stepShadow(printUV,light,trench),close*marked);
      }
    }
    vec4 stamp=textureLod(footprintMap,printUV,.0)*marked;
    imprint=stamp.rgb;
    residue=stamp.a;
  }

  // Calculate the expected contribution before tracing. Deeply buried
  // layers and distant terrain use a single filtered texture lookup.
  vec3 travel=eyeRay*close*(1.-.77*imprint.x);
  float broad=(1.-rock)*(1.-wood*fringe);
  float bare=broad*(1.-packedShare);
  float forest=(1.-rock)*wood*fringe;
  float greenWeight=forest*green;
  float soilWeight=forest*(1.-green);
  float stepped=dot(imprint,vec3(1.));
  SoilSample silt=sampleSoil(tc*.38,0.,travel.xz*(.018*.38),max(stepped*.001,bare*(1.-stones)*(1.-sandMix)));
  SoilSample gravelBed=sampleSoil(tc*.41,1.,travel.xz*(.038*.41),bare*stones);
  SoilSample sand=sampleSoil(tc*.322,5.,travel.xz*(.016*.322),max(imprint.y*.001,bare*(1.-stones)*sandMix));
  SoilSample litter=sampleSoil(tc*.444,2.,travel.xz*(.027*.444),soilWeight*litterMix);
  SoilSample moss=sampleSoil(tc*.251,3.,travel.xz*(.032*.251),greenWeight*(1.-fineMix)*(1.-duffMix));
  SoilSample packedBed=sampleSoil(tc*.289,6.,travel.xz*(.021*.289),broad*packedShare+soilWeight*(1.-litterMix));
  const mat2 rotation=mat2(.173,.238,-.238,.173);
  SoilSample duff=sampleSoil(rotation*tc,7.,rotation*travel.xz*.024,greenWeight*(1.-fineMix)*duffMix);
  duff.grad=transpose(rotation)*duff.grad/.2942;
  SoilSample cushion=sampleSoil(tc*.093,8.,travel.xz*(.041*.093),greenWeight*fineMix);
  bool lateralX=abs(worldN.x)>abs(worldN.z);
  bool upright=worldN.y<.862;
  vec2 cliffFace=lateralX?vGround.zy:vGround.xy;
  vec2 cliff=upright?cliffFace*vec2(1.,-1.):flatPosition;
  vec2 ledge=upright?(lateralX?travel.zy:travel.xy)*vec2(1.,-1.):travel.xz;
  SoilSample granite=sampleSoil(cliff*.109+vec2(.11*vein.g),4.,ledge*(.061*.109),max(rock,vField.w));
  // Break regular material repetition on open slopes using a second scale.
  vec2 strata=cliff*.031+vec2(vGround.y*.011,0.);
  vec2 dx=dFdx(strata),dy=dFdy(strata);
  if(max(rock,vField.w)>0.){
    vec3 outcrop=textureGrad(earth,vec3(strata,4.),dx,dy).rgb;
    granite.col=mix(granite.col,outcrop,.38)*vec3(.474,.6,.718);
    granite.col*=1.+.424*variation;
  }
  sand.col*=vec3(1.31,1.176,.982);
  silt.col*=vec3(1.026,.918,.81);
  gravelBed.col*=vec3(.783,.784,.737);
  litter.col*=vec3(1.26,1.459,1.281);
  moss.col*=vec3(.896,1.221,.812);
  packedBed.col*=vec3(.789,.719,.619);
  duff.col*=vec3(.312,.501,.239);
  cushion.col*=vec3(.693,.928,.916);
  cushion.grad*=1.24;
  SoilSample soil=combine(silt,sand,sandMix);
  soil=combine(soil,gravelBed,stones);
  soil=combine(soil,packedBed,packedShare);
  SoilSample floorMat=combine(moss,duff,duffMix);
  floorMat=combine(floorMat,cushion,fineMix);
  SoilSample mulch=combine(packedBed,litter,litterMix);
  SoilSample bed=combine(mulch,floorMat,green);
  soil=combine(soil,bed,wood*fringe);
  soil=combine(soil,granite,rock);
  vec3 natural=soil.col*(.924+variation*.764+(.115*tuft.a+.119*grains.a));
  float scuff=smoothstep(.52,.741,tuft.a+.195*(grains.a-.47))*.34*tracks;
  float shade=(.416+.584*exposure.r)*(.731+.269*exposure.g);
  natural*=mix(1.,.51,wet*.83+.17*moistureBand);
  natural*=1.+(.491+.244*stones)*soil.elevation*(1.-smoothstep(8.,31.,dst));
  float sediment=(tuft.a-.5)*.854+.47*(grains.a-.5)+.23*(grains.b-.5);
  natural*=1.+sediment*(.46+.931*levee)*(1.-rock);
  natural*=mix(vec3(1.),vec3(.794,.813,.621),levee*green*sorted);
  // Exposed dust, rusty mineral stains and wet pockets at trail scale.
  float stain=smoothstep(.393,.711,grains.g+.417*braid+.39*(vein.w-.52));
  vec3 ochre=mix(vec3(.598,.461,.339),vec3(1.171,1.072,.917),stain);
  natural*=mix(vec3(1.),ochre,tracks*(1.-rock)*fringe*.934);
  natural*=1.-scuff*.76;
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
    float sprayZone=1.-smoothstep(8.,34.,distance(vGround.xz,vec2(-209.,7.)));
    vec3 rivulet=texture2D(worldNoise,cliff*vec2(.31,.022)+.019*fold.yz).gba;
    vec3 crust=texture2D(worldNoise,cliff*vec2(.078,.136)+.013*flake.yz).gab;
    float joint=1.-smoothstep(.31,.821,vField.z);
    float streak=smoothstep(.417,.797,rivulet.z+.171*(rivulet.x-.5)+.37*(fold.x-.5));
    float exposure=.391+.413*sprayZone+.198*seep;
    wet=clamp(max(wet,sprayZone*.43)+.561*seep+streak*.624*exposure,0.,1.);
    mineral*=1.-streak*(.175+.338*sprayZone);
    mineral+=vec3(.087,.054,.023)*smoothstep(.478,.734,crust.r+.463*(fold.y-.5))*
      (1.-.763*sprayZone)*(.614+.67*flake.y);
    float growth=smoothstep(.476,.831,fold.x+.253*(flake.y-.5)+.57*max(.0,worldN.y));
    float cushion=smoothstep(.337,.853,.42*crust.r+.32*crust.g+.26*flake.y+.315*joint+.281*sprayZone-.207);
    vec3 moss=mix(vec3(.021,.038,.009),vec3(.139,.201,.039),crust.g)*(.431+.873*flake.y);
    mineral=mix(mineral,moss,clamp(growth*.49+cushion*.837,0.,.94));
    float grain=smoothstep(.536,.766,crust.b+.246*(flake.z-.5)+.137*joint);
    float lichen=grain*smoothstep(.513,.778,crust.r+.24*(fold.y-.5));
    mineral=mix(mineral,vec3(.169,.192,.119)*(.78+.69*flake.z),lichen*.81);
    diffuseColor.rgb=mineral*vField.w*(.204+.81*vField.z)*(1.-wet*.51);
    soil.grad=granite.grad+vec2(fold.z-.5,.557*flake.x-.28)*.422;
    soil.friction=clamp(.467+.392*flake.z+.119*cushion-.358*streak*sprayZone,.144,.94);
  }
  float gleam=smoothstep(.448,.863,tuft.g+.33*grains.a+.112*(vein.a-.5))*moistureBand;
  float slick=wet*wet*(.359+.554*gleam)*(1.-.421*stones);
  vec2 mudN=soil.grad*(1.027+rock*.269+.281*stones)*(1.-slick*.431);
  mudN*=1.-.556*smoothstep(22.,76.,dst);
  ${rockFace}
  vec2 rimSlope=vec2(.0);
  if(marked>.0){
    if(stepped>.001){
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
  float retainedHeight=.106*soil.elevation*(1.-smoothstep(7.,19.,dst));
  float pool=smoothstep(.641,.691,depression+.096*moistureBand+.084*tracks-.164*imprint.y-retainedHeight-.077*stones);
  float retained=smoothstep(.36,.943,moisture.x+.29*moistureBand);
  float skinOfWater=runoff*retained*max(mud*pool,.982*smoothstep(.21,.89,imprint.x));
  skinOfWater*=smoothstep(-.046,.044,level)*(1.-smoothstep(27.,53.,dst));
  diffuseColor.rgb*=1.-.411*skinOfWater;
  if(residue>.001){
    residue*=smoothstep(-.014,.055,level)*(1.-vField.w)*(1.-smoothstep(15.,26.,dst));
    float deposit=smoothstep(.058,.61,residue+.105*(grains.g-.5));
    vec3 dried=vec3(.047,.013,.007);
    vec3 fresh=vec3(.144+.057*focusSense,.009,.006);
    vec3 stain=mix(dried,fresh,smoothstep(.17,.79,residue))*(.56+.83*grains.b);
    diffuseColor.rgb=mix(diffuseColor.rgb,stain,deposit*.96);
  }
`
const micro=`
  vec3 axis=normalize(abs(worldN.x)<.995?cross(worldN,vec3(0.,0.,1.)):cross(worldN,vec3(0.,1.,0.)));
  vec3 tangentB=normalize(cross(axis,worldN));
  if(upright){
    vec3 u=lateralX?vec3(.0,.0,1.):vec3(1.,.0,.0);
    axis=normalize(u-worldN*dot(u,worldN));
    tangentB=normalize(cross(axis,worldN));
    if(tangentB.y>.0)tangentB=-tangentB;
  }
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
  roughnessFactor=mix(roughnessFactor,.258+.134*grains.b,smoothstep(.011,.85,residue));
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

type Tile={x:number;z:number;mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;steps:number;distance:number;level:number}
const indexCache=new Map<number,Uint16Array>()

function patch(n:number,bed:Patch){
  const pos=new T.BufferAttribute(bed.pos,3)
  const normal=new T.BufferAttribute(bed.normal,3)
  const data=new T.BufferAttribute(bed.data,4)
  const l=n+1,rows=l*l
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
    index=new Uint16Array(indices)
    indexCache.set(n,index)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',pos)
  g.setAttribute('normal',normal)
  g.setAttribute('bed',data)
  // Share the CPU storage. Each GPU binding must survive the disposal of
  // an unrelated neighbour that happens to have the same subdivision.
  g.setIndex(new T.BufferAttribute(index,1))
  linkParent(g,bed.parent)
  g.computeBoundingSphere()
  return g
}

export class Soil {
  gardens:RockPlant[]=[]
  shoreline=new Shoreline()
  morph=new TerrainMorph()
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
  private stream=new TerrainStream()
  mountainMap={value:null as T.DataTexture|null}
  constructor(scene:T.Scene,sky:Sky,habitat:Habitat){
    const material=this.terrain=new T.MeshStandardMaterial({roughness:.78})
    this.shelter=canopyMap(habitat)
    const ring=this.ring=new T.Group()
    ring.name='Watershed'
    scene.add(ring)
    const basalt=columns(habitat,material,this.gardens)
    linkParent(basalt.geometry,null)
    ring.add(basalt)
    const mountainMap=this.mountainMap
    const slopes=new T.ImageBitmapLoader().setOptions({
      imageOrientation:'none',colorSpaceConversion:'none',premultiplyAlpha:'none'
    }).loadAsync('/valley/divide.webp')
    const maps=Promise.all([terrainMaps(),slopes]).then(([[earth,relief],bitmap])=>{
      const tributaries=new T.Texture(bitmap)
      tributaries.name='Upland drainage and slope'
      tributaries.flipY=false
      tributaries.anisotropy=4
      tributaries.needsUpdate=true
      material.customProgramCacheKey=()=> 'bank'
      material.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,sky.params,this.prints.uniforms,this.contacts.uniforms,
          {earth:{value:earth},mountainMap,relief:{value:relief},shelter:{value:this.shelter},tributaries:{value:tributaries}})
        // On the sunlit bank the receiver plane filter already corrects
        // for slope. A large normal offset would detach reeds from sand.
        shader.vertexShader='attribute vec4 bed;\n'+varying+hillLight+shader.vertexShader
          .replace('#include <shadowmap_vertex>',T.ShaderChunk.shadowmap_vertex
            .replace('shadowWorldNormal * directionalLightShadows','shadowWorldNormal * .21 * directionalLightShadows'))
        this.morph.surface(shader)
        shader.fragmentShader=textures+fadeShadows(shader.fragmentShader,'vGround')
          .replace('#include <color_fragment>','#include <color_fragment>\n'+paint)
          .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+finish)
          .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+micro)
          .replace('#include <aomap_fragment>',`
            #include <aomap_fragment>
            float slopeShade=.103+.897*vRidge.r;
            float skyOpening=.286+.714*vRidge.g;
            reflectedLight.indirectDiffuse*=skyOpening;
            reflectedLight.indirectSpecular*=skyOpening;
            reflectedLight.directSpecular*=slopeShade;
            reflectedLight.directDiffuse*=trackShade*slopeShade;
            reflectedLight.directSpecular*=mix(trackShade,1.,skinOfWater);
          `)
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
    const tiles=this.stream.open().then(({tiles:sections,heights})=>{
      const map=mountainMap.value=new T.DataTexture(heights,catchment.width,catchment.height,T.RGBAFormat)
      map.magFilter=map.minFilter=T.LinearFilter
      map.needsUpdate=true
      for(const {x,z,steps,distance,bed} of sections){
        const mesh=new T.Mesh(patch(steps,bed),material)
        mesh.receiveShadow=Number.isFinite(distance)
        if(mesh.receiveShadow){
          this.shoreline.set(x,z,steps,bed)
          mesh.customDepthMaterial=this.morph.depth
        }
        mesh.castShadow=distance<102
        ring.add(mesh)
        if(mesh.receiveShadow)this.tiles.push({x,z,mesh,steps,distance,level:steps})
      }
    })
    this.ready=Promise.all([maps,tiles,this.contacts.tidelands()]).then(()=>{})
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
        const d=tile.distance=tileDistance(tile.x,tile.z,p.x,p.z)
        const last=tile.steps
        tile.mesh.castShadow=sq(tile.x+size*.5-p.x)+sq(tile.z+size*.5-p.z)<sq(174)
        tile.level=subdivisions(d,last)
        if(tile.level!==last)this.pending.push(tile)
      }
      this.stream.anticipate(this.tiles)
      this.pending.sort((a,b)=>b.distance-a.distance)
    }
    for(let i=0;i<3;i++){
      const item=this.pending.pop()
      if(!item)break
      const old=item.mesh.geometry
      item.steps=item.level
      const bed=this.stream.take(item)
      this.shoreline.set(item.x,item.z,item.steps,bed)
      item.mesh.geometry=patch(item.steps,bed)
      old.dispose()
      if(item.steps>=48)break
    }
  }
}
