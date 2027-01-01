import { weatheredStone } from './granite.ts'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { hash, noise, random, smooth, TAU } from '../math.ts'
import { ground, riverZ, steepness, waterLevel } from '../terrain.ts'
import { cover, Grid, type Habitat, type Obstacle } from '../sim/habitat.ts'
import { terrainMaps, trail } from './soil.ts'
import { Batches } from './instances.ts'
import {cluster,type Patch,type Views} from './visibility.ts'
import { loadMap } from './leaves.ts'
import { V } from './botany.ts'
import { fadeShadows } from './lighting.ts'
import { type Sky, skyParams } from './sky.ts'
import { logShape } from '../sim/timber.ts'
import { seatStone, talus } from './scree.ts'
import { shingle } from './deposits.ts'

const space=`
  varying vec3 vTimber;
  varying vec3 stoneUp;
  varying float vLichen;
`
async function surface(sky:Sky){
  const [col,nrm,fibres,[rock,relief]]=await Promise.all([loadMap('stones.webp'),loadMap('stone-n.webp',false),
    loadMap('bark-n.webp',false,true),terrainMaps()])
  const material=new T.MeshStandardMaterial({map:col,normalMap:nrm,roughness:.868,side:T.DoubleSide})
  material.normalScale.set(.714,.714)
  material.customProgramCacheKey=()=> 'wrack'
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,sky.params,{stratum:{value:rock},fracture:{value:relief},fibres:{value:fibres}})
    shader.vertexShader=space+shader.vertexShader
      .replace('#include <project_vertex>',`
        #include <project_vertex>
        vTimber=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
        stoneUp=inverseTransformDirection(transformedNormal,viewMatrix);
        vLichen=1.-smoothstep(.0,.751,position.y);
      `)
    shader.fragmentShader=space+skyParams+weatheredStone+'uniform sampler2D fibres; uniform highp sampler3D densityVolume;\n'+fadeShadows(shader.fragmentShader,'vTimber')
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 st=(vTimber.xz+vTimber.y*vec2(.694,.904))*.031;
        vec4 n=texture2D(worldNoise,st);
        vec4 fleck=texture2D(worldNoise,st*3.548);
        float h=vTimber.y-(vTimber.x< -213.?29.:.0)-moisture.z*(1.-smoothstep(125.,244.,vTimber.x));
        float splash=1.-smoothstep(-.02,.446,h+.161*n.y);
        float damp=clamp(splash+moisture.x*.39,0.,1.);
        float green=smoothstep(.386,.76,n.y+.474*(n.w-.52)+.18*(fleck.z-.46))*(.36+.63*vLichen);
        vec3 base=diffuseColor.rgb;
        vec3 up=normalize(stoneUp);
        float d=distance(cameraPosition,vTimber);
        vec3 local=vTimber*.427+vec3(.017*fleck.y);
        vec3 dx=dFdx(local),dy=dFdy(local);
        vec2 gritUv=vec2(dot(local,vec3(3.43,-.86,1.67)),dot(local,vec3(-1.23,3.98,2.13)));
        vec2 dgx=dFdx(gritUv),dgy=dFdy(gritUv);
        float zoom=1.-smoothstep(6.,22.,d);
        float friction=0.;
        vec3 fine=vec3(.0);
        vec2 fibre=vec2(.0);
        bool mineral=vMapUv.x<.33333&&(vMapUv.y<.33333||vMapUv.y>.66667);
        if(mineral){
          // Weathered basalt is cooler than the iron staining on the
          // sunward face. Use the scan's colour and its local contrast.
          vec3 sediment=base*vec3(.642,.829,.942);
          float mica=smoothstep(.376,.742,fleck.z+.38*(n.g-.5)+.19*(n.a-.5));
          float occlusion=1.;
          float lichens=.0;
          float tuft=1.;
          float growth=.129*up.y+.185*vLichen;
          green=.324*n.y+.46*n.w+.176*fleck.z+.117*fleck.a+growth;
          // The same noise volume used for the cloud deck gives moss
          // an unbroken pattern on both vertical and horizontal faces.
          vec4 pad=texture(densityVolume,vTimber*.171);
          float rise=.226*up.y-.054*up.x+.061*up.z;
          float veil=.35*pad.x+.319*pad.g+.144*pad.b+.158*n.g+rise+.132*vLichen;
          green=mix(green,veil,.77);
          if(zoom>.001){
            vec2 grain;
            vec3 ray=lateral(up,(cameraPosition-vTimber)/max(.001,d));
            ray*=.0166*(1.-smoothstep(2.4,6.8,d));
            vec3 stone=splitRock(local,dx,dy,up,ray,fine,grain);
            float light=dot(stone,vec3(.26,.64,.1));
            // Fine flaking rides over the primary joints. A warmer trace
            // of dry quartz and pale lichens follows the protruding lips.
            vec4 flecks=textureGrad(fracture,vec3(gritUv,4.),dgx,dgy);
            float edge=grain.y+.431*(flecks.a-.5);
            occlusion=mix(1.,.563+.738*smoothstep(.02,.735,edge),zoom);
            float fissure=1.-smoothstep(.061,.34,edge);
            vec3 fresh=stone*mix(vec3(.389,.555,.666),vec3(.616,.786,.838),mica);
            fresh*=.716+1.79*light+.381*(flecks.a-.5);
            sediment=mix(sediment,fresh,.72*zoom);
            occlusion*=1.-.36*zoom*fissure;
            vec4 mat=textureGrad(densityVolume,vTimber*1.336,dx*3.13,dy*3.13);
            // The close moss layer inherits metre-scale cracks but carries
            // a separate coarse fibre bed and measured micro-normal.
            vec4 matN=textureGrad(fracture,vec3(gritUv*.316,8.),dgx*.316,dgy*.316);
            vec3 moss=textureGrad(stratum,vec3(gritUv*.316,8.),dgx*.316,dgy*.316).rgb;
            float age=(moss.g-moss.b)*7.28;
            growth=.432*mat.b+.232*mat.g+.241*mat.a-.432;
            green+=zoom*(.184*(.513-edge)+growth+.468*(flecks.a-.5)+.46*(age-.39)+.159*(matN.a-.5));
            tuft=mix(1.,clamp(6.7*moss.g+matN.a*.45,.174,1.53),zoom);
            float spot=mat.b+.541*mat.g+.234*flecks.x;
            lichens=smoothstep(1.191,1.3,spot)*smoothstep(.42,.657,pad.b)*zoom;
            vec2 tiny=((flecks.xy-.5)+.81*(matN.xy-.5)*smoothstep(.68,.847,green))*vec2(.993,-.993);
            vec3 slope=vec3(.93,-.23,.452)*tiny.x+vec3(-.263,.846,.453)*tiny.y;
            fine=(fine*1.181+slope-up*dot(up,slope))*zoom;
            friction=zoom*(grain.x-.761)*.581;
          }
          // Repeated flooding washes the moss from exposed rock. A narrow
          // oxidised stain remains above the waterline on the dry side.
          float highWater=h+.138*(fleck.r-.5)+.192*(n.g-.5);
          float exposed=smoothstep(.016,.413,highWater);
          float line=1.-smoothstep(.013,.119,abs(highWater-.181));
          sediment*=mix(vec3(1.),vec3(.897,.679,.498),line*.794);
          sediment=mix(sediment,vec3(.249,.262,.194),lichens*.48*exposed);
          green=smoothstep(.762,.917,green)*exposed;
          vec3 coat=mix(vec3(.011,.026,.004),vec3(.091,.118,.023),.684*pad.g+.316*mica);
          coat*=tuft*(.746+.451*fleck.y+.963*growth);
          friction+=green*.12;
          base=mix(sediment,coat,green*.811)*occlusion;
        }else{
          if(zoom>.001){
            vec3 bark=texture2D(fibres,vMapUv*vec2(16.13,13.4)).xyz;
            fibre=zoom*(bark.xy-.5)*.636;
            base*=1.+zoom*(bark.z-.704)*1.311;
            friction=zoom*(bark.z-.704)*.486;
          }
          vec3 coat=base*vec3(.474,.914,.282)+vec3(.014,.019,.004)*(.142+fleck.y);
          base=mix(base,coat,green*.887);
        }
        diffuseColor.rgb=base*(.847+.327*n.w)*(1.-.427*damp);
      `)
      .replace('#include <roughnessmap_fragment>',`
        vec3 facet=texture2D(normalMap,vNormalMapUv).rgb;
        float roughnessFactor=clamp(.263+.638*facet.b+friction-.379*damp,.183,.97);
      `)
      .replace('#include <normal_fragment_maps>',`
        vec2 flank=(facet.xy*2.-1.)*normalScale+fibre;
        vec3 stone=vec3(flank,sqrt(max(.002,1.-dot(flank,flank))));
        normal=normalize(tbn*stone+mat3(viewMatrix)*fine*faceDirection);
      `)
  }
  return material
}
type Form='stone'|'scarp'|'stump'|'root'|'tangle'|'pole'|'fallen'|'brush'|'slab'
type Item={
  x:number
  z:number
  form:Form
  matrix:T.Matrix4
  colour:T.Color
  group:Batches[]
  box:T.Box3
  scale:number
  far:number
}
const up=V(0,1,0),turn=new T.Quaternion(),align=new T.Quaternion(),n=V()
const dir=V(),size=V(),place=V()
const cells=11.5
const reach:Record<Form,number>={stone:164,scarp:378,stump:124,root:45,tangle:43,pole:129,fallen:136,brush:42,slab:26}
const capacity:Record<Form,number[]>={stone:[117,282,756],scarp:[156,412,2688],stump:[39,56,95],root:[41,69],tangle:[49,68],pole:[22,57,79],fallen:[33,73,118],brush:[93,175],slab:[117,257]}
const centre=V()
const tint=new T.Color()

export class Driftwood {
  ready:Promise<void>
  group=new T.Group()
  sets=new Map<string,Batches[]>()
  bounds=new Map<string,T.Box3>()
  tiles=new Map<number,Item[]>()
  props=new Grid<Item>(32)
  private patches:Patch<Item>[]=[]
  private revision=-1
  constructor(scene:T.Scene,sky:Sky,habitat:Habitat){
    scene.add(this.group)
    this.group.name='Talus, root fans and flood debris'
    this.ready=Promise.all([new GLTFLoader().loadAsync('/valley/driftwood.glb'),surface(sky)]).then(([geometry,mat])=>{
      for(const obj of geometry.scene.children){
        if(!(obj instanceof T.Mesh))continue
        const parts=obj.name.split('_')
        const id=parts.slice(0,2).join('_')
        const tier=Number(parts[2])
        const type=parts[0] as Form
        if(!this.sets.has(id)){
          this.sets.set(id,[])
          this.bounds.set(id,obj.geometry.boundingBox.clone())
        }
        const set=new Batches(this.group,obj.geometry,mat,capacity[type][tier])
        set.mesh.name=obj.name
        set.split(set,tier<2)
        this.sets.get(id)![tier]=set
      }
      for(const o of habitat.obstacles)this.feature(o)
      this.details()
      this.patches=cluster(this.props.buckets,(item,box)=>{
        // Keep the distance origin as well as an off-centre scanned face.
        box.copy(item.box).expandByPoint(centre.set(item.x,item.matrix.elements[13],item.z))
        return item.far
      })
    })
  }
  private plant(form:Form,id:number,x:number,z:number,y:number,angle:number,scaleX:number,scaleY:number,scaleZ:number,colour:T.Color,
    tilt:number,far=reach[form],keep?:Item[]){
    const key=form+'_'+id,group=this.sets.get(key)!
    const box=this.bounds.get(key)!
    box.getCenter(centre)
    box.getSize(size)
    const span=Math.max(scaleX,scaleY,scaleZ)
    size.set(scaleX/size.x,scaleY/size.y,scaleZ/size.z)
    place.set(x,y,z)
    turn.setFromAxisAngle(up,angle)
    if(tilt){
      const step=Math.max(.31,span*.317)
      n.set(ground(x-step,z)-ground(x+step,z),step*2,ground(x,z-step)-ground(x,z+step)).normalize()
      align.setFromUnitVectors(up,n)
      turn.premultiply(align.slerp(identity,1-tilt))
    }
    const transform=new T.Matrix4().compose(place,turn,size)
    // Keep the bottom of the photographically reconstructed surface sunk in
    // soil. A ledge is referenced to its face rather than its open back.
    transform.multiply(local.makeTranslation(-centre.x,-box.min.y,form==='scarp'?-box.max.z*.68:-centre.z))
    if(form==='stone'&&span>.31)seatStone(group[2].mesh.geometry,transform,scaleY)
    const volume=box.clone().applyMatrix4(transform).expandByScalar(.154*span)
    const entry={x,z,form,group,box:volume,matrix:transform,colour:colour.clone(),scale:span,far}
    if(keep)keep.push(entry)
    else this.props.add(entry)
  }
  private feature(o:Obstacle){
    const u=random(17*o.seed)
    const {x,z,y,yaw,r,height:h}=o
    if(o.basalt)return
    if(o.type==='boulder'){
      const pigment=.763+u()*.403
      if(o.outcrop){
        tint.setRGB(.516,.587,.623).multiplyScalar(pigment)
        this.plant('scarp',0,x,z,y-h*.352,yaw+(u()-.5)*.216,h*(1.281+u()*.681),h,h*(.667+.329*u()),tint,0)
      }else{
        const id=Math.floor(u()*6)
        const span=2*r
        const wall=smooth(.41,1.31,steepness(x,z,.81*r))
        const rise=Math.atan2(ground(x+r,z)-ground(x-r,z),ground(x,z+r)-ground(x,z-r))
        const px=x+Math.sin(rise)*wall*r*.447,pz=z+Math.cos(rise)*wall*r*.447
        tint.setRGB(.916,.968,.956).multiplyScalar(pigment*(1-wall*.26))
        this.plant('stone',id,px,pz,y-(.231+.266*wall)*h,yaw,span*(.886+.194*u()),h*1.231,span*(.911+u()*.212),tint,.411*(1-wall*.72),
          Math.min(196,67+r*62))
        if(r>.87&&u()<.47&&wall<.46){
          const a=x+r*Math.sin(yaw),b=z+r*Math.cos(yaw)
          const size=.47+.526*u()*r
          this.plant('stone',(id+2)%6,a,b,ground(a,b)-.176*size,yaw+.723,size,.547*size,.713*size,tint,.31,82)
        }
      }
    }else if(o.type==='stump'){
      tint.setRGB(.923,.831,.714)
      this.plant('stump',0,x,z,y-h*.284,yaw,r*3.282,h*1.284,r*3.58,tint,.51)
    }else if(o.type==='log'){
      const {full,length,width,height,base,tilt}=logShape(o,u())
      tint.setRGB(.971,.878,.811).multiplyScalar(.776+u()*.342)
      this.plant(full?'fallen':'pole',0,x,z,base,yaw-Math.PI*.5,length,height,width,tint,tilt)
    }else if(o.type!=='fernTree'&&r>.338){
      const scale=(2.97+u()*2.363)*r
      const n=o.type==='cypress'?3:1+Math.floor(u()*3)
      for(let j=0;j<n;j++){
        const heading=yaw+j*TAU/n+u()*.466
        const px=x+Math.sin(heading)*scale*.61,pz=z+Math.cos(heading)*scale*.61
        const type=u()>.55?'root':'tangle'
        const y0=ground(px,pz)
        if(Math.abs(y0-y)>r*1.773)continue
        tint.setRGB(.827,.917,.771)
        this.plant(type,0,px,pz,y0-scale*.022,heading-Math.PI*.5,scale,.122*scale,.556*scale,tint,1)
      }
    }
  }

  private details(){
    // The drift line includes small trunks stranded by the last flood.
    const u=random(7538)
    for(const [x,z,len,angle] of [[-8.13,3.8,3.27,-.32],[-6.93,2.87,2.06,1.08],
        [-11.8,-12.5,4.746,.533],[7.718,9.34,2.33,-.36],[9.1,-13.1,3.71,.32],
        [-4.6,9.8,2.513,1.01],[3.6,9.47,1.439,-.396]]){
      const size=len*(.074+.014*u())
      tint.setRGB(.86,.814,.71)
      this.plant('pole',0,x,z,ground(x,z)-size*.217,angle,len,size,size*.89,tint,.83,65)
    }
    for(const [x,z,r] of [[7.31,7.37,.427],[-7.55,7.17,.54],[-9.5,8.34,.86],
        [-9.89,-11.33,.68],[8.93,2.34,.496],[12.72,-9.6,.683],[4.94,15.87,.44],
        [2.83,10.36,.231],[-2.91,8.71,.167],[10.23,9.64,.531],[-15.17,5.48,1.51]]){
      for(let j=0;j<7;j++){
        const a=u()*TAU,d=j?r*(.636+u()*1.516):0
        const s=j===0?r:r*(.161+.471*u())
        const px=x+d*Math.sin(a),pz=z+d*Math.cos(a)
        tint.setRGB(.781,.869,.811).multiplyScalar(.78+.397*u())
        this.plant('stone',Math.floor(6*u()),px,pz,ground(px,pz)-.37*s,a,s*1.76,s*(.63+.52*u()),s*2.39,tint,.37,94)
      }
    }
  }

  private bank(ix:number,iz:number){
    const key=ix+iz*65021
    const saved=this.tiles.get(key)
    if(saved)return saved
    const u=random(key*16+5636)
    const list:Item[]=[]
    for(let i=0;i<136;i++){
      const x=(ix+u())*cells,z=(iz+u())*cells
      const y=ground(x,z)
      const depth=y-waterLevel(x),v=u()
      if(depth< -1.02||depth>51)continue
      const wet=1-smooth(.16,1.16,depth)
      const fog=cover(x,z),path=trail(x,z)
      const patch=noise(x*.274,z*.277,52)
      const nearby=Math.abs(z-riverZ(x))<22
      const wrack=nearby&&depth>.118&&depth<.7
      if(u()>.148+.396*wet+.281*fog-.326*path+.518*patch+(wrack?.116:0))continue
      const angle=Math.PI*2*u()
      const pigment=.629+.617*u()
      if(v<.21&&depth>.024){
        const id=Math.floor(u()*3)
        const len=.21+u()**2*(wrack?1.13:.77)
        tint.setRGB(.857,.776,.716).multiplyScalar(pigment)
        this.plant('brush',id,x,z,y-.053*len,wrack?.954+(u()-.5)*1.12:angle,len*.147,len*.143,len,tint,.931,24+len*14,list)
      }else if(v<.571&&depth>.044){
        const id=Math.floor(u()*4)
        const length=.074+u()**1.473*.464
        tint.setRGB(.886,.74,.56).multiplyScalar(pigment)
        this.plant('slab',id,x,z,y-.066*length,angle,length*.411,length*.147,length,tint,1,16+length*19,list)
      }else{
        const radius=.024+.175*u()**2
        for(let j=0;j<(wet>.27?4:2);j++){
          const a=u()*TAU,r=(j?.183+.466*u():1)*radius
          const px=j?x+Math.sin(a)*r*3.25:x,pz=j?z+Math.cos(a)*r*3.32:z
          const light=hash(j,i)*.41+.744
          tint.setRGB(.937,.83,.742).multiplyScalar(pigment*light)
          this.plant('stone',Math.floor(u()*6),px,pz,ground(px,pz)-r*.257,a,2*r,r*(.541+.811*u()),1.572*r,tint,.718,17+r*56,list)
        }
      }
    }
    // Generate the loose stones with their parent tile. They share the
    // pebble batches and sit well below the height of a solid obstacle.
    this.props.near((ix+.5)*cells,(iz+.5)*cells,cells*.708,item=>{
      if(Math.floor(item.x/cells)!==ix||Math.floor(item.z/cells)!==iz)return
      talus(item,(x,y,z,length,width,rise,angle,id,albedo)=>{
        tint.setRGB(.783,.893,.904).multiplyScalar(albedo)
        this.plant('stone',id,x,z,y,angle,length,rise,width,tint,.808,13+Math.min(15,length*21),list)
      })
    })
    shingle(ix,iz,cells,(x,y,z,r,angle,hue,id)=>{
      // Flood-polished basalt, pale quartz and ochre fragments lie flat.
      const rise=r*(.52+.43*hash(x*311,z*177))
      tint.setRGB(.582+.627*hue,.681+.416*hue,.741+.188*hue)
        .multiplyScalar(.658+.61*hash(x*379,z*621))
      this.plant('stone',id,x,z,y-rise*.386,angle,r*2,rise,r*1.526,tint,.93,9+r*62,list)
    })
    if(this.tiles.size>74)this.tiles.delete(this.tiles.keys().next().value!)
    this.tiles.set(key,list)
    return list
  }
  update(c:T.PerspectiveCamera,views:Views){
    if(views.generation===this.revision)return
    this.revision=views.generation
    const p=c.position
    for(const group of this.sets.values())for(const batch of group)batch.begin()
    const draw=(entry:Item)=>{
      const {x,z,scale,far,group,form,colour,matrix}=entry
      dir.set(x,matrix.elements[13],z).sub(p)
      const d2=dir.lengthSq()
      if(d2>far*far)return
      const d=Math.sqrt(d2)
      const high=Math.min(49,4.83+scale*8.15)
      const mid=Math.min(124,12.41+scale*24)
      let tier=d<high?0:d<mid?1:2
      if(form==='stone'&&scale<.62)tier=d<scale*15?1:2
      else if(form==='stone'&&far<=28)tier=d<4.2*scale?0:d<12*scale?1:2
      if(form==='scarp'&&d>21)tier=d<63?1:2
      tier=Math.min(group.length-1,tier)
      const batch=group[tier]
      const mask=views.mask(entry.box,true,tier<2)
      batch.select(mask,matrix,colour)
    }
    for(const patch of this.patches)patch.visit(views,p,draw)
    if(p.y<94){
      const x=Math.floor(p.x/cells),z=Math.floor(p.z/cells)
      for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
        if(i*i+j*j>11)continue
        for(const entry of this.bank(x+i,z+j))draw(entry)
      }
    }
    for(const group of this.sets.values())for(const batch of group)batch.end()
  }
}
const identity=new T.Quaternion(),local=new T.Matrix4()
