import * as T from 'three'
import { footprint } from './penumbra.ts'
import { smooth } from '../math.ts'
import { fadeShadows } from './lighting.ts'
import { skyParams, type Sky } from './sky.ts'
import { probe, dielectric } from './radiance.ts'
import type { Rig } from './pose.ts'
import type { Prints } from './prints.ts'
import type { World } from '../sim/world.ts'

// A complementary screen door changes only the fragments where the
// representations differ. Both representations see the same phase at
// a pixel, so overlapping needles neither double up nor leave pinholes.
const coverage=`
  #ifndef GROUND_LAYER
    flat in vec2 crownBlend;
  #endif
  void crownCoverage(){
    #ifndef GROUND_LAYER
      if(crownBlend.x>=.0){
        float order=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
        if((order<crownBlend.x)!=(crownBlend.y<.0))discard;
      }
    #endif
  }
`

// Colour and shadows share a world-space bend. Stiff stems move slowly while
// free ends flutter in gusts. Low shoots part under bodies and planted feet.
const wind=skyParams+`
  attribute vec2 flex;
  #ifndef GROUND_LAYER
    attribute vec3 treeBand;
    flat out vec2 crownBlend;
  #endif
  #if defined(SURFACE_MOTION) && defined(CUTTINGS)
    attribute mat4 oldStem;
  #endif
  uniform vec4 eyeGuard;
  uniform vec4 aimGuard;
  uniform vec4 shoulderGuard;
  uniform vec4 movers[5];
  uniform int browsers;
  uniform vec4 neck[18];
  uniform vec3 footprintSpace;
  uniform sampler2D footprintMap;
  vec3 bendPlant(vec3 local){
    mat4 plant=modelMatrix;
    #ifdef USE_INSTANCING
      plant*=instanceMatrix;
    #endif
    #ifndef GROUND_LAYER
      float edge=treeBand.y;
      crownBlend=vec2(-1.,edge);
      if(edge!=.0){
        vec3 centre=plant[3].xyz+vec3(.0,treeBand.x+.063,.0);
        float d=distance(eyeGuard.xyz,centre);
        crownBlend.x=clamp(.5+(d-abs(edge))*.5*treeBand.z,.0,1.);
      }
    #endif
    mat3 basis=mat3(plant);
    vec3 scale2=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
    vec3 world=(plant*vec4(local,1.)).xyz;
    float t=airClock.x;
    vec2 breeze=windFlux.xy;
    float speed=.69*windFlux.z;
    vec2 uv=world.xz*.0117-windTravel*.0087+world.y*.002;
    vec3 pulse=textureLod(worldNoise,uv,1.3).gab;
    float sway=(.537+pulse.x*1.17+.24*sin(t*1.68+world.y*.18))*speed;
    vec3 motion=vec3(breeze.x,0.,breeze.y)*flex.x*sway;
    #ifdef SURFACE_MOTION
      // Linearise the two oscillators over this frame. Multiplying by
      // the instance scale below converts the bend into world metres.
      vec3 drift=vec3(breeze.x,0.,breeze.y)*flex.x*(.24*1.68*cos(t*1.68+world.y*.18));
    #endif
    if(flex.y>.0){
      float pitch=t*3.71+dot(world.xz,vec2(.21,.721))+world.y*.618;
      float flutter=.36*sin(pitch+3.1*pulse.y)+.41*sin(pitch*1.73)+.84*(pulse.z-.3);
      motion.xz+=breeze*flex.y*(.57+flutter)*speed;
      motion.y+=flex.y*flutter*speed*.89;
      #ifdef SURFACE_MOTION
        drift+=vec3(breeze.x,.89,breeze.y)*flex.y*3.71*
          (.36*cos(pitch+3.1*pulse.y)+.41*1.73*cos(pitch*1.73));
      #endif
    }
    #ifdef SURFACE_MOTION
      vPreviousShift=drift*(-deltaFrame*speed*sqrt(scale2.y));
      #ifdef CUTTINGS
        if(deltaFrame>0.)vPreviousShift+=(modelMatrix*oldStem*vec4(local,1.)).xyz-world;
      #endif
    #endif
    #ifdef GROUND_LAYER
      vec3 push=vec3(.0);
      float press=.0;
      for(int i=0;i<5;i++){
        vec4 m=movers[i];
        vec3 delta=world-m.xyz;
        float hit=1.-smoothstep(.0,m.w+.46,length(delta));
        push.xz+=delta.xz*hit/(.15+length(delta.xz));
        press=max(press,hit);
      }
      vec2 uvStep=(world.xz-footprintSpace.xy)*footprintSpace.z;
      float flattened=.0;
      if(max(abs(uvStep.x),abs(uvStep.y))<.485){
        // A fern can be crushed at its base even when its tips extend
        // past the footprint. Allow for the spread of the root ball.
        vec2 base=(plant[3].xz-footprintSpace.xy)*footprintSpace.z+.5;
        vec2 r=vec2(footprintSpace.z*min(.125,.184*sqrt(scale2.y)),.0);
        vec3 roots=textureLod(footprintMap,base,0.).rgb;
        vec3 a=max(textureLod(footprintMap,base+r.xy,0.).rgb,textureLod(footprintMap,base-r.xy,0.).rgb);
        vec3 b=max(textureLod(footprintMap,base+r.yx,0.).rgb,textureLod(footprintMap,base-r.yx,0.).rgb);
        vec3 trampled=max(textureLod(footprintMap,uvStep+.5,0.).rgb,max(roots,.852*max(a,b)));
        flattened=smoothstep(.103,.69,dot(trampled,vec3(.92,.51,.55)));
        press=max(press,flattened);
      }
      // A low camera parts individual shoots as it moves through a clump.
      // Bend the tips away from the sightline in the colour and shadow passes.
      vec3 lens=world-eyeGuard.xyz;
      float ahead=dot(lens,aimGuard.xyz);
      float view=length(lens-ahead*aimGuard.xyz);
      float part=(1.-smoothstep(.028,.296+.102*ahead,view))*
        smoothstep(-.27,.051,ahead)*(1.-smoothstep(.1,aimGuard.w,ahead));
      press=max(press,.921*part);
      push.xz+=.818*part*(lens.xz-ahead*aimGuard.xz)/(.15+view);
      // With the camera off a small animal's hip, the animal and the
      // centre of the frame are on two different sight lines.
      if(shoulderGuard.w>.01){
        float progress=dot(lens,shoulderGuard.xyz);
        vec3 side=lens-progress*shoulderGuard.xyz;
        float width=length(side);
        float uncover=(1.-smoothstep(.117,.535,width))*
          smoothstep(-.19,.224,progress)*(1.-smoothstep(.76,1.13,progress/shoulderGuard.w));
        push.xz+=.91*uncover*side.xz/(.12+width);
        press=max(press,uncover);
      }
      float stem=smoothstep(-.01,.63,local.y);
      motion+=stem*.458*push;
      motion.y-=max(stem*min(local.y*.82,.62)*press,max(.0,local.y)*.937*flattened);
      motion.xz+=flattened*max(.0,local.y)*vec2(.157,.261);
    #else
      // Test each shoot from the axis of its own tree towards the tip.
      // The heavy trunk and the hand-animated feeding bough stay fixed.
      // Wood, foliage and both shadow materials share this displacement.
      if(world.y>plant[3].y+3. && browsers>0){
        vec2 radial=world.xz-plant[3].xz;
        float reach=length(radial);
        float bend=.0;
        for(int i=0;i<3;i++){
          if(i>=browsers)break;
          vec3 joint=neck[i*6+2].xyz;
          vec3 delta=joint-world;
          if(dot(delta,delta)>63.||reach<.51)continue;
          float nearLens=1.-smoothstep(29.,41.,distance(eyeGuard.xyz,joint));
          vec2 dir=radial/reach;
          for(int k=0;k<6;k++){
            vec4 link=neck[i*6+k];
            vec2 off=link.xz-plant[3].xz;
            float along=dot(off,dir);
            float height=(link.y-world.y)*.67;
            float lateral=dot(off,vec2(dir.y,-dir.x));
            float separation=length(vec2(lateral,height));
            float r=link.w+.327;
            float limit=along-sqrt(max(.053,r*r-.881*separation*separation));
            float weight=smoothstep(.06,.594,along)*(1.-smoothstep(.894*r,r+.716,separation));
            float excess=reach-limit;
            float push=smoothstep(-.86,.48,excess)*(.782+.614*excess);
            bend=max(bend,push*weight*nearLens);
          }
        }
        if(bend>.0){
          bend=min(bend,min(1.876,reach-.51))*smoothstep(.33,1.37,reach);
          motion-=vec3(radial.x,.16*reach,radial.y)*(bend/(reach*sqrt(scale2.y)));
        }
      }
    #endif
    return local+(motion*sqrt(scale2.y)*basis)/max(vec3(.00001),scale2);
  }
`
const vary=`
  varying vec2 leafUV;
  varying vec3 colour;
  varying vec3 location;
  varying vec3 face;
  varying float tip;
`
const blades=wind+vary+`
  #include <common>
  #include <shadowmap_pars_vertex>
  void main(){
    vec3 moved=bendPlant(position);
    leafUV=uv;
    colour=color;
    #ifdef USE_INSTANCING_COLOR
      colour*=instanceColor;
    #endif
    vec3 n=normal;
    vec4 point=vec4(moved,1.);
    #ifdef USE_INSTANCING
      point=instanceMatrix*point;
      mat3 im=mat3(instanceMatrix);
      n/=vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2]));
      n=im*n;
    #endif
    vec4 worldPosition=modelMatrix*point;
    location=worldPosition.xyz;
    vec3 transformedNormal=normalize(normalMatrix*n);
    face=inverseTransformDirection(transformedNormal,viewMatrix);
    tip=flex.y;
    #include <shadowmap_vertex>
    gl_Position=projectionMatrix*viewMatrix*worldPosition;
  }
`
const chlorophyll=footprint+skyParams+vary+coverage+probe+dielectric+`
  #include <common>
  #include <packing>
  #include <shadowmap_pars_fragment>
  #define USE_NORMALMAP_TANGENTSPACE
  #include <normalmap_pars_fragment>
  uniform sampler2D spray;
  uniform sampler2D bladeFacets;
  uniform float sampleCount;
  uniform vec4 eyeGuard;
  uniform vec4 aimGuard;
  uniform vec4 shoulderGuard;
  float canopyLight(){
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      vec3 p=vDirectionalShadowCoord[0].xyz;
      vec2 border=min(p.xy,1.-p.xy);
      if(min(border.x,border.y)<0.||p.z<0.||p.z>1.)return beyondLight(location)*.719;
      p.z-=.000273;
      float delta=min(border.x,border.y);
      float distanceShadow=delta>.113?1.:beyondLight(location)*.719;
      return mix(distanceShadow,thinShadow(directionalShadowMap[0],p),smoothstep(.0,.113,delta));
    #else
      return .536;
    #endif
  }
  void main(){
    vec4 leaf=texture2D(spray,leafUV);
    vec2 ux=dFdx(leafUV),uy=dFdy(leafUV);
    vec3 n=normalize(face);
    mat3 tangentFrame=getTangentFrame(location,n,leafUV);
    vec3 v=cameraPosition-location;
    float dist=length(v);
    float cutoff=mix(.454,.286,smoothstep(12.,86.,dist));
    float width=clamp(.65*fwidth(leaf.a),.191,.386);
    if(leaf.a<max(.093,cutoff-width))discard;
    crownCoverage();
    // Keep an aperture through foliage crossing the lens.
    vec3 guard=location-eyeGuard.xyz;
    float along=dot(guard,aimGuard.xyz);
    float aperture=1.;
    if(along>-.1&&along<min(aimGuard.w,.49)){
      float separation=length(guard-along*aimGuard.xyz);
      float openPath=1.-smoothstep(.13,eyeGuard.w+.186*along,separation);
      openPath*=1.-smoothstep(.16,min(aimGuard.w,.474),along);
      aperture=1.-smoothstep(.296,.651,openPath);
      if(aperture<.046)discard;
    }
    if(shoulderGuard.w>.01){
      float progress=dot(guard,shoulderGuard.xyz);
      float width=length(guard-progress*shoulderGuard.xyz);
      float through=progress/shoulderGuard.w;
      // Preserve silhouettes behind the shoulder, and individual needles
      // along the frame edge. Hold the edge noise to the plant in motion.
      float radius=clamp(.238+.496*progress,.273,1.816);
      float projection=width/radius;
      float margin=texture2D(worldNoise,location.xz*.084+location.y*.042).b;
      #ifndef GROUND_LAYER
        projection*=1.24;
      #endif
      float clear=(1.-smoothstep(.41,.967,projection+margin*.126))*
        smoothstep(-.146,.135,progress)*(1.-smoothstep(.71,.99,through));
      aperture*=1.-smoothstep(.221,.893,clear);
      if(aperture<.046)discard;
    }
    float alpha=smoothstep(cutoff-width,cutoff+width,leaf.a)*aperture;
    // The mirror and lower-resolution tiers have a single coverage sample.
    // Treating the fringe as fully opaque makes reflected crowns look solid.
    if(sampleCount<1.5&&alpha<.429)discard;
    float remotely=smoothstep(12.,73.,dist);
    vec3 base=leaf.rgb/max(.471,mix(leaf.a*.763+.238,1.071,remotely));
    float grey=dot(base,vec3(.308,.591,.101));
    base=mix(base,vec3(grey),.229+.067*remotely)*vec3(.919,.948,1.087);
    base*=1.-.276*remotely;
    vec3 eye=v/max(.001,dist);
    float wet=moisture.x;
    float grain=1.-smoothstep(11.,33.,dist);
    float rough=.687;
    if(grain>.001){
      vec3 facets=textureGrad(bladeFacets,leafUV,ux,uy).rgb;
      vec2 slope=(facets.xy*2.-1.)*grain*.817;
      vec3 profile=vec3(slope,sqrt(max(.063,1.-dot(slope,slope))));
      n=normalize(tangentFrame*profile);
      rough=mix(rough,.293+.513*facets.b,grain);
    }
    float footprint=max(length(ux),length(uy))*2304.;
    rough=clamp(rough-.246*wet*grain+.132*smoothstep(1.,8.,footprint),.249,.927);
    vec3 nx=dFdx(n),ny=dFdy(n);
    float variance=min(.047,.096*(dot(nx,nx)+dot(ny,ny)));
    rough=sqrt(sqrt(rough*rough*rough*rough+variance));
    vec3 outward=gl_FrontFacing?n:-n;
    outward=normalize(outward+eye*max(.0,.052-dot(eye,outward)));
    float sun=canopyLight()*cloudSun(location);
    float top=clamp(.53+.47*outward.y,.0,1.);
    float d=dot(sunDirection,outward);
    float forward=pow(max(0.,dot(-eye,sunDirection)),3.1);
    float back=max(0.,-d);
    float bright=max(.0,d);
    vec3 diffuse=base*colour;
    vec3 transmission=vec3(1.16,1.12,.582)*(.101+.591*back+.594*forward);
    vec3 direct=(vec3(.106+.841*bright)+transmission*.697)*sunPower*sun*.31831;
    // Both sides of the leaf receive light. Opposite-side light passes
    // through the chlorophyll and is biased towards green and amber.
    vec4 sky=valleyLight(location);
    vec3 shade=indirectLight(bentSky(outward,sky));
    vec3 thin=mix(indirectUpper,indirectLower,top)+mix(zenith*.38,horizon*.214,top);
    vec3 ambient=shade*.82*skyTint(outward,sky)+thin*vec3(.318,.374,.219)*skyTint(-outward,sky);
    vec3 col=diffuse*(ambient+direct)*(1.-wet*.138);
    float f0=mix(.029,.022,wet);
    float lobe=directGGX(outward,eye,sunDirection,rough,f0);
    col+=sunPower*sun*min(.371,lobe)*(.47+min(.26,tip));
    if(grain>.001){
      vec3 r=reflect(-eye,outward);
      r=normalize(mix(r,outward,rough*rough*rough*rough));
      float f=surfaceFresnel(f0,dot(eye,outward));
      col+=radiance(r,rough)*skySpecular(r,sky,rough)*min(.32,f)*grain*(1.-rough*.841);
    }
    if(dist<8.71&&wet>.07){
      vec2 beadUV=leafUV*vec2(164.,229.);
      vec2 index=floor(beadUV);
      float seed=texture2D(worldNoise,(index+.5)/384.).r;
      vec2 droplet=(fract(beadUV)-vec2(.17+.62*seed,.23+.58*fract(seed*51.17)))*vec2(.917,1.06);
      float radius=(.041+.124*fract(seed*114.44))*wet;
      vec2 track=droplet/max(.0001,radius);
      float d2=dot(track,track);
      if(d2<1.&&seed>.834){
        float lens=pow(max(.0,1.-d2),.42);
        vec2 shift=track+vec2(.22,-.41);
        float glint=exp(-19.*dot(shift,shift));
        vec3 crystal=col*(1.17-.52*d2)+.18*zenith*skyTint(outward,sky)*lens;
        crystal+=(horizon*.54*skyTint(outward,sky)+sunPower*sun*.81)*glint;
        float span=max(length(ux*vec2(164.,229.)),length(uy*vec2(164.,229.)));
        float coverage=smoothstep(.22,1.22,radius/max(.0001,span));
        col=mix(col,crystal,coverage*wet*(1.-smoothstep(4.31,8.71,dist)));
      }
    }
    float water=location.y-(location.x< -213.?29.:.0)-moisture.z;
    col*=.626+.374*smoothstep(-.11,.217,water);
    #ifdef CAPTURE_SURFACES
      recordSurface(outward,rough,f0);
    #endif
    gl_FragColor=vec4(col,alpha);
  }
`
const woodVary=`
  varying vec3 barkWorld;
  varying vec3 barkUp;
  varying vec3 stem;
`

const maps=new Map<string,Promise<T.Texture>>()
export function loadMap(file:string,colour=true,repeat=false){
  // The scanned debris uses the top-left glTF UV origin baked in relief.mjs.
  // Bitmap decoding owns the flip. Changing Texture.flipY later has no
  // effect on an ImageBitmap and swaps the top and bottom material rows.
  const gltf=file==='stones.webp'||file==='stone-n.webp'
  if(!maps.has(file))maps.set(file,new T.ImageBitmapLoader().setOptions({
    imageOrientation:gltf?'none':'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'
  }).loadAsync('/valley/'+file).then(image=>{
    const t=new T.Texture(image)
    t.flipY=false
    if(colour)t.colorSpace=T.SRGBColorSpace
    if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping
    t.anisotropy=4
    t.needsUpdate=true
    return t
  }))
  return maps.get(file)!
}

export function prepareAtlas(){
  return Promise.all([loadMap('sprays.webp'),loadMap('bark.webp',true,true),loadMap('bark-n.webp',false,true),
    loadMap('stones.webp'),loadMap('stone-n.webp',false),loadMap('sprays-n.webp',false)])
}

const direction=new T.Vector3()
const cervical=['Neck1','Neck2','Neck3','Neck4','Neck5','Head']
const girth=[.925,.761,.58,.448,.422,.518]
export class Leaves {
  needles!:T.ShaderMaterial
  cuttings!:T.ShaderMaterial
  branch!:T.MeshStandardMaterial
  fronds!:T.ShaderMaterial
  wood=new T.MeshStandardMaterial({vertexColors:true,roughness:.846})
  woodShadow=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  shadow=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  groundShadow=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  ready:Promise<void>
  private neck=Array.from({length:18},()=>new T.Vector4())
  private browsers={value:0}
  private movers=Array.from({length:5},()=>new T.Vector4(0,-50,0,0))
  private eyeGuard=new T.Vector4()
  private aimGuard=new T.Vector4()
  private shoulderGuard=new T.Vector4()
  private uniforms:Record<string,T.IUniform>
  constructor(sky:Sky,prints:Prints){
    this.uniforms={...sky.params,...prints.uniforms,movers:{value:this.movers},
      eyeGuard:{value:this.eyeGuard},aimGuard:{value:this.aimGuard},shoulderGuard:{value:this.shoulderGuard},
      neck:{value:this.neck},browsers:this.browsers}
    this.ready=Promise.all([loadMap('sprays.webp'),loadMap('bark.webp',true,true),
      loadMap('bark-n.webp',false,true),loadMap('sprays-n.webp',false)]).then(([map,bark,bump,facets])=>{
      this.uniforms.bladeFacets={value:facets}
      this.needles=this.greens(map)
      this.cuttings=this.greens(map)
      this.cuttings.defines.CUTTINGS=1
      this.fronds=this.greens(map,true)
      this.wood.map=bark
      this.wood.normalMap=bump
      this.wood.normalScale.set(.79,.79)
      this.wood.customProgramCacheKey=()=> 'damp bark'
      this.wood.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,this.uniforms)
        shader.vertexShader=wind+woodVary+shader.vertexShader
          .replace('#include <begin_vertex>', 'vec3 transformed=bendPlant(position);')
          .replace('#include <project_vertex>',`
            #include <project_vertex>
            vec4 space=vec4(transformed,1.);
            #ifdef USE_INSTANCING
              space=instanceMatrix*space;
            #endif
            barkWorld=(modelMatrix*space).xyz;
            stem=position;
            barkUp=inverseTransformDirection(transformedNormal,viewMatrix);
          `)
        shader.fragmentShader=skyParams+coverage+woodVary+fadeShadows(shader.fragmentShader,'barkWorld')
          .replace('#include <color_fragment>',`
            #include <color_fragment>
            crownCoverage();
            vec2 uvWood=vec2(dot(barkWorld.xz,vec2(.097,.066)),barkWorld.y*.106);
            vec3 moss=texture2D(worldNoise,uvWood).gab;
            float age=clamp(.418-.073*stem.y+.201*max(.0,barkUp.y),0.,1.);
            float cover=smoothstep(.331,.686,moss.y+.37*(moss.x-.5)+.22*(moss.z-.5))*age;
            float bank=1.-smoothstep(.04,.724,barkWorld.y-moisture.z-(barkWorld.x< -213.?29.:0.)+.19*moss.g);
            float wet=clamp(bank+.39*moisture.x,0.,1.);
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.67,1.18,.56)+vec3(.039,.052,.017)*moss.x,cover);
            diffuseColor.rgb*=(1.-wet*.342)*(.794+.427*moss.x);
          `)
          .replace('#include <roughnessmap_fragment>',`
            vec3 woodRelief=texture2D(normalMap,vNormalMapUv).rgb;
            float roughnessFactor=clamp(.238+.793*woodRelief.b+.064*cover-.372*wet,.238,.986);
          `)
          .replace('#include <normal_fragment_maps>',`
            vec2 grain=(woodRelief.xy*2.-1.)*normalScale*(1.-.168*wet);
            normal=normalize(tbn*vec3(grain,sqrt(max(.012,1.-dot(grain,grain)))));
          `)
      }
      this.branch=this.wood.clone()
      this.branch.defines={...this.wood.defines,CUTTINGS:1}
      this.branch.onBeforeCompile=this.wood.onBeforeCompile
      this.branch.customProgramCacheKey=()=> 'flexing bark'
      for(const depth of [this.shadow,this.groundShadow,this.woodShadow]){
        depth.customProgramCacheKey=()=>depth===this.groundShadow?'ground wind':'trunk wind'
        depth.onBeforeCompile=shader=>{
          Object.assign(shader.uniforms,this.uniforms)
          const layer=depth===this.groundShadow?'#define GROUND_LAYER\n':''
          shader.vertexShader=layer+wind+shader.vertexShader
            .replace('#include <begin_vertex>', 'vec3 transformed=bendPlant(position);')
          shader.fragmentShader=layer+coverage+shader.fragmentShader
            .replace('#include <alphatest_fragment>','#include <alphatest_fragment>\n crownCoverage();')
        }
      }
    })
  }
  greens(map:T.Texture,low=false){
    const material=new T.ShaderMaterial({
      uniforms:{...T.UniformsUtils.clone(T.UniformsLib.lights),...this.uniforms,spray:{value:map}},
      vertexShader:blades,fragmentShader:chlorophyll,
      defines:low?{GROUND_LAYER:1}:{},
      lights:true,vertexColors:true,alphaToCoverage:true,side:T.DoubleSide
    })
    // The automatic directional depth pass reads the same alpha atlas.
    Object.assign(material,{map,alphaTest:.318})
    return material
  }
  partCrowns(rigs:Rig[],camera:T.PerspectiveCamera){
    let n=0
    for(const rig of rigs){
      const a=rig.animal
      if(a.kind!=='brachio'||!a.alive||!rig.root.visible)continue
      direction.setFromMatrixPosition(rig.bones.get('Neck3')!.matrixWorld)
      if(direction.distanceToSquared(camera.position)>41*41)continue
      for(let i=0;i<cervical.length;i++){
        direction.setFromMatrixPosition(rig.bones.get(cervical[i])!.matrixWorld)
        this.neck[n*6+i].set(direction.x,direction.y,direction.z,girth[i]*a.size)
      }
      if(++n===3)break
    }
    this.browsers.value=n
  }
  update(w:World,c:T.PerspectiveCamera,following:boolean){
    const a=w.playerAnimal,p=c.position
    c.getWorldDirection(direction)
    const guard=w.observer&&!following?.473:Math.min(2.84,.566+.521*Math.hypot(p.x-a.x,p.z-a.z))
    this.eyeGuard.set(p.x,p.y,p.z,w.observer?.194:.327)
    this.aimGuard.set(direction.x,direction.y,direction.z,guard)
    this.shoulderGuard.w=0
    if(following&&!a.air){
      const look=a.at(.15,Math.min(a.species.chest*1.08,a.species.eye*.741))
      if(a.eating&&a.goal&&a.species.diet==='fern'){
        const feeding=smooth(.04,.31,a.progress)*(1-smooth(.71,.961,a.progress))
        look.x+=(a.goal.x-look.x)*feeding
        look.z+=(a.goal.z-look.z)*feeding
        look.y+=(a.goal.y+.23*a.size-look.y)*feeding
      }
      direction.set(look.x-p.x,look.y+a.spring-p.y,look.z-p.z)
      const depth=direction.length()
      if(depth>.353&&depth<19.7){
        direction.multiplyScalar(1/depth)
        this.shoulderGuard.set(direction.x,direction.y,direction.z,depth)
      }
    }
    let i=0
    if(a.eating&&a.goal&&a.species.diet==='fern'){
      const f=smooth(.03,.34,a.progress)*(1-smooth(.613,.96,a.progress))
      const neck=a.at(a.species.skull,a.species.eye)
      this.movers[i++].set(neck.x+(a.goal.x-neck.x)*f,neck.y+(a.goal.y+.171*a.size-neck.y)*f,
        neck.z+(a.goal.z-neck.z)*f,a.radius*.979)
    }
    for(const animal of w.animals){
      if(!animal.alive||animal.air||Math.abs(animal.x-p.x)+Math.abs(animal.z-p.z)>19)continue
      this.movers[i++].set(animal.x,animal.y+.518*animal.radius,animal.z,animal.radius*1.161)
      if(i===5)break
    }
    for(;i<5;i++)this.movers[i].set(0,-100,0,0)
  }
}
