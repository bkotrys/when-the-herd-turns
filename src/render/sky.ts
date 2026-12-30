import * as T from 'three'
import { skyField, SkyLight } from './skylight.ts'
import { Penumbra } from './penumbra.ts'
import { cloudLookup, Insolation } from './insolation.ts'
import { density, clouds } from './clouds.ts'
import { Range, rangeShader } from './range.ts'
import { Radiance } from './radiance.ts'
import { clamp, hash, mix, smooth } from '../math.ts'
import type { World } from '../sim/world.ts'

// R is a continuously filtered random field. The other channels are periodic
// turbulence at different scales, shared by moss, clouds, wind and sediment.
function turbulence(){
  const n=384
  const pixels=new Uint8Array(n*n*4)
  const field=(x:number,y:number,r:number,seed:number)=>{
    const u=x*r,v=y*r,i=u|0,j=v|0
    const a=smooth(0,1,u-i),b=smooth(0,1,v-j)
    const ii=(i+1)%r,jj=(j+1)%r
    return mix(mix(hash(i,j,seed),hash(ii,j,seed),a),mix(hash(i,jj,seed),hash(ii,jj,seed),a),b)
  }
  for(let i=0;i<n*n;i++){
    const x=i%n,y=Math.floor(i/n)
    const u=x/n,v=y/n
    const k=field(u,v,17,75),fine=field(u,v,93,15)
    const rough=field(u,v,46,89)
    pixels[i*4]=Math.floor(hash(x,y,6)*256)
    pixels[i*4+1]=Math.floor(clamp(.51*field(u,v,6,104)+.246*k+.166*rough+.078*fine)*255)
    pixels[i*4+2]=Math.floor((fine*.698+rough*.302)*255)
    pixels[i*4+3]=Math.floor((k*.69+rough*.31)*255)
  }
  const map=new T.DataTexture(pixels,n,n,T.RGBAFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  return map
}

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

export const dome=`
vec3 skyDome(vec3 dir){
  float up=max(.0,dir.y);
  float mu=dot(dir,sunDirection);
  float nearSun=max(0.,mu);
  float glow=pow(nearSun,8.);
  float light=airClock.y;
  float storm=airClock.z;
  vec3 gradient=mix(horizon,zenith,pow(smoothstep(-.014,.742,up),.35));
  vec3 amber=sunPower*(.052*glow+.153*pow(nearSun,92.));
  return gradient+amber*(1.-storm*.83)+vec3(.113,.172,.252)*light*pow(1.-up,4.);
}
`
export const heavens=clouds+dome+`
vec3 skyView(vec3 dir){
  vec3 colour=skyDome(dir);
  float time=airClock.x;
  float light=airClock.y;
  float storm=airClock.z;
  float up=max(0.,dir.y);
  float sun=clamp(dot(dir,sunDirection),0.,1.);
  vec2 uv=dir.xz/(up+.189)*vec2(.227,.379)+cameraPosition.xz*.000072;
  vec2 drift=time*vec2(.00133,.00024);
  vec4 cirrus=texture2D(worldNoise,uv-drift);
  vec3 filaments=texture2D(worldNoise,uv*vec2(1.37,2.4)-drift*.62+cirrus.aa*.091).gab;
  float high=smoothstep(.427,.762,cirrus.g+(filaments.x-.5)*.38+.183*(filaments.y-.5));
  float over=high*.22;
  colour=mix(colour,horizon*1.26,over*smoothstep(.016,.257,up));
  float disc=smoothstep(.999924,.999973,sun);
  vec3 solar=sunPower*(disc*10.4+pow(sun,1374.)*.495+pow(sun,343.)*.301);
  colour+=solar*sunDisk*(1.-smoothstep(.27,.961,over))*(1.-smoothstep(.21,.917,storm));
  if(light<.31&&up>.02){
    vec2 spread=dir.xz/(up+.35);
    vec2 cells=spread*164.;
    vec2 grid=floor(cells);
    vec2 sampleUV=(grid+.5)/384.;
    float activeStar=texture2D(worldNoise,sampleUV).r;
    float star=smoothstep(.991,1.,activeStar)*exp(-27.*dot(fract(cells)-.5,fract(cells)-.5));
    colour+=vec3(.55,.713,.967)*star*(1.-over)*smoothstep(.02,.36,up)*(1.-light*3.);
  }
  return cloudsAbove(dir,colour+vec3(.31,.43,.72)*airClock.w*(.2+.63*over));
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
const morning=new T.Color('#ffbf79'),noon=new T.Color('#fff1d2'),moon=new T.Color('#98bafa')
const noonSky=new T.Color(.146,.354,.648),nightSky=new T.Color(.003,.007,.019)
const morningSky=new T.Color(.063,.188,.35)
const morningHaze=new T.Color(.516,.599,.626),noonHaze=new T.Color(.71,.854,1.04),nightHaze=new T.Color(.013,.029,.061)
const stormy=new T.Color(.193,.233,.267),gloom=new T.Color(.064,.102,.164)

export class Sky {
  sun=new T.DirectionalLight()
  penumbra=new Penumbra(this.sun)
  fill=new T.HemisphereLight('#d1e6ff','#c6ab86',1.05)
  scene:T.Scene
  range=new Range()
  radiance=new Radiance()
  insolation=new Insolation()
  skylight=new SkyLight()
  params={
    ...this.radiance.params,
    ...this.insolation.params,
    ...this.skylight.params,
    ...this.penumbra.params,
    ...this.range.uniforms,
    worldNoise:{value:turbulence()},
    densityVolume:{value:density()},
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
    this.ready=this.radiance.load(renderer,scene)
  }

  update(w:World,camera:T.PerspectiveCamera){
    const c=w.weather,p=this.params
    const light=c.light,high=smooth(.19,.62,c.sun),day=smooth(-.04,.157,c.sun)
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
    const s=p.sunDirection.value
    const azimuth=angle+(c.sun<-.05?Math.PI:0)
    const pitch=c.sun<-.05?.21-c.sun*.66:Math.max(.034,c.sun-.024*(1-smooth(.22,.491,c.sun)))
    const length=Math.sqrt(Math.max(.01,1-pitch*pitch))
    s.set(Math.sin(azimuth)*length,pitch,-Math.cos(azimuth)*length)
    this.scene.environmentIntensity=(.113+.149*light)*(.98-.61*storm)*(.411+.589*light)
    const key=this.sun
    key.color.copy(morning).lerp(noon,high).lerp(moon,1-day)
    key.intensity=((5.56-high*.51)*day+.467*(1-light))*(1-.953*storm)
    p.sunPower.value.copy(key.color).multiplyScalar(key.intensity)
    this.fill.color.set('#bcdcf6').lerp(moon,(1-light)*.47)
    this.fill.groundColor.set('#ac9870').lerp(gloom,1-light)
    this.fill.intensity=(1.11+.13*high)*(.248+.752*light)*(1-.323*storm)+c.flash*1.96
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
