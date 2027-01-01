import {bedWidth,bedHeight,fitRoots} from './root-bed.ts'
import {plantMotion} from './plant-motion.ts'
import {barkTrace,barkSample,barkColour,barkNormal} from './bark.ts'
import * as T from 'three'
import { footprint } from './penumbra.ts'
import { smooth } from '../math.ts'
import { fadeShadows } from './lighting.ts'
import { skyParams, type Sky } from './sky.ts'
import { probe, dielectric, preintegrated } from './radiance.ts'
import type { Rig } from './pose.ts'
import type { Prints } from './prints.ts'
import type { World } from '../sim/world.ts'

// A complementary screen door changes only the fragments where the
// representations differ. Both representations see the same phase at
// a pixel, so overlapping needles neither double up nor leave pinholes.
const coverage=`
  flat in vec3 crownBlend;
  void crownCoverage(){
    if(crownBlend.z>.0){
      float end=fract(52.9829189*fract(dot(floor(gl_FragCoord.yx),vec2(.06711056,.00583715))));
      if(end<crownBlend.z)discard;
    }
    if(crownBlend.x>=.0){
      float order=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
      if((order<crownBlend.x)!=(crownBlend.y<.0))discard;
    }
  }
`

const wind=skyParams+plantMotion
const vary=`
  varying vec2 leafUV;
  varying vec3 colour;
  varying vec3 location;
  varying vec3 face;
  varying vec3 bend;
  varying float tip;
  #ifdef USE_COLOR_ALPHA
    varying float openness;
  #endif
`
const blades=wind+vary+`
  #include <common>
  #include <shadowmap_pars_vertex>
  void main(){
    vec3 moved=bendPlant(position);
    bend=bendOffset;
    leafUV=uv;
    colour=color.rgb;
    #ifdef USE_COLOR_ALPHA
      openness=color.a;
    #endif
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
const chlorophyll=footprint+skyParams+vary+coverage+probe+dielectric+preintegrated+`
  #include <common>
  #include <packing>
  #include <shadowmap_pars_fragment>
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
    vec3 plane=normalize(cross(dFdx(location),dFdy(location)));
    vec2 ux=dFdx(leafUV),uy=dFdy(leafUV);
    // Transport the original smooth normals with the actual change of
    // tangent plane when wind, a foot or a browsing neck bends the leaf.
    vec3 rest=location-bend;
    vec3 before=normalize(cross(dFdx(rest),dFdy(rest)));
    vec3 turn=cross(before,plane);
    vec3 swing=cross(turn,face);
    vec3 n=normalize(face+swing+cross(turn,swing)/max(.0001,1.+dot(before,plane)));
    // Resolve the physical vein axis from the texture parameterisation.
    // The second side shares both axes with the front, even on a
    // mirrored leaf. Changing the winding only reverses its normal.
    float orientation=ux.x*uy.y-ux.y*uy.x<.0?-1.:1.;
    vec3 vein=orientation*(dFdy(location)*ux.x-dFdx(location)*uy.x);
    vec3 blade=dFdx(location)*uy.y-dFdy(location)*ux.y;
    vec3 lengthwise=vein-n*dot(n,vein);
    // The attachment of a stem can collapse to one UV. In that case
    // both tangent axes vanish and the geometric detail stays intact.
    lengthwise*=inversesqrt(max(1.e-24,dot(lengthwise,lengthwise)));
    vec3 across=cross(lengthwise,n)*(gl_FrontFacing?orientation:-orientation);
    mat3 tangentFrame=mat3(across,lengthwise,n);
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
    // The first two cells contain bundles of fine needles. Elsewhere
    // the broad blades have an identifiable front and back.
    bool needles=leafUV.x<.666667&&leafUV.y>.666667;
    // The solid stalks and fungi occupy a reserved strip in the reed cell.
    bool solid=leafUV.y<.333333&&leafUV.x>.48&&leafUV.x<.666667;
    float rough=.687;
    if(grain>.001){
      vec3 facets=textureGrad(bladeFacets,leafUV,ux,uy).rgb;
      vec2 slope=(facets.xy*2.-1.)*grain*.817;
      vec3 profile=vec3(slope,sqrt(max(.063,1.-dot(slope,slope))));
      n=normalize(tangentFrame*profile);
      rough=mix(rough,.293+.513*facets.b,grain);
    }
    float footprint=max(length(ux),length(uy))*2304.;
    // Preserve the scanned colour above the texel scale. Features finer
    // than a texel belong to the same material frame, so the microtexture
    // moves with the leaf as the stalk bends under the animal.
    float pores=1.-smoothstep(.31,1.58,footprint);
    if(pores>.01){
      vec2 magnify=vec2(23.,17.);
      vec4 micro=textureGrad(worldNoise,leafUV*magnify,ux*magnify,uy*magnify)-.5;
      float detail=pores*(solid?1.:.631);
      base*=1.+detail*(.269*micro.r+.491*micro.b);
      rough+=detail*(.077*micro.r+.174*micro.b);
      n=normalize(n+tangentFrame*vec3(micro.rb*(detail*.147),.0));
    }
    // A cap of water changes the local normal, Fresnel term, roughness
    // and recorded reflection together. Small drops fade with coverage.
    float dew=.0;
    if(dist<8.71&&wet>.07){
      vec2 cells=vec2(164.,229.);
      vec2 grid=leafUV*cells;
      float seed=texelFetch(worldNoise,ivec2(clamp(floor(grid),vec2(.0),vec2(383.))),0).r;
      if(seed>.834){
        vec2 centre=vec2(.19+.62*fract(seed*93.21),.21+.58*fract(seed*51.17));
        // Undo elongation by the UV chart before placing a spherical
        // cap on the physical blade. The common UV Jacobian cancels.
        vec2 scale=vec2(length(blade)*cells.y,length(vein)*cells.x);
        vec2 axes=clamp(scale*inversesqrt(max(1.e-30,scale.x*scale.y)),.739,1.481);
        float radius=(.057+.117*fract(seed*114.44))*wet;
        vec2 local=(fract(grid)-centre)*axes/radius;
        float d2=dot(local,local);
        float span=max(.00001,max(length(ux*cells*axes),length(uy*cells*axes)))/radius;
        float coverage=(1.-smoothstep(.92-span,1.+span,d2))*(1.-smoothstep(.51,2.1,span));
        dew=coverage*(1.-smoothstep(4.31,8.71,dist));
        if(dew>.001){
          vec3 slope=tangentFrame*vec3(local*(gl_FrontFacing?.959:-.959),.0);
          vec3 film=normalize(slope+n*sqrt(max(.08,1.-d2*.92)));
          n=normalize(mix(n,film,dew));
          rough=mix(rough,.147+.246*min(1.,span),dew);
          float caustic=max(.0,dot(slope,-sunDirection));
          base*=1.+dew*(.341-.823*min(1.37,d2)+caustic*caustic*1.03);
        }
      }
    }
    rough=clamp(rough-.246*wet*grain*(1.-dew)+.132*smoothstep(1.,8.,footprint),.249,.927);
    vec3 nx=dFdx(n),ny=dFdy(n);
    float variance=min(.047,.096*(dot(nx,nx)+dot(ny,ny)));
    variance*=1.-.84*dew;
    if(needles)variance+=.071;
    rough=sqrt(sqrt(rough*rough*rough*rough+variance));
    vec3 outward=gl_FrontFacing?n:-n;
    float horizonView=dot(eye,outward);
    outward=normalize(outward+eye*max(.0,.052-dot(eye,outward)));
    float sun=canopyLight()*cloudSun(location);
    float top=clamp(.53+.47*outward.y,.0,1.);
    float d=dot(sunDirection,outward);
    float forward=pow(max(0.,dot(-eye,sunDirection)),3.1);
    float back=max(0.,-d);
    float bright=max(.0,d);
    vec3 diffuse=base*colour;
    vec3 transmission=vec3(1.144,1.097,.636)*(.101+.536*back+.317*forward);
    if(solid){
      bool fungus=leafUV.x>.574&&leafUV.y<.234;
      // Thin, pale flesh diffuses light around the underside of the cap.
      // The more opaque spore cones and hollow stalks transmit less.
      transmission*=fungus?vec3(.348,.272,.17):vec3(.201,.217,.151);
    }
    vec3 direct=(vec3(.106+.841*bright)+transmission*.697)*sunPower*sun*.31831;
    // Both sides of the leaf receive light. Opposite-side light passes
    // through the chlorophyll and is biased towards green and amber.
    vec4 sky=valleyLight(location);
    vec3 shade=indirectLight(bentSky(outward,sky));
    vec3 thin=mix(indirectUpper,indirectLower,top)+mix(zenith*.38,horizon*.214,top);
    vec3 ambient=shade*.82*skyTint(outward,sky)+thin*vec3(.318,.374,.219)*skyTint(-outward,sky)*(solid?.35:1.);
    // Independent of the dynamic shadow. A sun fleck penetrating a
    // dark crown still has the full colour and power of direct light.
    #ifdef USE_COLOR_ALPHA
      ambient*=mix(vec3(.37,.441,.419),vec3(1.09),openness);
    #endif
    vec3 col=diffuse*(ambient+direct)*(1.-wet*.138);
    float f0=mix(mix(.029,.022,wet),.02037,dew);
    float lobe=directGGX(outward,eye,sunDirection,rough,f0);
    if(!needles){
      float support=max(.0,dot(plane,sunDirection));
      float exposed=min(1.,support/max(.094,bright));
      float visible=clamp(horizonView/max(.07,.67*dot(plane,eye)),.0,1.);
      lobe*=exposed*visible;
    }
    col+=sunPower*sun*min(.371,lobe)*(.47+min(.26,tip));
    if(grain>.001){
      vec3 r=reflect(-eye,outward);
      r=normalize(mix(r,outward,rough*rough*rough*rough));
      float incidence=dot(eye,outward);
      if(needles){
        // A cylindrical needle turns towards the eye at any azimuth.
        // Integrate over its projected chord (mean cosine pi/4). Other
        // needles within the spray diverge from its main axis.
        vec3 axis=tangentFrame[1];
        float axial=dot(eye,axis);
        float along=axial*axial/max(.00001,dot(axis,axis));
        float bundle=.785398*sqrt(max(.0,1.-.661*along-.16*(1.-incidence*incidence)));
        incidence=mix(incidence,bundle,.797);
      }
      float f=specularWeight(incidence,rough,f0)*grain;
      if(!needles){
        float visible=clamp(1.+dot(plane,r),.0,1.);
        f*=visible*visible;
      }
      vec3 environment=radiance(r,rough);
      if(dew>.0){
        vec3 air=mix(horizon*1.53,zenith*2.73,smoothstep(.04,.65,r.y));
        float uncovered=smoothstep(-.156,.471,r.y);
        float beam=pow(clamp(dot(r,sunDirection),.0,1.),113.)*smoothstep(.0,.121,dot(plane,sunDirection));
        air+=sunPower*sun*.54*beam;
        environment=mix(environment,air,uncovered*dew*.81);
      }
      #ifdef USE_COLOR_ALPHA
        environment*=.5+.5*openness;
      #endif
      col=col*(1.-f)+environment*skySpecular(r,sky,rough)*f;
    }
    float water=location.y-(location.x< -213.?29.:.0)-moisture.z;
    col*=.626+.374*smoothstep(-.11,.217,water);
    #ifdef CAPTURE_SURFACES
      recordSurface(outward,rough,f0);
      recordDiffuse(diffuse*(1.-wet*.138),diffuse*ambient,col);
    #endif
    gl_FragColor=vec4(col,alpha);
  }
`
const woodVary=`
  varying vec3 barkWorld;
  varying vec3 barkUp;
  varying vec2 stem;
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

function stipeMaps(){
  return [loadMap('stipes.webp',true,true),loadMap('stipes-n.webp',false,true)]
}

export function prepareAtlas(){
  return Promise.all([loadMap('sprays.webp'),loadMap('bark.webp',true,true),loadMap('bark-n.webp',false,true),
    loadMap('stones.webp'),loadMap('stone-n.webp',false),loadMap('sprays-n.webp',false),...stipeMaps()])
}

const direction=new T.Vector3()
const cervical=['Neck1','Neck2','Neck3','Neck4','Neck5','Head']
const girth=[.925,.761,.58,.448,.422,.518]
export class Leaves {
  needles!:T.ShaderMaterial
  cuttings!:T.ShaderMaterial
  branch!:T.MeshStandardMaterial
  stipe!:T.MeshStandardMaterial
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
  private previous={
    oldWind:{value:new T.Vector3()},oldTravel:{value:new T.Vector2()},
    oldEye:{value:new T.Vector4()},oldAim:{value:new T.Vector4()},oldShoulder:{value:new T.Vector4()},
    oldMovers:{value:this.movers.map(v=>v.clone())},oldNeck:{value:this.neck.map(v=>v.clone())},
    oldBrowsers:{value:0}
  }
  constructor(sky:Sky,prints:Prints){
    this.uniforms={rootBed:{value:null},...sky.params,...prints.uniforms,...this.previous,movers:{value:this.movers},
      eyeGuard:{value:this.eyeGuard},aimGuard:{value:this.aimGuard},shoulderGuard:{value:this.shoulderGuard},
      neck:{value:this.neck},browsers:this.browsers}
    this.ready=Promise.all([loadMap('sprays.webp'),loadMap('bark.webp',true,true),
      loadMap('bark-n.webp',false,true),loadMap('sprays-n.webp',false),...stipeMaps()]).then(([map,bark,bump,facets,stipe,root])=>{
      this.uniforms.bladeFacets={value:facets}
      this.needles=this.greens(map)
      this.cuttings=this.greens(map)
      this.cuttings.defines.CUTTINGS=1
      this.fronds=this.greens(map,true)
      this.wood.map=bark
      this.wood.normalMap=bump
      this.wood.normalScale.set(.984,.984)
      this.wood.customProgramCacheKey=()=> 'damp bark'
      this.wood.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,this.uniforms)
        shader.vertexShader=wind+woodVary+fitRoots+shader.vertexShader
          .replace('#include <beginnormal_vertex>',`
            #include <beginnormal_vertex>
            vec3 planted=position;
            rootJoint(planted,objectNormal);
          `)
          .replace('#include <uv_vertex>',`
            #include <uv_vertex>
            #if defined(USE_INSTANCING) && !defined(CUTTINGS)
              // A fixed offset per tree hides repeated knots. Detached
              // boughs retain their original grain as they move.
              vec2 off=fract(mat2(.149,.593,.349,.294)*instanceMatrix[3].xz);
              if(flex.y>=.0)vMapUv+=off;
              if(flex.y< -1.5)vMapUv.x+=off.x;
            #endif
          `)
          .replace('#include <begin_vertex>', 'vec3 transformed=bendPlant(planted);')
          .replace('#include <project_vertex>',`
            #include <project_vertex>
            vec4 space=vec4(transformed,1.);
            #ifdef USE_INSTANCING
              space=instanceMatrix*space;
            #endif
            barkWorld=(modelMatrix*space).xyz;
            stem=vec2(flex.y< -1.5?0.:flex.y,position.y);
            barkUp=inverseTransformDirection(transformedNormal,viewMatrix);
          `)
        shader.fragmentShader=skyParams+coverage+woodVary+barkTrace+fadeShadows(shader.fragmentShader,'barkWorld')
          .replace('#include <map_fragment>',barkSample)
          .replace('#include <color_fragment>',barkColour)
          .replace('#include <roughnessmap_fragment>',`
            float roughnessFactor=clamp(.238+.793*woodRelief.b+.108*cover-.372*wet,.238,.986);
          `)
          .replace('#include <normal_fragment_maps>',barkNormal)
          .replace('#include <aomap_fragment>',`
            #include <aomap_fragment>
            reflectedLight.indirectDiffuse*=crevice;
            reflectedLight.indirectSpecular*=.24+.76*crevice;
            reflectedLight.directDiffuse*=grooveShadow;
            reflectedLight.directSpecular*=grooveShadow;
          `)
      }
      this.stipe=this.wood.clone()
      this.stipe.map=stipe
      this.stipe.normalMap=root
      this.stipe.onBeforeCompile=this.wood.onBeforeCompile
      this.stipe.customProgramCacheKey=this.wood.customProgramCacheKey
      this.branch=this.wood.clone()
      this.branch.defines={...this.wood.defines,CUTTINGS:1}
      this.branch.onBeforeCompile=this.wood.onBeforeCompile
      this.branch.customProgramCacheKey=()=> 'flexing bark'
      for(const depth of [this.shadow,this.groundShadow,this.woodShadow]){
        const timber=depth===this.woodShadow
        depth.customProgramCacheKey=()=>depth===this.groundShadow?'ground wind':timber?'rooted wind':'trunk wind'
        depth.onBeforeCompile=shader=>{
          Object.assign(shader.uniforms,this.uniforms)
          const layer=depth===this.groundShadow?'#define GROUND_LAYER\n':''
          shader.vertexShader=layer+wind+(timber?fitRoots:'')+shader.vertexShader
            .replace('#include <begin_vertex>',timber?`
              vec3 planted=position,unused=vec3(.0);
              rootJoint(planted,unused);
              vec3 transformed=bendPlant(planted);
            `:'vec3 transformed=bendPlant(position);')
          shader.fragmentShader=layer+coverage+shader.fragmentShader
            .replace('#include <alphatest_fragment>','#include <alphatest_fragment>\n crownCoverage();')
        }
      }
    })
  }
  groundRoots(field:Uint8Array){
    const map=new T.DataTexture(field,bedWidth,bedHeight,T.RGFormat)
    map.needsUpdate=true
    this.uniforms.rootBed.value=map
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
  // Advance exactly once per rendered view, after both the main image
  // and its reflection have used the last frame's animal and lens poses.
  remember(){
    const u=this.previous
    const flux=this.uniforms.windFlux.value
    u.oldWind.value.set(flux.x,flux.y,flux.z)
    u.oldTravel.value.copy(this.uniforms.windTravel.value)
    u.oldEye.value.copy(this.eyeGuard)
    u.oldAim.value.copy(this.aimGuard)
    u.oldShoulder.value.copy(this.shoulderGuard)
    u.oldBrowsers.value=this.browsers.value
    for(let i=0;i<this.browsers.value*6;i++)u.oldNeck.value[i].copy(this.neck[i])
    for(let i=0;i<this.movers.length;i++)u.oldMovers.value[i].copy(this.movers[i])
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
    // Grounding at ankle height alone leaves a small animal walking
    // through upright leaf clusters. Make room for the controlled
    // animal first, including its skull as it noses through the brush.
    const controlled=a.alive&&!w.observer&&!a.air
    if(controlled){
      const low=a.kind==='raptor'||a.kind==='ptera'
      this.movers[i++].set(a.x,a.y+(low?.82*a.species.chest*a.size:.518*a.radius),a.z,
        a.radius*(low?1.39:1.161))
      if(low){
        const bill=a.at(.867*a.species.skull,a.species.eye*.852)
        this.movers[i++].set(bill.x,bill.y+a.spring,bill.z,a.radius*1.164)
      }
    }
    for(const animal of w.animals){
      if(animal===a&&controlled)continue
      if(!animal.alive||animal.air||Math.abs(animal.x-p.x)+Math.abs(animal.z-p.z)>19)continue
      this.movers[i++].set(animal.x,animal.y+.518*animal.radius,animal.z,animal.radius*1.161)
      if(i===5)break
    }
    for(;i<5;i++)this.movers[i].set(0,-100,0,0)
  }
}
