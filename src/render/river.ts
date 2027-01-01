import * as T from 'three'
import {oceanSource} from '../swell.ts'
import { smooth } from '../math.ts'
import { fallsX, riverZ, surface, waterLevel } from '../terrain.ts'
import type { Signal } from '../sim/animal.ts'
import type { World } from '../sim/world.ts'
import { heavens, skyParams, type Sky } from './sky.ts'
import { depthSource, sunSource, type Sunlight } from './lighting.ts'
import { caustics, rings } from './caustics.ts'
import { interfaceOptics } from './interface.ts'
import { Wakes } from './wakes.ts'
import {reprojection,compositeMotion} from './reprojection.ts'
import { contactSource,shoalSource,wakeSource,type ContactField } from './contact.ts'

export const flowSource=oceanSource+`
  // Mirrors surface() and channelSpeed() used for swimming and wading.
  float riverHeight(float x){
    return (x< -213.?29.:0.)+moisture.z*(1.-smoothstep(125.,244.,x));
  }
  float current(vec2 p){
    float x=p.x;
    float center=-1.5+6.*sin(x*.04)+smoothstep(8.,90.,abs(x))*(29.*sin(x*.026)-9.*sin(x*.048));
    return (.26+moisture.z*1.1+smoothstep(30.,165.,-x)*.5+(1.-smoothstep(.2,12.41,abs(x+213.)))*1.45)*(1.-smoothstep(3.,19.,abs(p.y-center)))*(1.-smoothstep(145.,255.,x));
  }
  float plunge(vec2 p){
    return (1.-smoothstep(1.13,11.31,abs(p.x+207.81)))*smoothstep(-6.,-1.7,p.y)*(1.-smoothstep(17.,21.,p.y))*step(-213.,p.x);
  }
  vec3 swellAt(vec2 p,float t){
    vec3 phase=vec3(dot(p,vec2(.88,.51)),dot(p,vec2(.34,-.77)),dot(p,vec2(2.07,-.12)))-t*vec3(1.9,1.44,3.1);
    vec3 amplitude=vec3(.026,.022,.008);
    vec3 slope=cos(phase)*amplitude;
    vec3 v=vec3(dot(sin(phase),amplitude),dot(slope,vec3(.88,.34,2.07)),dot(slope,vec3(.51,-.77,-.12)));
    float boil=plunge(p);
    if(boil>.0){
      float a=2.07*p.x+1.73*p.y-6.31*t,b=p.y*4.68-.71*p.x-4.133*t;
      float c=3.86*p.x-2.08*p.y-6.127*t,d=p.x*5.19+p.y*.91-7.673*t;
      vec4 slopes=vec4(.078*cos(a),-.041*sin(b),.053*cos(c),.032*cos(d));
      // The waves also tilt where turbulence dies away along the edge
      // of the pool. Differentiate the smooth envelope as well as phase.
      vec3 u=clamp(vec3((abs(p.x+207.81)-1.13)/10.18,(p.y+6.)/4.3,(p.y-17.)/4.),.0,1.);
      vec3 rate=6.*u*(1.-u)/vec3(10.18,4.3,4.);
      vec3 gate=u*u*(3.-2.*u);
      float dx=-sign(p.x+207.81)*rate.x*gate.y*(1.-gate.z);
      float dz=(1.-gate.x)*(rate.y-rate.z);
      float h=.078*sin(a)+.041*cos(b)+.053*sin(c)+.032*sin(d);
      v.yz+=vec2(dx,dz)*h;
      v+=boil*vec3(h,
        dot(slopes,vec4(2.07,-.71,3.86,5.19)),dot(slopes,vec4(1.73,4.68,-2.08,.91)));
    }
    return ocean(p,t,v);
  }
  vec3 swell(vec2 p){return swellAt(p,airClock.x);}
`
const common=skyParams+flowSource+contactSource+wakeSource+`
  varying vec3 vSurface;
  varying float vDown;
`
const vertexShader=common+`
  uniform vec2 pad;
  void main(){
    vec2 p=position.xz;
    float upstream=step(.51,position.y);
    if(upstream<.5){
      p+=pad;
      p.x=max(-213.,p.x);
    }
    vec3 r=swell(p);
    vec4 wake=disturbance(p);
    float h=riverHeight(p.x)+r.x+.016*wake.a;
    vSurface=vec3(p.x,h,p.y);
    vec4 view=viewMatrix*vec4(vSurface,1.);
    vDown=-view.z;
    gl_Position=projectionMatrix*view;
  }
`

const fragmentShader=common+shoalSource+heavens+depthSource+sunSource+caustics+rings+reprojection+compositeMotion+`
  uniform sampler2D bottom;
`+interfaceOptics+`
  void main(){
    vec3 p=vSurface;
    vec2 uv=gl_FragCoord.xy*texel;
    float d=texture2D(cameraDepth,uv).r;
    float depth=perspectiveDepth(uv,d)-vDown;
    if(depth<-.001)discard;
    vec3 ray=p-cameraPosition;
    float dist=length(ray);
    ray/=max(.001,dist);
    if(p.x< -213.&&cameraPosition.y<28.87+moisture.z&&cameraPosition.x> -213.01)discard;
    float flow=current(p.xz);
    float time=airClock.x;
    float windy=min(1.,.32+.41*windFlux.z);
    // Flow advection is local and periodic, so a river bend never stretches
    // the field indefinitely as the simulation advances.
    vec2 eddy=texture2D(worldNoise,p.xz*.014-vec2(time*.0013,0.)).ga-.5;
    vec2 p1=p.xz*vec2(.086,.192)+eddy*.044-vec2(.023,.007)*time;
    vec2 p2=p.zx*vec2(.213,.13)+eddy*.017-vec2(-.008,.046)*time;
    vec3 noiseA=texture2D(worldNoise,p1).gab-.5;
    vec3 noiseB=texture2D(worldNoise,p2).bag-.5;
    vec3 noiseC=texture2D(worldNoise,p.xz*vec2(.264,.41)+eddy*.013-vec2(.081,.014)*time).gab-.5;
    vec4 wake=disturbance(p.xz);
    vec2 wading=contactAt(p.xz).gb;
    vec3 waves=swell(p.xz);
    float beach=smoothstep(170.,250.,p.x);
    // At grazing angles one pixel spans many metres of open water.
    // Replace unresolved wave trains with the slope of longer, crossing
    // wind fronts. Bend their crests with the same eddies as the breakers.
    vec2 seaDx=dFdx(p.xz),seaDy=dFdy(p.xz);
    float footprint=max(dot(seaDx,seaDx),dot(seaDy,seaDy));
    float offing=beach*smoothstep(83.,387.,dist);
    vec2 slope=waves.yz*(1.-(.78-.333*beach)*smoothstep(26.,176.,dist));
    if(beach>.02){
      vec2 openSea=texture2D(worldNoise,p.xz*vec2(.0127,.019)+time*vec2(-.0029,.0008)).ga-.5;
      vec2 windChop=texture2D(worldNoise,p.xz*vec2(.026,.008)+openSea*.054-time*vec2(.0091,.0)).ba-.5;
      float pressure=.77+.39*openSea.x+.44*windy+.43*airClock.z;
      slope+=(openSea*.217+windChop*.406)*beach*pressure*(1.-smoothstep(138.,481.,dist));
      if(offing>.001){
        mat2 axes=mat2(.00418,.00149,-.00169,.00307);
        vec2 coord=axes*p.xz+vec2(.00138,-.00103)*time;
        vec3 gust=textureGrad(worldNoise,coord,axes*seaDx,axes*seaDy).gba-.5;
        vec2 rip=gust.yx+.386*eddy;
        vec2 train=coord.yx*vec2(3.43,5.86)+rip*.042+vec2(.0024,.006)*time;
        vec2 crossSea=textureGrad(worldNoise,train,(axes*seaDx).yx*vec2(3.43,5.86),(axes*seaDy).yx*vec2(3.43,5.86)).ag-.5;
        float alive=1.-smoothstep(8.,236.,footprint);
        vec2 glint=.067*gust.zx+.212*crossSea+.079*eddy+.169*windChop.xy;
        slope=slope*(1.-offing*(.651+.298*(1.-alive)))+
          glint*offing*pressure*(.351+.391*alive+.779*gust.y);
      }
    }
    float damp=1.-.81*smoothstep(26.,135.,dist);
    slope+=(noiseA.xy+.61*noiseB.yx+.351*noiseC.yz)*(.149+.061*flow+.094*beach)*windy*damp;
    slope+=wake.xy*.168;
    slope+=wading.y*(noiseC.zy*.61+noiseB.xy*.53);
    if(moisture.y>.006 && dist<39.){
      slope+=.32*moisture.y*(raindrops(p.xz*2.7)+raindrops(p.zx*3.86+41.))*damp;
    }
    vec3 normal=normalize(vec3(-slope.x,1.,-slope.y));
    if(diving>.5)normal=-normal;
    float waterDepth=clamp(depth*max(.06,abs(ray.y)),0.,14.);
    vec3 shaft=p;
    shaft.xz+=(.429*eddy+.17*noiseA.xy+.087*noiseB.xz)*smoothstep(.0,1.9,waterDepth);
    float sun=softShadow(shaft,dist,waterDepth)*cloudSun(shaft);
    float waveSize=.21*flow+.13*beach+.24*wake.w;
    float n=texture2D(worldNoise,p.xz*.022).a;
    float shore=beach>.021?reefLine(p.xz):16.;
    float lee=1.-smoothstep(.0,10.6,shore);
    float crest=waves.x+.741*waves.y;
    float breaker=beach*smoothstep(.173,.427,crest+(n-.49)*.42+airClock.z*.017);
    breaker*=1.-smoothstep(117.,318.,dist);
    float silt=min(1.,wake.b*.601+.268*moisture.z);
    vec3 transmitted;
    float fresnel=waterBoundary(ray,normal,diving>.5,transmitted);
    vec3 optical=diving>.5?vec3(uv,depth):riverBed(uv,p,ray,transmitted,depth,dist);
    vec2 sampleUV=optical.xy;
    float through=optical.z;
    vec3 sand=textureLod(bottom,sampleUV,0.).rgb;
    if(diving<.5&&through<8.&&dist<31.){
      vec3 bed=fromDepth(sampleUV,texture2D(cameraDepth,sampleUV).r);
      float fade=1.-smoothstep(19.,31.,dist);
      float halo=refractedLight(bed,time,max(.0,p.y-bed.y));
      sand*=1.+halo*vec3(.69,.921,1.04)*sun*fade*airClock.y;
    }
    vec3 light=mix(vec3(.052,.126,.118),vec3(.021,.116,.153),beach);
    light=mix(light,vec3(.249,.149,.063),silt);
    vec4 sky=valleyLight(p);
    vec3 up=vec3(0.,1.,0.);
    vec3 tint=skyTint(up,sky);
    vec3 indirect=.088*zenith+.042*horizon+.088*indirectLight(bentSky(up,sky));
    float shafts=.621+.271*n+.294*noiseA.g+.19*eddy.y;
    vec3 scatter=light*((.239*airClock.y+.86*indirect)*tint+.17*sunPower*(.083+shafts*sun)+.126*airClock.w);
    // Entrained air and suspended grit colour the shallows even behind
    // the crest. In the troughs the light travels through clearer water.
    float aerated=beach*clamp(.238*breaker+lee*(.557+.488*eddy.x),0.,1.);
    scatter*=1.-beach*(.183+.389*eddy.y);
    scatter+=vec3(.035,.211,.186)*aerated*(tint*indirect*1.15+.239*sun*sunPower+.27*airClock.y);
    vec3 extinction=mix(vec3(.974,.703,.667),vec3(.62,.247,.213),beach)*(1.+silt*2.36);
    vec3 transmission=exp(-extinction*min(21.,max(.0,through))*.927);
    vec3 colour=sand*transmission+scatter*(1.-transmission);
    // Keep refracted bed radiance, direct sun and reflected radiance in the
    // linear lighting domain. Do not mix the transmitted image past the
    // critical angle. Absorption on the near side runs in the lens pass.
    float agitation=clamp(.24*waveSize+.371*moisture.y+.227*wake.a,.0,1.);
    float rough=.104+.188*agitation+.059*smoothstep(18.,96.,dist);
    vec3 r=reflect(ray,normal);
    vec3 reflectedSpeed;
    vec3 mirror=waterReflection(p,r,dist,rough,scatter,extinction,reflectedSpeed);
    if(diving>.5&&fresnel<.99999)colour=airBeyond(uv,p,transmitted,depth);
    colour=mix(colour,mirror,fresnel);
    if(diving<.5){
      float lobe=directGGX(normal,-ray,sunDirection,max(.122,rough),.02037);
      float diffuseGlints=directGGX(normal,-ray,sunDirection,.287+.132*agitation,.02037);
      colour+=sun*sunPower*(.46*lobe/(1.+.204*lobe)+.133*min(diffuseGlints,1.15));
    }
    // A wet meniscus shades the object edge. The thickness of the film
    // is measured along the transmitted ray so that grazing views don't
    // stretch a thin line up a root or a leg.
    float gap=min(through,depth*dist/max(.01,vDown));
    float touching=1.-smoothstep(.006,.079,gap);
    float nearEdge=1.-smoothstep(.011,.082+.086*waveSize,gap);
    colour*=1.-touching*.357;
    float foamTime=fract(time*.159);
    vec2 phase=vec2(.185,.021)*flow;
    vec2 baseFoam=p.xz*vec2(.066,.121)+eddy*.025;
    vec2 front=baseFoam-phase*foamTime;
    vec2 back=baseFoam-phase*fract(foamTime+.5);
    float crossfade=abs(foamTime*2.-1.);
    vec3 foam=mix(texture2D(worldNoise,front).gab,texture2D(worldNoise,back).gab,crossfade);
    // Folds stretched along the flow carry rafts of distinct bubbles.
    // The two advection clocks hide their own wrap at zero weight.
    vec2 skew=foam.zx*.014;
    vec2 salt=mix(texture2D(worldNoise,front*vec2(2.93,2.38)+skew).br,
                  texture2D(worldNoise,back*vec2(2.93,2.38)+skew).br,crossfade);
    float lace=smoothstep(.633,.911,foam.r+foam.g*.166)*smoothstep(.411,.816,foam.b+.29*(salt.x-.5));
    float meniscus=nearEdge*smoothstep(.397,.764,n+foam.z*.53-.244);
    float jets=smoothstep(.57,.846,foam.z+.34*noiseC.y+.27*noiseA.z);
    float cap=.371*wake.w*max(0.,.97+1.93*noiseC.z);
    float coverage=.414*lace+meniscus*.294+.163*jets*smoothstep(.482,.686,n);
    float bubbles=smoothstep(.583,.893,salt.x+salt.y*.627-.316+coverage*.346);
    float froth=clamp(cap+coverage*(.053+1.57*bubbles)*(.384+.481*flow+.179*moisture.y),0.,.87);
    if(beach>.021){
      // A breaker runs in from the shelf. The shore distance bends its
      // foam around points and through the arch. The advancing stripe
      // leaves a much less coherent layer behind it during the backwash.
      float roll=sin(.421*p.x+.134*p.z+1.93*time+1.1*(eddy.x-.32));
      float shoal=1.-smoothstep(.021,.473,min(gap,.13+waterDepth));
      float wash=max(lee,shoal*.8);
      float chop=clamp(.56+.31*roll+.417*waves.x+.88*waves.y+.12*airClock.z,.0,1.);
      vec2 swash=p.xz+vec2(.816,.131)*time+eddy*1.47;
      vec3 surge=texture2D(worldNoise,swash*vec2(.021,.036)).gab;
      float pockets=surge.x+.518*(surge.y-.5)+.357*(surge.z-.5);
      float swashDistance=shore+(surge.z-.5)*.903+1.32*(surge.y-.5)+2.32*(surge.x-.5);
      float torn=1.-smoothstep(.21,1.836+.76*chop,swashDistance);
      float run=1.-smoothstep(.04,1.02,abs(swashDistance-1.08-chop*2.186));
      float curve=smoothstep(.428,.876,pockets+.871*breaker-.29);
      float swirls=smoothstep(.391,.776,pockets+.12*chop+.14*surge.z);
      float base=wash*(.207+.353*chop)*swirls;
      float windward=smoothstep(.136,.742,pockets+eddy.x*.812+eddy.y*.394);
      // Patches of blown spume survive farther out than the breaking
      // crest. Their coverage follows slope and wind and fades below a pixel.
      float steepSea=.37*waves.x+.797*waves.y+.67*surge.x+.313*surge.y+.142*airClock.z;
      float spray=smoothstep(.669,.873,steepSea)*smoothstep(.417,.631,foam.y+eddy.x*.541);
      froth=max(froth,(.409+.213*airClock.z)*spray*offing*(1.-smoothstep(2.,57.,footprint)));
      float blueWater=breaker*(.201+.319*airClock.z)*curve*windward;
      float buildup=max(blueWater,max(torn*(.368+.532*chop),.339*shoal)+run*swirls*.45+base);
      if(buildup>.012){
        vec2 stretch=(swash+surge.yz*.97+noiseA.yx*.37)*vec2(.107,.226);
        float cells=membranes(stretch);
        float filament=membranes(stretch.yx*vec2(1.29,3.83)+vec2(.031,.158)*time);
        float web=.63*cells+.382*filament+.336*(salt.x-.5);
        web=mix(web,.416,smoothstep(82.,201.,dist));
        float holes=smoothstep(.172,.766,web+.56*(pockets-.492)+.464*(buildup-.42));
        float pieces=smoothstep(.317,.639,web+.131*(surge.z-.423));
        float coverage=buildup*(.113+.931*holes+.22*pieces);
        froth=max(froth,beach*min(.92,coverage));
      }
    }
    colour*=1.-.47*wading.x;
    float collar=wading.y*(.46+.47*noiseB.z+.56*noiseC.y+.38*foam.g);
    froth=clamp(froth+collar*(.41+.38*flow),0.,.89);
    vec3 foamLight=(.135*horizon+.44*zenith)*tint+.215*sun*sunPower;
    foamLight+=beach*(.193*zenith+.174*horizon)*tint;
    colour=mix(colour,foamLight*(.934+.47*noiseB.x),froth);
    if(p.x< -185.){
      // A broken apron of bubbles forms under the falls, then fans out
      // downhill and reconnects with the narrow streaks in the current.
      float basin=plunge(p.xz);
      float rim=smoothstep(-223.,-213.,p.x)*(1.-step(-213.,p.x));
      // On the rim the current is fast and threads pass over the lip.
      // Below the falls the flow breaks up at the base of the two
      // cataracts. Use bubble filaments from the spare contact page.
      vec2 washing=p.xz*vec2(.068,.135)-vec2(.112,.019)*time;
      washing.y+=basin*.137*eddy.x;
      vec3 foamVein=texture2D(worldNoise,washing*.378+noiseA.yx*.038).gab;
      vec3 milk=texture2D(worldNoise,washing*1.243+foamVein.zx*.051).gab;
      float bloom=.421*foamVein.x+.317*foamVein.y+.186*milk.y+.076*milk.z;
      float volume=max(basin,rim);
      vec2 riverSpace=p.xz-vec2(1.37,.251)*time;
      vec2 bent=riverSpace+foamVein.yz*1.124+eddy*1.88+noiseB.xy*.158;
      float cream=membranes(bent*vec2(.081,.327));
      float ripple=membranes((bent.yx+milk.rg*.423)*vec2(.395,.567));
      float sheets=smoothstep(.246,.732,bloom+.671*(cream-.42)+.253*(ripple-.391)+.33*(milk.y-.43));
      float thickness=smoothstep(.164,.827,bloom+.197*noiseB.x+.17*volume);
      float depthHue=smoothstep(.21,.56,milk.x+.176*noiseB.z+.129*milk.z);
      float crest=clamp(sheets*.746+.319*thickness+.31*smoothstep(.021,.196,waves.x),0.,1.);
      float churn=smoothstep(.041,.736,volume);
      float impact=smoothstep(.292,.873,basin+.189*(foamVein.z-.5));
      float toe=(1.-smoothstep(.21,1.344,gap))*impact;
      impact=clamp(impact+.374*toe,.0,1.);
      vec3 aerated=mix(vec3(.019,.098,.113),vec3(.068,.287,.253),depthHue)*(.043+.957*airClock.y);
      colour=mix(colour,aerated,(.124+.317*cream+.139*impact)*churn);
      vec3 pale=(mix(zenith*.681,horizon*.769,.49)*tint+sunPower*sun*.151)*vec3(.909,.994,1.064);
      float share=volume*thickness*(.113+crest*1.04+impact*.344)*(.956-.27*rim);
      float aeration=clamp(.313+.383*cream+.43*milk.z+.24*ripple+.387*toe,0.,1.);
      share=max(share,impact*aeration);
      pale+=impact*(.31*zenith+.163*horizon)*mix(tint,vec3(1.),.252);
      colour=mix(colour,pale*(.662+.651*milk.z),clamp(share,0.,.982));
      colour=mix(colour,sand,toe*.913);
    }
    colour=mix(sand,colour,smoothstep(.0,.022,depth));
    // The strongest contributor follows its own previous position. The
    // stream glides over a still bed, while a wading foot and its virtual
    // reflection can move in an entirely different direction.
    vec3 speed=vec3(.0,.0,1.);
    if(enableHistory>.5){
      vec2 drift=-vec2(.446,.0276)*flow*frameInterval;
      drift+=vec2(.816,.131)*beach*smoothstep(.07,.53,froth)*frameInterval;
      float dy=swellAt(p.xz+drift,time-frameInterval).x-waves.x;
      speed=pixelMotion(p,vec3(drift.x,dy,drift.y));
      vec2 fromBed=speed.xy;
      float clear=(1.-fresnel)*transmission.g*(1.-froth);
      if(diving<.5&&clear>.063&&dist<57.){
        vec3 hit=fromDepth(sampleUV,textureLod(cameraDepth,sampleUV,.0).r);
        vec3 delta=textureLod(displacement,sampleUV,.0).xyz;
        vec3 bed=pixelMotion(hit,delta);
        fromBed=mix(speed.xy,bed.xy,step(.001,bed.z)*smoothstep(.063,.81,clear));
      }
      float mirrorShare=reflectedSpeed.z*(1.-froth)*smoothstep(.053,.761,fresnel);
      speed.xy=mix(fromBed,reflectedSpeed.xy,mirrorShare);
    }
    historyMotion=vec4(speed,.0);
    // Alpha tags the water for temporal rejection. This is an opaque pass.
    gl_FragColor=vec4(max(colour,vec3(.0)),0.);
  }
`

function sheet(){
  const vertices:number[]=[],triangles:number[]=[]
  const grid=(n:number,sample:(u:number,v:number)=>void)=>{
    const start=vertices.length/3
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
      sample(i/n,j/n)
      if(i<n&&j<n){
        const p=start+j*(n+1)+i
        triangles.push(p,p+n+1,p+1,p+1,p+n+1,p+n+2)
      }
    }
  }
  const span=(u:number)=>{
    const s=2*u-1
    return s*(28+93*s**2+1433*s**8)
  }
  grid(246,(u,v)=>vertices.push(span(u),0,span(v)))
  grid(81,(u,v)=>vertices.push(fallsX-105.01+105*u,1,-93+171*v))
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setIndex(triangles)
  return g
}

const forward=new T.Vector3(),level=new T.Vector3(0,1,0),tip=new T.Vector3()
const clip=new T.Plane(),plane=new T.Vector4(),corner=new T.Vector4()

export class River {
  mesh:T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  wakes:Wakes
  mirror=new T.PerspectiveCamera()
  stagger=false
  private reuse=false
  invalidate(){this.reuse=false}
  private previous=new T.Vector3()
  private orientation=new T.Quaternion()
  private disk:T.IUniform<number>
  private side=0
  reflection=new T.WebGLRenderTarget(1,1,{count:3,type:T.HalfFloatType,generateMipmaps:true,
    minFilter:T.LinearMipmapLinearFilter,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
  uniforms={
    reflected:{value:this.reflection.texture},
    mirrorMotion:{value:this.reflection.textures[1]},
    motionAge:{value:1},
    mirrorDepth:{value:this.reflection.depthTexture},
    waterDetail:{value:1},
    mirrorWeight:{value:1},
    mirrorHeight:{value:0},
    mirrorClip:{value:new T.Matrix4()},
    mirrorWorld:{value:new T.Matrix4()},
    pad:{value:new T.Vector2()},
    diving:{value:0},
    bottom:{value:null as T.Texture|null},
    cameraDepth:{value:null as T.Texture|null}
  }
  constructor(sky:Sky,lighting:Sunlight,contacts:ContactField){
    this.reflection.textures[1].generateMipmaps=false
    this.reflection.textures[1].minFilter=T.LinearFilter
    // Match the layout used by the single-sample quality tiers. These
    // normal writes warm their material pipelines on the first reflection.
    const surface=this.reflection.textures[2]
    surface.type=T.UnsignedByteType
    surface.name='Reflected normal, roughness, reflectance'
    surface.minFilter=surface.magFilter=T.NearestFilter
    surface.generateMipmaps=false
    this.disk=sky.params.sunDisk
    this.mirror.layers.enable(2)
    const wakes=this.wakes=new Wakes(sky)
    const uniforms={...sky.params,...this.uniforms,...lighting.params,...contacts.uniforms,
      field:{value:wakes.field}}
    const m=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,side:T.DoubleSide})
    this.mesh=new T.Mesh(sheet(),m)
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=3
  }
  update(w:World,c:T.PerspectiveCamera,events:Signal[]){
    this.wakes.update(w,c,events)
    const p=c.position
    const u=this.uniforms
    u.pad.value.set(Math.round(p.x*4)/4,Math.round(p.z*4)/4)
    const level=waterLevel(p.x,w.weather.flood)
    u.mirrorHeight.value=level
    const h=p.y-level
    const offset=Math.min(Math.abs(p.z-riverZ(p.x)),Math.max(0,226-p.x))
    const local=surface(p.x,p.z,w.time,w.weather.flood)
    u.diving.value=p.y<local?1:0
    if(this.side!==u.diving.value)this.reuse=false
    this.side=u.diving.value
    const above=h*(this.side?-1:1)
    const open=smooth(168,237,p.x)
    u.mirrorWeight.value=(1-smooth(31+31*open,67+37*open,above))*(1-smooth(46,102,offset))*smooth(.014,.153,above)
  }
  reflect(renderer:T.WebGLRenderer,scene:T.Scene,c:T.PerspectiveCamera,scale:number){
    const u=this.uniforms
    if(u.mirrorWeight.value<=.004){u.mirrorWeight.value=0;this.reuse=false;return}
    // Project the previous planar reflection with its own view matrix. Keep
    // waves, foam and silt live. Never skip two frames or a rapid turn.
    if(this.stagger&&this.reuse&&c.position.distanceToSquared(this.previous)<.067&&
      1-Math.abs(c.quaternion.dot(this.orientation))<.00031){
      this.reuse=false
      u.motionAge.value=0
      return
    }
    u.motionAge.value=1
    this.previous.copy(c.position)
    this.orientation.copy(c.quaternion)
    this.reuse=true
    const h=u.mirrorHeight.value,m=this.mirror
    const canvas=renderer.domElement
    this.reflection.setSize(Math.ceil(canvas.width*scale),Math.ceil(canvas.height*scale))
    c.getWorldDirection(forward)
    m.position.copy(c.position)
    m.position.y=2*h-c.position.y
    m.up.setFromMatrixColumn(c.matrixWorld,1).reflect(level)
    tip.copy(forward).reflect(level).add(m.position)
    m.lookAt(tip)
    m.fov=Math.min(105,c.fov*1.115)
    m.aspect=c.aspect
    m.near=c.near
    m.far=254
    m.updateMatrixWorld()
    m.updateProjectionMatrix()
    // Clip the opposite half-space. Looking up from below the water can
    // reveal the river bed in total internal reflection.
    clip.set(level,-h)
    if(this.side)clip.negate()
    clip.constant+=.036
    clip.applyMatrix4(m.matrixWorldInverse)
    plane.set(clip.normal.x,clip.normal.y,clip.normal.z,clip.constant)
    corner.set(Math.sign(plane.x),Math.sign(plane.y),1,1).applyMatrix4(m.projectionMatrixInverse)
    const denom=plane.dot(corner)
    if(denom<=.001){u.mirrorWeight.value=0;this.reuse=false;return}
    plane.multiplyScalar(2/denom)
    const e=m.projectionMatrix.elements
    e[2]=plane.x
    e[6]=plane.y
    e[10]=plane.z+1
    e[14]=plane.w
    m.projectionMatrixInverse.copy(m.projectionMatrix).invert()
    u.mirrorClip.value.multiplyMatrices(m.projectionMatrix,m.matrixWorldInverse)
    u.mirrorWorld.value.multiplyMatrices(m.matrixWorld,m.projectionMatrixInverse)
    // Solar energy is integrated by the water BRDF. Exclude the bright
    // sun disc from the mirrored sky to avoid counting the source twice.
    const update=renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate=false
    this.disk.value=0
    renderer.setRenderTarget(this.reflection)
    try{renderer.render(scene,m)}
    finally{this.disk.value=1;renderer.shadowMap.autoUpdate=update}
  }
}
