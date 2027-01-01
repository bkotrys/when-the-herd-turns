import * as T from 'three'
import { skyField, SkyLight } from './skylight.ts'
import { Penumbra } from './penumbra.ts'
import { cloudLookup, Insolation } from './insolation.ts'
import { clouds } from './clouds.ts'
import { upperAir } from './firmament.ts'
import type {weatherMaps} from './weather-maps.ts'
import { Range, rangeShader } from './range.ts'
import { Radiance } from './radiance.ts'
import { Atmosphere, clearAir } from './atmosphere.ts'
import { mix, smooth } from '../math.ts'
import type { World } from '../sim/world.ts'

export const skyParams=rangeShader+cloudLookup+skyField+`
uniform sampler2D worldNoise;
uniform float reliefDetail;
uniform vec3 sunDirection;
uniform float sunDisk;
uniform vec3 sunPower;
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec4 airClock;
uniform vec4 windFlux;
uniform vec2 windTravel;
uniform vec4 moisture;
`

export const dome=clearAir+`
vec3 skyDome(vec3 dir){
  float up=clamp(dir.y,0.,1.);
  float light=airClock.y;
  float storm=airClock.z;
  vec3 gradient=mix(horizon,zenith,pow(smoothstep(-.014,.742,up),.35));
  // Rain removes airborne dust. In clear weather keep the blue
  // molecular component distinct from the white aerosol aureole.
  float particles=.216+.294*moisture.w+.158*(1.-smoothstep(.056,.196,solarPath.y));
  vec3 incident=airRadiance(dir,particles)*vec3(12.1,14.4,17.62);
  // Expose the sky for its scattered light. The direct disc is a
  // separate emitter. Preserve chroma in the bright forward lobe.
  float brightness=dot(incident,vec3(.2126,.7152,.0722));
  float glare=max(.0,brightness-.398);
  incident*=(brightness-glare+glare/(1.+1.476*glare))/max(.00001,brightness);
  // Overcast light loses its directionality in the lower cloud layer.
  // Keep the cool airglow and scattered moonlight as the sun sets.
  float direct=smoothstep(-.12,.155,solarPath.y);
  float veil=(1.-.944*storm);
  vec3 colour=gradient*(1.-.874*direct*veil)+incident*veil+
    vec3(.064,.112,.187)*light*pow(1.-up,4.);
  float gap=pow(max(.0,dot(dir,sunDirection)),5.);
  return colour+storm*light*vec3(.39,.303,.189)*gap;
}
`
// The same low haze attenuates the direct view and the rays leaving the
// river surface. The colour of long paths approaches the sky at that
// angle. Shorter paths retain the local light of the forest and valley.
export const veil=`
// Wind shears falling rain below the deck. Separate the air in between
// showers from denser columns. Use the same positions and partial cells
// when looking across the valley and into its reflection.
vec3 shower(vec3 c,vec3 origin,vec3 ray,float travel){
  float rain=smoothstep(.316,.91,airClock.z);
  float limit=min(862.,travel);
  if(limit<=94.||rain<=.001)return c;
  float spread=.0;
  float mass=.0;
  vec2 shear=vec2(.127,.045)+.031*windFlux.xy;
  vec2 wind=vec2(1.71,.427)*airClock.x;
  vec2 advect=wind*.61+.39*windTravel;
  float t=94.;
  for(int i=0;i<13;i++,t+=60.){
    if(t>=limit)break;
    vec3 p=origin+ray*(t+30.);
    if(p.y>382.||p.y< -62.)break;
    vec2 uv=p.xz+(p.y-316.)*shear-advect;
    vec3 drops=textureLod(worldNoise,uv*.000639+.364,.28).gab;
    float cell=smoothstep(.489,.729,drops.x+.116*(drops.y-.5)+.114*(drops.z-.5));
    float path=min(60.,limit-t);
    float base=(1.-smoothstep(219.,383.,p.y))*(1.-smoothstep(612.,862.,t));
    float amount=path*base*cell;
    mass+=amount;
    spread+=amount*(.49+.42*drops.y+.176*drops.z);
  }
  if(mass<.002)return c;
  float facing=max(.0,dot(ray,sunDirection));
  float skyLight=mix(.473,.814,smoothstep(.563,.928,spread/mass));
  vec3 colour=mix(zenith*.71,horizon,skyLight*(1.-.714*smoothstep(.079,.621,ray.y)));
  colour+=sunPower*(.017+.127*pow(facing,14.))+.18*vec3(.59,.78,1.)*airClock.w;
  float opacity=1.-exp(-mass*rain*.00142);
  return mix(c,colour,opacity);
}
// Integrate cloud fragments lying between the spurs. The same world-space
// quadrature points are shared by every depth on a ray. A changing depth
// only changes the path length inside the last cell, never the fog already
// crossed by the light.
vec3 foothillMist(vec3 c,vec3 origin,vec3 ray,float travel){
  float dawn=(1.-smoothstep(.15,.472,sunDirection.y))*airClock.y;
  float moistureHere=(.17+.73*moisture.x+.73*airClock.z)*(.48+.52*airClock.y);
  if(travel<=51.)return c;
  c=shower(c,origin,ray,travel);
  float mass=0.;
  float t=51.,width=18.;
  for(int i=0;i<8;i++){
    float slice=min(width,travel-t);
    vec3 p=origin+ray*(t+.5*width);
    if(p.y>72.&&ray.y>=.0||p.y< -6.&&ray.y<.0)break;
    vec2 uv=p.xz*vec2(.00119,.00183)-windTravel*.00049+vec2(.00019,-.00039)*p.y;
    vec3 flow=textureLod(worldNoise,uv,.61).gab;
    float lower=11.2+smoothstep(149.,227.,-p.x)*26.;
    float level=lower+28.4*(flow.x-.427)+6.1*(flow.y-.5);
    float thickness=1.53+3.18*flow.x;
    float blur=width*ray.y;
    float inverse=inversesqrt(thickness*thickness+.113*blur*blur);
    float sheet=(p.y-level)*inverse;
    float bank=smoothstep(.401,.703,flow.x+.377*(flow.y-.5)+.197*(flow.z-.5));
    mass+=slice*bank*thickness*inverse*exp2(-sheet*sheet);
    if(t+width>=travel)break;
    t+=width;
    width*=1.243;
  }
  if(mass<.002)return c;
  float facing=max(.0,dot(ray,sunDirection));
  float opacity=1.-exp(-mass*moistureHere*(.00406+.0028*dawn+.0037*airClock.z));
  vec3 fog=mix(horizon*.877,zenith*.691,.316);
  fog+=sunPower*(.031+.041*pow(facing,4.)+.091*pow(facing,45.))*cloudSun(origin+ray*126.);
  return mix(c,fog,opacity);
}
// Integrate an exponential density profile along the actual sightline.
// The air over the ridge is clearer than the humid floor of the valley.
float heightProfile(float a,float b){
  float lo=max(.0,min(a,b))*.0186;
  float difference=(max(.0,max(a,b))*.0186-lo);
  float average=difference<.001?1.-.5*difference:(1.-exp(-difference))/difference;
  return mix(.229,1.,exp(-lo)*average);
}
  vec3 valleyAir(vec3 light,vec3 sky,vec3 ray,float travel,float airMass){
    float storm=airClock.z;
    float distant=smoothstep(.0,76.,travel);
    // Keep falling rain distinct from saturated air in the distance.
    // The nearest stand has clear silhouettes, even in a downpour.
    float downpour=storm*mix(.00021,.00134,smoothstep(12.,112.,travel));
    float density=(.000173+.001052*distant+downpour+moisture.w*.0011)*airMass;
    vec3 relative=mix(vec3(.924,.995,1.116),vec3(1.),.754*storm);
    vec3 through=exp(-relative*density*max(.0,travel-2.7));
    float facing=clamp(dot(ray,sunDirection),0.,1.);
    vec3 diffuse=mix(horizon*.754,zenith,.57)*(1.+airClock.w*.42);
    diffuse+=sunPower*(.006*pow(facing,6.)+.021*pow(facing,53.));
    float luminance=dot(sky,vec3(.2126,.7152,.0722));
    vec3 multiple=sky/(1.31+1.12*luminance);
    vec3 scattered=mix(diffuse,multiple,.487*smoothstep(29.,276.,travel)*(1.-.31*storm));
    float coast=smoothstep(252.,1180.,travel)*(1.-smoothstep(.012,.26,abs(ray.y)));
    scattered=mix(scattered,sky,coast);
    return mix(scattered,light,through);
  }
`
export const heavens=clouds+dome+veil+upperAir+`
vec3 skyView(vec3 dir){
  vec3 colour=skyDome(dir);
  float light=airClock.y;
  float storm=airClock.z;
  float up=max(0.,dir.y);
  float sun=clamp(dot(dir,solarPath.xyz),0.,1.);
  float over=iceVeil(dir,up);
  float sunset=(1.-smoothstep(.055,.242,solarPath.y))*light;
  vec3 high=horizon*mix(vec3(1.27),vec3(1.78,1.211,.903),sunset);
  high+=sunPower*(.051+.122*pow(sun,7.))*(1.-storm);
  colour=mix(colour,high,over);
  // Match the angular solar radius used to filter shadows. The planar
  // reflection omits the disc since the water BRDF already reflects it.
  float dist=length(dir-solarPath.xyz);
  float pixel=clamp(fwidth(dist)*.64,.00016,.0036);
  float disc=1.-smoothstep(.00465-pixel,.00465+pixel,dist);
  vec3 solar=sunPower*(disc*29.+pow(sun,1916.)*.137+pow(sun,533.)*.047);
  colour+=solar*sunDisk*smoothstep(-.015,.009,solarPath.y)*(1.-over)*(1.-smoothstep(.21,.917,storm));
  float lunarDistance=length(dir+solarPath.xyz);
  float lunarPixel=clamp(fwidth(lunarDistance)*.64,.00016,.0036);
  if(lunarDistance<.31&&light<.71){
    float full=1.-smoothstep(.00453-lunarPixel,.00453+lunarPixel,lunarDistance);
    float limb=sqrt(max(.0,1.-pow(lunarDistance/.00453,2.)));
    float tint=textureLod(worldNoise,(dir.xy+solarPath.xy)*11.+.372,.0).g;
    float moon=full*(2.+limb*1.46+tint*2.7)*sunDisk;
    float halo=.114*exp(-16.*lunarDistance)+.45*exp(-97.*lunarDistance);
    colour+=vec3(.55,.728,1.)*(moon+halo)*(1.-over)*(1.-storm*.83)*(1.-smoothstep(.02,.71,light));
  }
  float footprint=length(dFdx(dir));
  if(light<.37&&up>.05){
    float open=(1.-over)*(1.-smoothstep(.0,.37,light))*(1.-smoothstep(.37,.99,storm));
    colour+=starlight(dir,up,footprint)*open;
  }
  return cloudsAbove(cameraPosition,dir,colour+vec3(.31,.43,.72)*airClock.w*(.2+.63*over));
}
`

function makeSky(sky:Sky){
  const m=new T.ShaderMaterial({
    uniforms:sky.params,side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 vRay;
      void main(){
        vRay=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;
      }
    `,
    fragmentShader:skyParams+heavens+`
      varying vec3 vRay;
      void main(){
        gl_FragColor=vec4(skyView(normalize(vRay)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
  const box=new T.Mesh(new T.BoxGeometry(2,2,2),m)
  box.frustumCulled=false
  box.renderOrder=502
  return box
}

const temp=new T.Vector3(),forward=new T.Vector3()
const base=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3()
const upright=new T.Vector3(0,1,0)
const moon=new T.Color('#98bafa')
const ambient=new T.Color()
const noonSky=new T.Color(.146,.354,.648),nightSky=new T.Color(.003,.007,.019)
const morningSky=new T.Color(.063,.188,.35)
const morningHaze=new T.Color(.516,.599,.626),noonHaze=new T.Color(.71,.854,1.04),nightHaze=new T.Color(.013,.029,.061)
const stormy=new T.Color(.245,.309,.327),gloom=new T.Color(.044,.094,.122)

export class Sky {
  sun=new T.DirectionalLight()
  penumbra=new Penumbra(this.sun)
  fill=new T.HemisphereLight('#d1e6ff','#c6ab86',1.05)
  scene:T.Scene
  range=new Range()
  radiance=new Radiance()
  air=new Atmosphere()
  insolation=new Insolation()
  skylight=new SkyLight()
  params={
    ...this.radiance.params,
    ...this.air.params,
    ...this.insolation.params,
    ...this.skylight.params,
    ...this.penumbra.params,
    ...this.range.uniforms,
    worldNoise:{value:new T.DataTexture()},
    densityVolume:{value:new T.Data3DTexture()},
    cloudVolume:{value:new T.Data3DTexture()},
    sunDirection:{value:new T.Vector3()},
    sunDisk:{value:1},
    sampleCount:{value:4},
    reliefDetail:{value:1},
    sunPower:{value:new T.Color()},
    zenith:{value:new T.Color()},
    horizon:{value:new T.Color()},
    airClock:{value:new T.Vector4()},
    windFlux:{value:new T.Vector4()},
    windTravel:{value:new T.Vector2()},
    moisture:{value:new T.Vector4()}
  }
  exposure=1.13
  ready:Promise<void>
  extent=37
  constructor(scene:T.Scene,renderer:T.WebGLRenderer){
    this.scene=scene
    this.insolation.bind(this.params)
    const lamp=this.sun
    lamp.castShadow=true
    lamp.shadow.mapSize.set(3072,3072)
    lamp.shadow.radius=1.81
    lamp.shadow.bias=-.000099
    lamp.shadow.normalBias=.026
    const d=this.extent
    Object.assign(lamp.shadow.camera,{left:-d,right:d,top:d,bottom:-d,near:.42,far:222})
    lamp.shadow.camera.updateProjectionMatrix()
    scene.add(makeSky(this),lamp,lamp.target,this.fill)
    scene.background=new T.Color('#85a5b4')
    this.ready=Promise.all([this.radiance.load(renderer,scene),this.air.load(renderer),this.weather(renderer)]).then(()=>{})
  }

  // Keep the texture objects shared by every material. Only generate the
  // periodic fields once, away from the render thread during model loading.
  private async weather(renderer:T.WebGLRenderer){
    const maps=await new Promise<ReturnType<typeof weatherMaps>>((resolve,reject)=>{
      const task=new Worker(new URL('./weather-worker.ts',import.meta.url),{type:'module'})
      task.onerror=e=>{task.terminate();reject(e)}
      task.onmessage=({data})=>{task.terminate();resolve(data)}
    })
    const noise=this.params.worldNoise.value,volume=this.params.densityVolume.value
    noise.image=maps.noise
    volume.image=maps.density
    volume.wrapR=T.RepeatWrapping
    const cloud=this.params.cloudVolume.value
    cloud.image=maps.cloud
    cloud.wrapR=T.RepeatWrapping
    for(const field of [noise,volume,cloud]){
      field.wrapS=field.wrapT=T.RepeatWrapping
      field.generateMipmaps=true
      field.magFilter=T.LinearFilter
      field.minFilter=T.LinearMipmapLinearFilter
      field.unpackAlignment=1
      field.needsUpdate=true
      renderer.initTexture(field)
    }
  }

  update(w:World,camera:T.PerspectiveCamera){
    const c=w.weather,p=this.params
    const light=c.light,high=smooth(.19,.62,c.sun)
    const storm=c.storm
    p.airClock.value.set(w.time,light,storm,c.flash)
    p.windFlux.value.set(c.windX,c.windZ,c.wind,c.ash)
    p.windTravel.value.set(c.travelX,c.travelZ)
    p.moisture.value.set(c.wet,c.rain,c.flood,c.ash)
    p.zenith.value.copy(morningSky).lerp(noonSky,high).lerp(gloom,.923*storm)
      .lerp(nightSky,1-light)
    p.horizon.value.copy(morningHaze).lerp(noonHaze,high).lerp(stormy,storm*.93)
      .lerp(nightHaze,1-light)
    const angle=.13-c.azimuth
    const altitude=c.sun-.0367*smooth(.0,.11,c.sun)*(1-smooth(.22,.491,c.sun))
    this.air.update(angle,altitude)
    const {transmission,diffuse}=this.air
    // Carry a single shadow camera across the sky in civil twilight,
    // after sunset and before the opposing moon becomes a direct source.
    const lunar=1-smooth(-.087,-.008,altitude)
    const azimuth=angle+lunar*Math.PI
    const pitch=Math.max(.012,Math.abs(altitude))
    const length=Math.sqrt(Math.max(.01,1-pitch*pitch))
    const s=p.sunDirection.value
    s.set(Math.sin(azimuth)*length,pitch,-Math.cos(azimuth)*length)
    this.scene.environmentIntensity=(.113+.149*light)*(.98-.448*storm)*(.411+.589*light)
    const key=this.sun
    key.color.setRGB(transmission.r,transmission.g*mix(.841,.99,high),transmission.b*mix(.671,.897,high))
    const gain=(5.56-.51*high)/Math.max(.69,transmission.r)
    const moonlight=.467*(1-smooth(-.231,-.087,altitude))
    if(moonlight>0)key.color.copy(moon)
    key.intensity=(moonlight+gain*(1-lunar))*(1-(.922-.297*light)*storm)
    p.sunPower.value.copy(key.color).multiplyScalar(key.intensity)
    // Keep cloud cover and reflected ground light in the existing HDRI
    // balance, but let the changing diffuse spectrum reach the shaded bank.
    ambient.copy(diffuse).multiplyScalar(.916/Math.max(.004,diffuse.b))
    this.fill.color.set('#bcdcf6').lerp(ambient,.294*(1-storm*.78)*light).lerp(moon,(1-light)*.47)
    this.fill.groundColor.set('#ac9870').lerp(gloom,1-light)
    this.fill.intensity=(1.11+.13*high)*(.248+.752*light)*(1-.288*storm)+c.flash*1.96
    this.radiance.update(this.scene,angle,this.fill)
    this.exposure=mix(2.42,1.138,light)*(.99+.12*storm)
    this.penumbra.update()
    this.center(camera,s)
  }

  private center(camera:T.PerspectiveCamera,n:T.Vector3){
    // Snap in the light's plane to keep a stationary trunk shadow stable
    // while the player walks or the camera bobs.
    camera.getWorldDirection(forward)
    forward.y=0
    const lamp=this.sun
    right.crossVectors(upright,n).normalize()
    up.crossVectors(n,right)
    const pixel=2*this.extent/lamp.shadow.mapSize.x
    base.copy(camera.position).addScaledVector(forward,13.4)
    base.y=Math.max(2,base.y-5)
    const x=Math.round(base.dot(right)/pixel)*pixel
    const y=Math.round(base.dot(up)/pixel)*pixel
    temp.copy(n).multiplyScalar(base.dot(n)).addScaledVector(right,x).addScaledVector(up,y)
    lamp.target.position.copy(temp)
    lamp.position.copy(temp).addScaledVector(n,111)
  }
}
