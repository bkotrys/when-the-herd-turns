import * as T from 'three'
import { dome, veil, skyParams, type Sky } from './sky.ts'
import { caustics } from './caustics.ts'
import { River } from './river.ts'
import type { Soil } from './soil.ts'
import { depthSource, Sunlight, sunSource } from './lighting.ts'

import {pass} from './fullscreen.ts'
import {finishPrograms} from './preload.ts'
import {sampleModes} from './budget.ts'
import {releaseGraphics} from './session.ts'
import {Photometry} from './photometry.ts'
import {TemporalAA} from './resolve.ts'
import {Velocity} from './velocity.ts'
import {reprojection,compositeMotion} from './reprojection.ts'
import {gatherBank,mountainCloud} from './cloud-bank.ts'
import {localRays} from './rays.ts'
import {ambient} from './bounce.ts'

function hdr(samples=0,count=1){
  return new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,samples,count,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)
  })
}
const copySource=depthSource+reprojection+compositeMotion+`
  uniform sampler2D displacement;
  uniform mat4 previousFromHere;
  uniform sampler2D bottom;
  void main(){
    float d=texture2D(cameraDepth,screen).x;
    gl_FragDepth=d;
    vec3 speed=vec3(0.,0.,1.);
    float travel=.0;
    if(enableHistory>.5){
      vec4 old=previousFromHere*vec4(screen*2.-1.,d*2.-1.,1.);
      vec3 delta=texture2D(displacement,screen).xyz;
      // MSAA can resolve sky depth alongside partial coverage from
      // a moving wing. Preserve its distance travelled independently
      // of the depth used for perspective reprojection.
      travel=min(1.,length(delta));
      old+=previousStable*vec4(delta/max(.001,perspectiveDepth(screen,d)),0.);
      speed=old.w>.001?vec3(old.xy/old.w*.5+.5-screen,old.w):vec3(0.);
    }
    historyMotion=vec4(speed,travel);
    gl_FragColor=vec4(texture2D(bottom,screen).rgb,1.);
  }
`
const atmosphere=skyParams+depthSource+sunSource+mountainCloud+`
  uniform float under;
  void main(){
    float d=texture2D(cameraDepth,screen).r;
    vec3 ray=fromDepth(screen,d)-cameraPosition;
    float path=length(ray);
    ray/=max(.001,path);
    float jitter=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    bankLight=under>.5?vec4(.0):bankAlong(cameraPosition,ray,path);
    float storm=airClock.z;
    float air=clamp(dot(ray,sunDirection),0.,1.);
    float halo=.019+pow(air,8.)*.117+pow(air,63.)*.199;
    // The thin moving layer hugging wet soil is integrated only across
    // the nearest part of the view ray. It scatters the actual shadowed sun.
    float lengthHere=min(path,under>.5?15.:62.);
    float silver=0.;
    float bright=0.;
    float dapple=0.;
    float damp=(.18+.65*moisture.x+.35*storm);
    for(int i=0;i<13;i++){
      float r=(float(i)+.21+.58*fract(jitter+.618*float(i)))/13.;
      float z=lengthHere*r*r;
      vec3 q=cameraPosition+ray*z;
      float lit=visibility(q)*cloudSun(q);
      float depth=r*(2./13.)*lengthHere;
      vec2 uv=q.xz*.0113-windTravel*.000991+q.y*vec2(.024,-.009);
      vec3 w=texture2D(worldNoise,uv).gab;
      float bank=max(.0,q.y-.19-(q.x< -213.?29.:0.)-.53*w.g);
      float filaments=smoothstep(.316,.716,w.x+.36*(w.y-.5)+.113*(w.z-.5));
      float layer=(.094+1.55*filaments)*exp(-.849*bank*bank)*damp;
      if(under>.5){
        vec2 prism=q.xz-q.y*sunDirection.xz*.853;
        vec2 ink=texture2D(worldNoise,prism*.044-airClock.x*.0031).ga;
        float column=smoothstep(.372,.694,ink.x+ink.y*.234-.1);
        dapple+=depth*(.091+column*.81)*lit*exp(-z*.27);
        continue;
      }
      if(q.x< -176.){
        vec3 delta=q-vec3(-207.91+2.*w.x,moisture.z,8.64);
        float cloud=dot(delta*delta,vec3(.0127,.021,.0039));
        layer+=exp(-cloud)*(1.26+filaments*3.1);
      }
      float amount=depth*layer;
      silver+=amount;
      bright+=lit*amount;
      float dust=depth*(.26+1.24*w.y+.56*filaments)*exp(-max(.0,q.y)*.086);
      dapple+=dust*lit;
    }
    if(under>.5){
      vec3 daylight=mix(zenith,vec3(.022,.173,.147),.564)*airClock.y;
      float rim=pow(clamp(dot(ray,normalize(vec3(sunDirection.x*.76,.78,sunDirection.z*.76))),0.,1.),8.);
      gl_FragColor=vec4((daylight*.087+sunPower*.017*rim)*dapple,1.);
      return;
    }
    float riverFog=1.-exp(-silver*(.0079+storm*.0073));
    float rim=bright/(silver+.01);
    vec3 spray=mix(horizon*.481,zenith*.91,.438)*(.73+.27*rim)+sunPower*halo*rim*.72;
    vec3 haze=spray*riverFog;
    float dawn=airClock.y*(1.-smoothstep(.19,.427,sunDirection.y));
    haze+=sunPower*(.00046+.00111*dawn+storm*.00018)*halo*dapple;
    gl_FragColor=vec4(haze,1.-riverFog);
  }
`
const finish=skyParams+dome+veil+depthSource+caustics+gatherBank+`
  uniform sampler2D source;
  uniform sampler2D atmosphere;
  uniform float under;
`+localRays+ambient+`

// Only combine the short shafts of light in front of this receiver. A
// bright bank behind a horn must not wash over the animal's silhouette.
vec4 localAir(float z){
  vec2 size=vec2(textureSize(atmosphere,0));
  vec2 q=screen*size-.5;
  vec2 f=fract(q);
  vec4 sum=vec4(0.);
  float total=.0;
  float reach=under>.5?15.:62.;
  float here=min(z,reach);
  for(int i=0;i<4;i++){
    vec2 side=vec2(float(i&1),float(i>>1));
    vec2 uv=(floor(q)+side+.5)/size;
    vec2 k=mix(1.-f,f,side);
    float other=min(reach,perspectiveDepth(uv,textureLod(cameraDepth,uv,0.).x));
    float delta=abs(here-other)/(.13+.087*here);
    float w=(k.x*k.y+.068)/(1.+delta*delta);
    total+=w;
    sum+=w*textureLod(atmosphere,uv,0.);
  }
  // Subpixel slivers can cover no texel at half resolution.
  return mix(vec4(0.,0.,0.,1.),sum/max(.000001,total),smoothstep(.0008,.042,total));
}

// Submerged silhouettes can receive one MSAA sample of unobstructed sky
// behind a fin. Restrict only these high-contrast edge pixels to local light.
vec3 waterEdge(vec3 c,float z){
  if(under<.5||z>19.)return c;
  float edge=smoothstep(.087,.24,length(vec2(dFdx(z),dFdy(z)))/z);
  if(edge<.001)return c;
  vec3 around=texture2D(source,screen+vec2(texel.x,0.)).rgb+texture2D(source,screen-vec2(texel.x,0.)).rgb;
  around+=texture2D(source,screen+vec2(0.,texel.y)).rgb+texture2D(source,screen-vec2(0.,texel.y)).rgb;
  return mix(c,min(c,around*.223+.033),edge);
}
  void main(){
    float d=texture2D(cameraDepth,screen).r;
    vec3 p=fromDepth(screen,d);
    float z=perspectiveDepth(screen,d);
    float jitter=fract(52.982*.999*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec4 surface=texture2D(source,screen);
    vec3 c=waterEdge(surface.rgb,z);
    c=contact(c,p,z,jitter,surface.a);
    vec4 air=localAir(z);
    vec3 ray=p-cameraPosition;
    float path=length(ray);
    ray/=max(.001,path);
    c=localLight(c,p,ray,z,jitter,surface.a);
    // The thin veil down in the wet channel was integrated above. Build up
    // cool aerial perspective behind it instead of fogging the near bank twice.
    if(under<.5)c=mix(c,c*air.a+air.rgb,smoothstep(.43,7.53,path));
    if(d<1.&&path>2.7){
      vec3 sky=path>29.?skyDome(ray):vec3(.0);
      c=valleyAir(c,sky,ray,path,heightProfile(cameraPosition.y,p.y));
    }
    if(under<.5){
      c=layerCloud(c,z);
      c=foothillMist(c,cameraPosition,ray,path);
    }
    if(under>.5){
      float level=(cameraPosition.x< -213.?29.:0.)+moisture.z*(1.-smoothstep(125.,244.,cameraPosition.x));
      float descent=max(.0,level-cameraPosition.y);
      float wetDistance=min(path,max(.12,descent/max(.001,ray.y)));
      float clear=smoothstep(83.,217.,cameraPosition.x);
      float silt=1.13-.58*clear+.69*moisture.z;
      vec3 absorption=exp(-vec3(.778,.423,.283)*wetDistance*silt);
      vec3 deep=mix(vec3(.032,.086,.061),vec3(.017,.099,.123),clear);
      deep*=.16+1.03*airClock.y*exp(-.273*descent);
      deep*=.474+.471*smoothstep(-.49,.33,ray.y);
      if(path<19.&&p.y<level-.11)c*=1.+refractedLight(p,airClock.x,level-p.y)*airClock.y;
      c=mix(deep,c,absorption)+air.rgb*exp(-.336*descent);
    }
    // Dark adaptation has most effect on nearby, unlit surfaces. Preserve
    // the outline of the moon and the dark horizon above the ridges.
    // At depth the last visible light is scattered in the water itself.
    // A distant bed and a ray missing it must have the same adaptation.
    float night=(1.-smoothstep(.0,.79,airClock.y))*(1.-smoothstep(82.,376.,path)*(1.-under));
    float luma=dot(c,vec3(.253,.684,.063));
    float shade=1.-smoothstep(.016,.174,luma);
    vec3 rods=mix(c,vec3(luma)*vec3(.72,.93,1.21),.367)*2.46+vec3(.00126,.00193,.00371);
    c=mix(c,rods,night*shade);
    gl_FragColor=vec4(c,surface.a);
  }
`

const display=`
  #ifndef TONE_MAPPING
    #include <tonemapping_pars_fragment>
  #endif
  uniform sampler2D source;
  uniform sampler2D glow;
  uniform sampler2D meter;
  uniform vec4 airClock;
  uniform vec2 texel;
  void main(){
    float jitter=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec3 c=texture2D(source,screen).rgb;
    // A restrained, contrast-limited unsharp filter in linear light.
    vec3 around=texture2D(source,screen+vec2(texel.x,0.)).rgb+texture2D(source,screen-vec2(texel.x,0.)).rgb;
    around+=texture2D(source,screen+vec2(0.,texel.y)).rgb+texture2D(source,screen-vec2(0.,texel.y)).rgb;
    vec3 detail=c-around*.25;
    vec3 limit=.148*c+.0021;
    c+=clamp(detail*.361,-limit,limit);
    // Separate illumination from detail. In the ford the bright sky,
    // reflected sun and both sides of a jaw can share a single footprint.
    // Bound the difference before applying a gain to the base alone.
    vec4 bloom=texture2D(glow,screen);
    vec3 luma=vec3(.2126,.7152,.0722);
    float ev=log2(max(.001,dot(c,luma)));
    float delta=bloom.a-ev;
    float base=ev+delta*exp2(-13.4*delta*delta);
    float daylight=airClock.y*(1.-airClock.z*.39);
    float lift=(1.-smoothstep(-5.95,-1.87,base))*mix(.061,1.103,daylight);
    // Let deep crevices roll off into the toe. Keep the detail layer
    // centred on the wider footprint in log space to retain fine texture.
    lift*=.21+.79*smoothstep(-8.01,-5.11,ev);
    lift+=.092*daylight*(ev-base)*(1.-smoothstep(-3.,-.841,ev));
    float shift=texelFetch(meter,ivec2(0),0).x;
    c*=exp2(lift);
    // Scattered lens light arrives after shadow adaptation. A small
    // specular highlight should not be amplified a second time here.
    c=(c+bloom.rgb*mix(.047,.019,daylight))*exp2(shift);
    float value=dot(c,luma);
    c=mix(vec3(value),c,1.+.179*daylight*(1.-smoothstep(.19,.71,value)));
    // Increase separation around middle grey. Roll off the gain
    // above reflected highlights and hold colour in the undergrowth.
    float shade=1.-smoothstep(.028,.149,value);
    float midtones=smoothstep(.021,.162,value)*(1.-smoothstep(.15,.644,value));
    vec3 gain=mix(vec3(1.028,1.016,.991),vec3(.928,.993,1.009),shade);
    float darks=1.-.174*(1.-smoothstep(.037,.129,value));
    float high=1.-.076*smoothstep(.28,1.08,value);
    float curve=darks*high+midtones*.109;
    c*=mix(vec3(1.),gain*curve,daylight);
    vec2 uv=(screen-.5)*vec2(1.,.823);
    float vignette=1.-smoothstep(.053,.468,dot(uv,uv))*.328;
    c*=vignette;
    // Small cool lift in shade, warm light and a soft photographic shoulder.
    c=max(vec3(.0),c*vec3(1.019,1.022,.991)+vec3(.00032,.00073,.00121));
    vec3 printColour=ACESFilmicToneMapping(c);
    // Keep an open toe in the darkest corners.
    gl_FragColor=sRGBTransferOETF(vec4(printColour*.994+.00034,1.));
    gl_FragColor.rgb+=vec3((jitter-.5)*.0061);
  }
`

const soft=()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:T.HalfFloatType,count:2})
export class Frame {
  dry=hdr(0,4)
  private diffuse={value:this.dry.textures[3]}
  private surfaceColour=this.diffuse.value
  exchange={value:1}
  private modes:number[]=[]
  motion:Velocity
  private sky:Sky
  private soil:Soil
  private primed:T.Object3D[]=[]
  wet=hdr(0,2)
  air=soft()
  lighting=new Sunlight()
  water:River
  copy:ReturnType<typeof pass>
  mist:ReturnType<typeof pass>
  photometry:Photometry
  finish:ReturnType<typeof pass>
  display:ReturnType<typeof pass>
  temporal:TemporalAA
  composite=new T.Scene()
  mirrorScale=.393
  rayQuality=new T.Vector2(1,1)
  glass=new T.Vector2(.073,.001321)
  constructor(sky:Sky,soil:Soil){
    this.motion=new Velocity(sky)
    this.sky=sky
    this.soil=soil
    const data=this.dry.textures[2]
    data.type=T.UnsignedByteType
    data.minFilter=data.magFilter=T.NearestFilter
    data.name='World normal, roughness, reflectance'
    const albedo=this.surfaceColour
    albedo.type=T.UnsignedByteType
    albedo.minFilter=albedo.magFilter=T.NearestFilter
    albedo.name='Diffuse colour and indirect share'
    const river=this.water=new River(sky,this.lighting,soil.contacts)
    const uniforms={...sky.params,...this.lighting.params,glass:{value:this.glass},
      source:{value:this.wet.texture},cameraDepth:{value:this.wet.depthTexture},
      mountainMap:soil.mountainMap,bankBuffer:{value:this.air.textures[1]},
      atmosphere:{value:this.air.texture},displacement:{value:this.dry.textures[1]},
      motionField:{value:this.wet.textures[1]},
      diffuseBuffer:this.diffuse,exchange:this.exchange,
      geometryBuffer:{value:data},rayQuality:{value:this.rayQuality},under:river.uniforms.diving}
    river.uniforms.bottom.value=this.dry.texture
    river.uniforms.cameraDepth.value=this.dry.depthTexture
    this.temporal=new TemporalAA(uniforms)
    this.wet.textures[1].name='UV motion, previous depth ratio and world travel'
    const projection=this.temporal.reprojection
    Object.assign(river.mesh.material.uniforms,projection,{displacement:uniforms.displacement})
    this.copy=pass(copySource,{...uniforms,...projection,...river.uniforms},true)
    this.composite.add(this.copy,river.mesh)
    this.mist=pass(atmosphere,uniforms)
    const lens={source:{value:this.temporal.frame.texture},texel:this.lighting.params.texel}
    this.photometry=new Photometry({...lens,airClock:sky.params.airClock})
    this.display=pass(display,{...lens,...this.photometry.params,airClock:sky.params.airClock})
    this.finish=pass(finish,uniforms)
  }
  sampling(requested:number,bounce:boolean){
    const samples=this.modes.find(n=>n<=requested)??0
    const dry=this.dry
    const enabled=dry.textures.length>3
    if(dry.samples===samples&&enabled===bounce)return
    // Release the extra colour attachment as well as MSAA storage on
    // lower tiers. Restore its size after any intervening window resize.
    dry.dispose()
    dry.samples=samples
    if(enabled===bounce)return
    this.exchange.value=bounce?1:0
    if(bounce){
      const texture=this.surfaceColour
      const image=texture.image as {width:number,height:number}
      image.width=dry.width
      image.height=dry.height
      dry.textures.push(texture)
      this.diffuse.value=texture
    }else{
      dry.textures.pop()
      this.diffuse.value=dry.textures[2]
    }
  }
  private get passes(){
    return [this.mist,this.finish,this.sky.insolation.quad,this.soil.prints.mesh,this.soil.contacts.mesh,this.soil.contacts.coast,
      this.water.wakes.quads,...this.temporal.passes,...this.photometry.passes]
  }
  release(r:T.WebGLRenderer,scene:T.Scene,decoded:Set<T.Texture>){
    const {temporal,sky,water}=this
    const buffers=[this.dry,this.wet,this.air,temporal.frame,temporal.a,temporal.b,
      water.reflection,this.soil.contacts.atlas,sky.insolation.field,sky.range.atlas,
      ...this.soil.prints.buffers,...this.photometry.buffers]
    if(sky.sun.shadow.map)buffers.push(sky.sun.shadow.map)
    this.soil.pool.clear()
    releaseGraphics(r,[scene,this.composite,sky.range.scene,this.display,...this.passes],buffers,decoded)
    this.sky.range.last=-1
    this.sky.insolation.invalidate()
    this.temporal.invalidate()
    this.water.invalidate()
    this.soil.prints.invalidate()
    this.soil.contacts.invalidate()
  }
  async prepare(r:T.WebGLRenderer,scene:T.Scene,c:T.PerspectiveCamera,progress:(value:number)=>void,sampleLimit=4){
    this.modes=sampleModes(r.getContext() as WebGL2RenderingContext)
    this.dry.samples=this.modes.find(n=>n<=sampleLimit)??0
    // Compile for the same linear HDR targets as play, without holding the
    // input thread while a parallel shader compiler finishes linking.
    this.motion.prepare(scene)
    // Submit one representative per corrective skin on the opening
    // draw, including animals just beyond the lens. GPU clipping still
    // applies. Camera and shadow frustum culling resume on frame two.
    const skins=new Set<T.BufferGeometry>()
    scene.traverse(o=>{
      if(!(o instanceof T.SkinnedMesh)||!o.geometry.morphAttributes.position||skins.has(o.geometry))return
      this.prime(o)
      skins.add(o.geometry)
    })
    const target=r.getRenderTarget()
    try{
      r.setRenderTarget(this.dry)
      r.compile(scene,c)
      r.setRenderTarget(this.wet)
      r.compile(this.composite,c)
      r.setRenderTarget(this.air)
      const {penumbra,range}=this.sky
      for(const quad of this.passes)r.compile(quad,c)
      r.compile(range.scene,range.camera)
      penumbra.prepare(r,c,scene)
      r.setRenderTarget(null)
      r.compile(this.display,c)
    }finally{r.setRenderTarget(target)}
    await finishPrograms(r,progress)
  }
  // Metal can still specialise a linked program the first time a draw
  // uses that particular framebuffer layout. Submit one example of a
  // normally off-camera surface in the first main and reflected views.
  // Geometry remains in its natural position, clipped by the GPU.
  prime(...objects:T.Object3D[]){
    for(const o of objects)if(o.frustumCulled){
      this.primed.push(o)
      o.frustumCulled=false
    }
  }
  render(renderer:T.WebGLRenderer,scene:T.Scene,c:T.PerspectiveCamera,scale:number){
    const sky=this.sky
    const w=Math.max(1,Math.floor(renderer.domElement.width*scale))
    const h=Math.max(1,Math.floor(renderer.domElement.height*scale))
    this.dry.setSize(w,h)
    this.wet.setSize(w,h)
    this.air.setSize(Math.ceil(w*.5),Math.ceil(h*.5))
    renderer.info.autoReset=false
    renderer.info.reset()
    renderer.toneMappingExposure=sky.exposure
    this.soil.contacts.drawWakes(renderer,c,this.water.wakes.quads)
    sky.insolation.update(renderer,c,sky.params.sunDirection.value,sky.params.airClock.value)
    sky.range.refresh(renderer,c,sky.params.sunDirection.value,sky.params.airClock.value.x)
    this.temporal.begin(c,w,h,sky.params.airClock.value.x,sky.params.airClock.value.w)
    renderer.setRenderTarget(this.dry)
    this.motion.begin(scene,sky.params.airClock.value.x)
    sky.params.sampleCount.value=this.dry.samples
    renderer.render(scene,c)
    this.lighting.update(c,sky,w,h)
    sky.params.sampleCount.value=0
    this.water.reflect(renderer,scene,c,this.mirrorScale*scale)
    if(this.primed.length){
      for(const o of this.primed)o.frustumCulled=true
      this.primed.length=0
    }
    renderer.setRenderTarget(this.wet)
    renderer.render(this.composite,c)
    renderer.setRenderTarget(this.air)
    renderer.render(this.mist,c)
    renderer.setRenderTarget(this.temporal.frame)
    renderer.render(this.finish,c)
    this.temporal.end(renderer,c)
    this.photometry.render(renderer,c,sky.params.airClock.value.x,this.temporal.cut,w,h)
    renderer.setRenderTarget(null)
    renderer.render(this.display,c)
    this.motion.end()
  }
}
