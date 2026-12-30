import * as T from 'three'
import { random } from '../math.ts'
import { heating, vents } from '../sim/air.ts'
import { ground } from '../terrain.ts'
import type { World } from '../sim/world.ts'
import { flowSource } from './river.ts'
import { probe } from './radiance.ts'
import {reprojection,compositeMotion} from './reprojection.ts'
import { type Sky, skyParams } from './sky.ts'

const fall=skyParams+flowSource+probe+reprojection+`
  uniform sampler2D floors;
  uniform sampler2D shelter;
  uniform vec2 origin;
  uniform float px;
  uniform vec4 source[${vents.length}];
  uniform float heat;
  uniform float diving;
  attribute vec4 grain;
  attribute float kind;
  varying vec2 coord;
  varying vec4 colour;
  varying vec3 driftMotion;
  void main(){
    gl_Position=vec4(0.,0.,2.,1.);
    float t=airClock.x;
    float rain=moisture.y;
    bool submerged=diving>.5;
    bool rising=kind<-.5&&!submerged;
    bool drop=kind>1.5&&!submerged;
    bool ash=kind>.5&&!drop&&!submerged;
    float radius=submerged?9.3:drop?22.:ash?24.:14.;
    vec2 centre=cameraPosition.xz;
    vec2 drift=drop?vec2(0.):windTravel*(ash?.81:.372);
    if(submerged){
      float tide=.09+.71*current(centre);
      drift=vec2(t*tide,.0)+vec2(.34*sin(t*.43+grain.w*104.),.19*sin(t*.72+grain.x*52.));
    }
    vec2 seedPosition=(grain.xy-.5)*53.+drift;
    vec2 offset=mod(seedPosition-centre+radius,radius*2.)-radius;
    float range=length(offset);
    float fade=1.-smoothstep(.76*radius,radius,range);
    if(fade<.004&&!rising)return;
    vec2 spot=centre+offset;
    float water=riverHeight(spot.x)+swell(spot).x;
    float earth=textureLod(floors,(spot-origin)/64.+.5+vec2(.5/128.),.0).r;
    float foot=max(water,earth);
    float roof=textureLod(shelter,(spot+384.)/768.,.0).g;
    float altitude=cameraPosition.y-foot;
    if(ash&&moisture.w<.004)return;
    float shade=mix(.26+.74*roof,1.,smoothstep(8.,20.,altitude));
    vec3 speed=vec3(.0);
    float width,streak=.0,opacity=.0;
    vec3 material;
    vec2 horizontal=windFlux.xy*windFlux.z;
    vec3 p=vec3(spot.x,foot,spot.y);
    if(rising){
      if(heat<.011)return;
      vec4 vent=source[int(-kind)-1];
      if(length(vent.xz-cameraPosition.xz)>67.)return;
      float height=mod(grain.z*37.+t*(1.59+grain.x*.93),37.);
      float phi=grain.y*6.283+t*(.356+grain.x*.146)+.061*height;
      float r=(vent.w+height*.147)*(.09+grain.x*.731);
      vec2 vortex=vec2(sin(phi),cos(phi));
      p.xz=vent.xz+vortex*r+height*.276*horizontal;
      p.y=vent.y+height-.37*cos(t*3.1+grain.y*6.283);
      fade=(1.-smoothstep(23.,39.,length(p.xz-cameraPosition.xz)))*smoothstep(1.3,4.,height)*(1.-smoothstep(26.,36.,height));
      if(fade<.002)return;
      float climb=1.59+grain.x*.93;
      vec2 lateral=vec2(vortex.y,-vortex.x)*r*(.356+grain.x*.146+.061*climb)
        +climb*(vortex*.147*(.09+grain.x*.731)+.276*horizontal);
      speed=vec3(lateral.x,climb+1.147*sin(t*3.1+grain.y*6.283),lateral.y);
      float twinkle=.23+.77*pow(.5+.5*cos(phi*1.7+t*4.),2.);
      float halo=pow(max(0.,dot(normalize(p-cameraPosition),sunDirection)),6.);
      material=vec3(.633,.454,.249)*airClock.y+sunPower*cloudSun(p)*(.226+halo*.471);
      width=.0052+.012*grain.w;
      streak=.0032;
      opacity=(.273+.44*twinkle)*heat;
    }else if(submerged){
      // A few suspended spores and mineral flecks catch rays on the way
      // down. Keep the two wrap planes just beyond the light falloff.
      float k=grain.x*317.+grain.y*70.;
      float below=mod(grain.z*7.7+t*.039,7.7);
      float y=water-below+.103*sin(t*.921+k);
      if(y>water-.016||y<earth+.039)return;
      p.y=y;
      float past=swellAt(spot,t-.01).x;
      speed=vec3(.09+.71*current(centre)+.1462*cos(t*.43+grain.w*104.),
        -.039+.09486*cos(t*.921+k)+(swell(spot).x-past)*100.,.1368*cos(t*.72+grain.x*52.));
      float shine=pow(.5+.5*cos(k+t*(.74+grain.w*1.12)),3.);
      width=.0021+grain.w*grain.w*.0061;
      opacity=(.221+.289*shine)*smoothstep(.0,.32,below)*(1.-smoothstep(6.7,7.7,below));
      material=vec3(.76,1.3,1.05)*(.092+.78*airClock.y)+sunPower*cloudSun(p)*vec3(.49,.65,.607)*(.24+.87*shine)*exp(-.51*below);
    }else if(drop){
      float rate=10.3+3.1*grain.w;
      float air=mod(grain.z*26.-t*rate,26.)-2.37;
      float base=max(.0,altitude-11.);
      float y=air+base;
      if(y<.0){
        // Pin each impact to the same moving surface as the splash ring.
        float age=-y/rate;
        float heading=grain.z*39.17+grain.y*193.2;
        vec2 lateral=vec2(sin(heading),cos(heading))*(.79+.86*grain.w);
        p.xz+=lateral*age;
        p.y+=age*(1.053+.97*grain.x-4.905*age);
        speed=vec3(lateral.x,1.053+.97*grain.x-9.81*age,lateral.y);
        opacity=(1.-smoothstep(.063,.174,age))*(.52+.47*grain.w);
        width=.0081+.0068*grain.x;
        streak=.0083;
      }else{
        p.y+=y;
        p.xz-=horizontal*y/rate*(.611+grain.x*.54);
        speed=vec3(horizontal.x*(.611+grain.x*.54),-rate,horizontal.y*(.611+grain.x*.54));
        width=.00126+.00163*grain.y;
        streak=.0041+.0081*grain.w;
        opacity=(.089+.192*grain.w)*smoothstep(.0,.83,26.-air);
      }
      material=mix(zenith,horizon,.633)*1.76+sunPower*cloudSun(p)*.039+vec3(.067,.093,.132)*airClock.y;
      opacity*=rain*shade;
    }else if(ash){
      float height=mod(grain.z*22.-t*(1.72+grain.w*.91),22.);
      p.y+=height+max(.0,altitude-9.);
      p.xz+=vec2(.31*sin(t+grain.z*512.),.48*cos(t*1.6+grain.x*77.61));
      speed=vec3(.81*horizontal.x+.31*cos(t+grain.z*512.),-1.72-grain.w*.91,
        .81*horizontal.y-.768*sin(t*1.6+grain.x*77.61));
      width=.007+.012*grain.w;
      streak=.0019;
      opacity=.847*moisture.w*smoothstep(.04,.53,height)*(1.-smoothstep(19.,22.,height));
      float tilt=.5+.5*cos(t*6.529+grain.w*621.);
      material=mix(vec3(.036,.024,.021),vec3(.471,.454,.416),tilt*tilt)*(.149+.523*airClock.y);
    }else{
      // Seed hairs and individual midges catch the backlight over the shallows.
      float k=t*(1.72+1.62*grain.w)+grain.z*327.;
      p.y+=.22+grain.z*4.44+.38*sin(k*.57)+.08*cos(4.79*k);
      p.xz+=vec2(.336*sin(k)+.151*sin(k*2.7),.38*cos(k*.73)+.173*cos(k*2.49));
      speed=vec3(.336*cos(k)+.4077*cos(k*2.7),.2166*cos(k*.57)-.3832*sin(4.79*k),
        -.2774*sin(k*.73)-.43077*sin(k*2.49))*(1.72+1.62*grain.w);
      speed.xz+=horizontal*.372;
      width=.0024+.0061*grain.w;
      vec3 line=normalize(p-cameraPosition);
      float halo=pow(max(0.,dot(line,sunDirection)),7.);
      float moor=.61+.34*sin(k+.37*grain.y);
      opacity=(.381+.43*halo)*moor*(1.-rain)*(1.-.86*moisture.w);
      material=mix(zenith*.18,sunPower*cloudSun(p)*(.291+.677*halo),.16+.84*grain.w)*shade;
      if(p.y<foot+.04)return;
    }
    vec4 projected=viewMatrix*vec4(p,1.);
    float z=-projected.z;
    if(z<.13)return;
    float density=fade*smoothstep(.21,.89,z);
    if(drop){
      float minimum=z*px*1.14;
      density*=smoothstep(.41,1.97,z)*clamp(width/minimum,.23,1.);
      width=max(width,minimum);
    }else width=max(width,min(z*px*.69,width*3.1));
    vec3 direction=mat3(viewMatrix)*speed;
    vec2 axis=normalize(direction.xy+vec2(.0001));
    vec2 size=vec2(width,width+streak*length(direction.xy));
    vec2 corner=position.xy*2.;
    projected.xy+=mat2(axis.y,-axis.x,axis.x,axis.y)*(corner*size);
    gl_Position=projectionMatrix*projected;
    coord=corner;
    vec4 sky=valleyLight(p);
    vec3 n=normalize(cameraPosition-p);
    vec3 bounce=indirectLight(bentSky(n,sky))*skyTint(n,sky);
    material=material*.911+bounce*(drop?.39:submerged?.12:.048);
    colour=vec4(material,opacity*density);
    driftMotion=pixelMotion(p,-speed*frameInterval);
  }
`
const drops=compositeMotion+`
  varying vec2 coord;
  varying vec4 colour;
  varying vec3 driftMotion;
  void main(){
    float d=dot(coord,coord);
    if(d>=1.)discard;
    gl_FragColor=vec4(colour.rgb,colour.a*(1.-smoothstep(.0,1.,d)));
    historyMotion=vec4(driftMotion,gl_FragColor.a);
  }
`

const grains=648,pollen=grains+vents.length*246,flakes=2849,downpour=21471
const n=128
export class Airborne {
  surface=new Uint16Array(n*n)
  center=new T.Vector2(1000,1000)
  mesh:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
  height=new T.DataTexture(this.surface,n,n,T.RedFormat,T.HalfFloatType)
  constructor(scene:T.Scene,sky:Sky,shelter:T.DataTexture,diving:T.IUniform<number>,motion:Record<string,T.IUniform>){
    this.height.magFilter=this.height.minFilter=T.LinearFilter
    const u=random(8079),count=pollen+flakes+downpour
    const g=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(1,1)
    g.setAttribute('position',quad.getAttribute('position'))
    g.setIndex(quad.getIndex())
    g.setAttribute('grain',new T.InstancedBufferAttribute(Float32Array.from({length:count*4},()=>u()),4))
    g.setAttribute('kind',new T.InstancedBufferAttribute(Float32Array.from({length:count},(_,i)=>
      i<grains?0:i<pollen?-1-i%vents.length:i<pollen+flakes?1:2),1))
    g.instanceCount=pollen
    const material=new T.ShaderMaterial({
      vertexShader:fall,fragmentShader:drops,
      transparent:true,depthWrite:false,
      uniforms:{...sky.params,...motion,diving,source:{value:vents.map(v=>new T.Vector4(v.x,v.y,v.z,v.r))},
        heat:{value:0},origin:{value:this.center},shelter:{value:shelter},floors:{value:this.height},px:{value:.001}}
    })
    this.mesh=new T.Mesh(g,material)
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=17
    this.mesh.name='Suspended silt, airborne seeds, rain and ash'
    scene.add(this.mesh)
  }
  update(w:World,c:T.PerspectiveCamera){
    const p=c.position
    const submerged=this.mesh.material.uniforms.diving.value>.5
    const rain=w.weather.rain,ash=w.weather.ash
    const count=submerged?7960:rain>.004?pollen+flakes+Math.round(downpour*Math.pow(rain,.272)):pollen+(ash>.006?flakes:0)
    this.mesh.geometry.instanceCount=count
    this.mesh.material.uniforms.heat.value=heating(w.weather)
    if(Math.max(Math.abs(p.x-this.center.x),Math.abs(p.z-this.center.y))<5.91)return
    const x=Math.round(p.x),z=Math.round(p.z)
    this.center.set(x,z)
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){
      this.surface[i*n+j]=T.DataUtils.toHalfFloat(ground(x-32+j*.5,z-32+i*.5))
    }
    this.height.needsUpdate=true
  }
}
