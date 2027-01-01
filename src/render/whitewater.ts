import * as T from 'three'
import { footprint } from './penumbra.ts'
import { random,smooth } from '../math.ts'
import { flowSource } from './river.ts'
import { probe,dielectric,preintegrated } from './radiance.ts'
import { skyParams, type Sky } from './sky.ts'

const fall=skyParams+flowSource+`
  float course(float z){
    float lane=smoothstep(-9.86,-5.483,z)*(1.-smoothstep(18.76,22.17,z));
    // The thin film behind a divide remains connected to the crest.
    // The solids themselves split and occlude the sheet.
    lane*=.416+.584*smoothstep(.15,2.058,abs(z-1.42))*smoothstep(.16,2.433,abs(z-13.31));
    float ledge=.921+.115*cos(1.67*z)+.127*sin(4.09*z+.37)-.067*sin(9.74*z);
    return lane*clamp(ledge,.54,1.);
  }
  // Keep the birth time of a parcel fixed down the entire arc. Each
  // knuckle of the ledge splits the flow into ropes with different speeds.
  vec3 cascade(float z,float t,float layer,float clock){
    float depth=course(z);
    float r=clamp(t*.412,0.,1.);
    float liftOff=clock-t;
    vec3 n=textureLod(worldNoise,vec2(z*.071,-liftOff*.16+layer*.417),1.69).gab-.5;
    float fold=sin(z*1.169+layer*1.131)+.47*sin(z*3.682+2.17);
    float speed=.903+depth*1.23+.417*fold+.67*layer+.404*moisture.z+.763*n.x;
    float split=smoothstep(.0,.713,t);
    float lip=.094*sin(z*2.041)+.061*sin(z*5.819);
    vec2 spread=vec2(n.x+.42*n.y,n.y+.41*n.z)*r*(.78+r*1.413);
    float x=-213.18+speed*t+spread.x;
    x+=lip+(.184*sin(z*.95+t*2.58)+.133*depth*sin(z*7.6+t*3.1))*split;
    // Continue the moving sheet more than a metre into the upper
    // river. Slip beneath it upstream of the crest. No straight joint
    // crosses the surface at the edge of the lower reflection plane.
    float fall=max(.0,t);
    float top=swellAt(vec2(min(-213.01,x),z),clock-fall).x;
    float y=29.+moisture.z+top-4.905*fall*fall;
    y+=r*(.579*n.x+.694*n.y)-.058*split+.093-.264*(1.-smoothstep(-.583,-.083,t));
    float side=.219*sin(z*1.96)+.089*sin(z*.671+layer*2.5);
    float blown=layer*layer*r*r*.106*windFlux.z;
    vec2 xz=vec2(x,z+spread.y+side*fall)+windFlux.xy*blown;
    return vec3(xz.x,y,xz.y);
  }
  varying vec3 vDrop;
  varying vec3 vPosition;
`
const sheetVertex=fall+`
  #include <common>
  #include <shadowmap_pars_vertex>
  uniform float layer;
  void main(){
    float z=-10.23+33.01*uv.x;
    float t=uv.y*3.176-.66;
    vec3 p=cascade(z,t,layer,airClock.x);
    #ifdef SURFACE_MOTION
      float dt=min(deltaFrame,max(0.,t+.66));
      vPreviousShift=cascade(z,t-dt,layer,airClock.x-dt)-p;
    #endif
    vDrop=vec3(z,t,course(z));
    vPosition=p;
    vec4 worldPosition=vec4(p,1.);
    vec3 transformedNormal=normalMatrix*normalize(vec3(max(t,.0)*9.81,1.71,0.));
    #include <shadowmap_vertex>
    gl_Position=projectionMatrix*viewMatrix*worldPosition;
  }
`
const sheetFragment=footprint+fall+probe+dielectric+preintegrated+`
  #include <common>
  #include <packing>
  #include <shadowmap_pars_fragment>
  uniform float layer;
  float selfShade(){
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      vec3 p=vDirectionalShadowCoord[0].xyz;
      vec2 border=min(p.xy,1.-p.xy);
      if(min(border.x,border.y)<0.||p.z<0.||p.z>1.)return beyondLight(vPosition)*.8;
      p.z-=.000273;
      return thinShadow(directionalShadowMap[0],p);
    #else
      return .56;
    #endif
  }
  void main(){
    float z=vDrop.x;
    float age=vDrop.y;
    float depth=vDrop.z;
    float foot=1.-smoothstep(-.21,3.83,vPosition.y-moisture.z);
    float jet=smoothstep(.094,.71,age);
    float disperse=smoothstep(.51,2.49,age);
    float flow=age-airClock.x;
    // A dense centre transmits a blue-green body colour. Turbulent
    // ribbons on the outer faces expand into brilliant white pockets.
    vec2 p=vec2(z*.0294+layer*.618,flow*.116);
    float jetWidth=.814+.154*cos(z*2.31)+.146*sin(z*4.22+layer*7.22);
    vec2 bend=texture2D(worldNoise,p*vec2(1.39,.51)).ga-.5;
    p.x+=.028*bend.y+.061*disperse*bend.x;
    vec3 body=texture2D(worldNoise,p).gab;
    vec3 tubes=texture2D(worldNoise,p*vec2(4.71,.772)+.017*body.xy).gab;
    vec3 rip=texture2D(worldNoise,p*vec2(8.63,3.124)+(.053+.074*disperse)*tubes.xy).gab;
    vec3 fine=texture2D(worldNoise,p*vec2(17.92,7.661)+.035*rip.xy).gba;
    vec3 pearls=texture2D(worldNoise,p*vec2(32.44,11.31)+.069*fine.xy).gab;
    vec2 flute=texture2D(worldNoise,p*vec2(7.21,.347)+.013*body.xy).ga;
    float drag=.311*body.y+.287*tubes.x+.176*tubes.y+.226*flute.r;
    float ridge=smoothstep(.28,.679,flute.g+.25*(body.z-.5)+.248*(rip.x-.5)+.24*(jetWidth-.853));
    float beads=smoothstep(.476,.837,fine.z+.381*(pearls.y-.5)+.45*(pearls.z-.5));
    float foam=clamp(.321*body.x+.312*tubes.y+.24*rip.y+.136*fine.z+.09*(fine.y-.5),0.,1.);
    float foamBody=foam+.497*(drag-.5)+.227*(ridge-.6)+.101*(beads-.5);
    float cloud=smoothstep(.294,.689,foamBody+.243*disperse+.112*jet-.211);
    float fibrous=tubes.y*.476+rip.x*.271+rip.z*.163+fine.y*.09;
    float light=selfShade()*cloudSun(vPosition);
    vec3 n=normalize(cross(dFdx(vPosition),dFdy(vPosition)));
    vec3 ray=normalize(cameraPosition-vPosition);
    // Break the specular lobe along stretched, falling filaments.
    vec3 gradient=vec3(fine.x-.5,.231*(tubes.z-.5),rip.y-.5);
    n=normalize(n+(gradient-n*dot(n,gradient))*(.94+.37*jet));
    float rough=.168+.426*cloud+.217*disperse;
    vec3 dark=mix(vec3(.014,.059,.067),vec3(.047,.214,.185),fibrous)*(.095+.905*airClock.y);
    vec3 ambient=mix(zenith*.438,horizon*.756,.66)*(.66+body.x*.389);
    vec4 sky=valleyLight(vPosition+n*.46);
    vec3 tint=skyTint(n,sky);
    ambient=mix(ambient,indirectLight(bentSky(n,sky)),.438)*tint;
    dark*=mix(vec3(1.),tint,.66);
    float back=pow(max(.0,dot(-ray,sunDirection)),4.);
    float scatter=light*(.143+.089*back)+.024*cloudSun(vPosition)*jet;
    vec3 pearl=ambient*1.127+sunPower*scatter+airClock.w*vec3(.34,.45,.56);
    pearl*=vec3(.907,.997,1.094);
    float peak=smoothstep(.712,.921,fine.z+.31*rip.y)*smoothstep(.376,.86,drag);
    float approach=1.-smoothstep(-.59,.23,age);
    cloud=mix(cloud,.214+.124*ridge+.116*beads,approach*.492);
    vec3 colour=mix(dark,pearl,.069+.806*cloud+.125*peak);
    float ribs=.667+.36*ridge+.292*(tubes.z-.5)+.303*(fine.y-.5)+.093*beads;
    float chasm=.664+.336*smoothstep(.0,.57,depth);
    colour*=ribs*chasm*(.572+.803*drag);
    float edge=specularWeight(abs(dot(n,ray)),rough,.02037);
    vec3 reflected=radiance(reflect(-ray,n),rough)*skySpecular(reflect(-ray,n),sky,rough);
    colour=mix(colour,reflected,edge*(1.-cloud*.71));
    colour+=light*sunPower*(min(.88,directGGX(n,ray,sunDirection,rough,.02037))+.051*peak);
    float divide=smoothstep(.0,1.28,min(abs(z-1.42),abs(z-13.31)));
    float alpha=smoothstep(.0,.47,depth+.331*(rip.z-.56)+.421*(body.y-.56)*disperse);
    float source=smoothstep(-9.91,-8.01,z)*(1.-smoothstep(20.24,21.98,z));
    alpha=mix(max(alpha,source),alpha,smoothstep(.263,.93,age));
    alpha*=mix(1.,.181+.819*divide,smoothstep(.294,1.613,age));
    if(layer<.1){
      if(alpha<.291+.216*jet*drag)discard;
      #ifdef CAPTURE_SURFACES
        recordSurface(n,rough,.02037);
        vec3 scattering=mix(vec3(.021,.079,.062),vec3(.787),cloud);
        recordDiffuse(scattering,ambient*scattering,colour);
      #endif
      gl_FragColor=vec4(colour,1.);
    }else{
      float puff=smoothstep(.36,.715,drag*.752+foam*.687-.241);
      float streak=smoothstep(.246,.811,fibrous+.246*(rip.y-.41));
      float ropes=smoothstep(.342,.732,flute.x+.487*(rip.x-.5)+.361*(flute.y-.5));
      float coverage=clamp(.622*puff+.453*streak+.419*ropes-.426+.268*(beads-.5),.0,.864);
      coverage*=1.-foot*(.743-.229*beads);
      alpha*=smoothstep(.033,.454,age)*coverage;
      gl_FragColor=vec4(mix(colour,pearl,.273+.351*beads),alpha);
    }
  }
`

const mistVertex=fall+`
  attribute vec4 grain;
  uniform float sprayDensity;
  varying vec2 vapor;
  varying vec3 eyeRay;
  void main(){
    float z=-6.684+26.36*grain.x;
    bool spray=grain.w>.562;
    bool impact=grain.w>.18&&!spray;
    float duration=spray?2.49:impact?1.751:2.836+1.714*grain.y;
    float age=fract(grain.z+airClock.x/duration);
    float t=duration*age;
    float dt=.0;
    #ifdef SURFACE_MOTION
      dt=min(deltaFrame,t);
    #endif
    float width,alpha;
    vec3 p,past;
    vec2 spread=vec2(sin(grain.z*673.),cos(grain.x*677.11));
    if(spray){
      float layer=.41+1.633*grain.w;
      vec3 drift=vec3(spread.x*.367,.0,(grain.y-.5)*2.5);
      p=cascade(z,t,layer,airClock.x)+t*drift;
      past=cascade(z,t-dt,layer,airClock.x-dt)+(t-dt)*drift;
      width=(.011+.052*grain.y*grain.y)*(.24+t*.484);
      alpha=smoothstep(.18,.473,age)*(.751-.42*age)*course(z);
    }else if(impact){
      // A low ballistic fan each side of the impact. Each birth sees
      // the same wave arriving at the base of its column, never a new
      // random impulse on the next simulation tick.
      float start=airClock.x-t;
      float pressure=textureLod(worldNoise,vec2(z*.071,-start*.161),1.381).g;
      float power=(.532+.417*course(z)+.183*moisture.z)*(.721+.583*pressure);
      vec3 speed=vec3(.912+2.457*grain.z,2.38+5.816*grain.y*grain.y,spread.y*2.517)*power;
      vec3 base=vec3(-205.413+1.941*spread.x,moisture.z-.043,z);
      p=base+t*speed;
      p.y-=4.905*t*t;
      past=p-dt*speed;
      past.y+=4.905*dt*(2.*t-dt);
      width=(.092+.341*grain.w)*(.843+.954*t)*power;
      alpha=.937*course(z)*smoothstep(.0,.11,t)*(1.-smoothstep(.66,1.,age));
      // Outside these channels the flow lands on dry rock.
      alpha*=smoothstep(1.66,4.27,p.z)*(1.-smoothstep(15.281,18.096,p.z));
      alpha*=smoothstep(-.046,.39,p.y-moisture.z)*(1.-smoothstep(1.651,3.682,p.y-moisture.z));
    }else{
      // The plume is steadily lofted and carries momentum downstream.
      // Wakes of the two pillars leave narrower windows into the spray.
      float scale=.636+grain.w*3.73;
      vec2 side=vec2(4.41,spread.x*2.863)+windFlux.xy*(1.71+.581*windFlux.z);
      float lift=scale*(4.77+2.411*grain.y)+1.61*moisture.z;
      vec3 origin=vec3(-207.12+grain.y*4.667,moisture.z+.131,z);
      vec3 shift=vec3(side.x,.0,side.y);
      float last=age-dt/duration;
      p=origin+age*shift;
      p.y+=smoothstep(.0,.996,age)*lift;
      past=origin+last*shift;
      past.y+=smoothstep(.0,.996,last)*lift;
      width=scale*(1.07+age*3.463);
      alpha=smoothstep(.0,.051,age)*(1.-smoothstep(.183,1.,age))*.158*(.271+course(z)*.86);
    }
    vapor=vec2(spray?.0:impact?.5:1.,grain.z);
    #ifdef SURFACE_MOTION
      vPreviousShift=past-p;
    #endif
    vec4 view=viewMatrix*vec4(p,1.);
    vec2 size=width*vec2(1.,spray?1.897:impact?1.342:.907);
    view.xy+=size*position.xy;
    gl_Position=projectionMatrix*view;
    vPosition=p;
    eyeRay=-view.xyz*mat3(viewMatrix);
    vDrop=vec3(uv,alpha*sprayDensity*smoothstep(.82,3.,-view.z));
  }
`
const mistFragment=fall+probe+`
  varying vec2 vapor;
  varying vec3 eyeRay;
  void main(){
    vec2 uv=2.*vDrop.xy-1.;
    float d=dot(uv,uv);
    if(d>.992||vDrop.z<.0009)discard;
    vec4 sky=valleyLight(vPosition);
    vec3 n=normalize(eyeRay);
    float sun=cloudSun(vPosition)*beyondLight(vPosition);
    vec3 glint=skyTint(n,sky)*(mix(horizon,zenith,.589)*.536+indirectLight(bentSky(n,sky))*.273);
    float cosine=dot(n,sunDirection);
    glint+=sunPower*sun*(.064+.146*pow(max(.0,-cosine),6.));
    bool low=vapor.x>.25;
    if(low){
      // The opposing sun lights a narrow range of angles through the
      // drifting droplets. Limit the dispersed light to sunlit mist.
      vec3 angle=(vec3(.742,.752,.764)-cosine)*73.;
      vec3 primary=exp(-angle*angle);
      glint+=primary*(sun*airClock.y*.186*length(sunPower));
    }
    glint*=1.162+.917*(1.-vapor.x);
    vec3 turbulence=texture2D(worldNoise,vDrop.xy*.192+vPosition.xz*.052+vapor.y).gab;
    vec3 tear=texture2D(worldNoise,vDrop.xy*.468+turbulence.zy*.072+vapor.yy).rba;
    float mask=1.-smoothstep(.0,1.,d);
    float puffs=.446*turbulence.x+.356*turbulence.y+.201*turbulence.z;
    if(vapor.x>.71){
      mask*=smoothstep(.162,.741,puffs)*1.37;
    }else if(low){
      float core=.31*turbulence.z+.361*tear.x+.329*tear.y;
      mask*=.094+smoothstep(.49,.819,core+.211*mask-.087);
    }
    gl_FragColor=vec4(glint,vDrop.z*mask);
  }
`

export class Whitewater {
  group=new T.Group()
  clouds:T.Mesh
  private density={value:0}
  constructor(scene:T.Scene,sky:Sky){
    this.group.name='The cataract'
    const geometry=new T.PlaneGeometry(1,1,191,119)
    geometry.boundingSphere=new T.Sphere(new T.Vector3(-210,15,7),27)
    for(const layer of [0,.71,1.47]){
      const transparent=layer>0
      const m=new T.ShaderMaterial({
        uniforms:{...T.UniformsUtils.clone(T.UniformsLib.lights),...sky.params,layer:{value:layer}},
        vertexShader:sheetVertex,fragmentShader:sheetFragment,side:T.DoubleSide,
        transparent,depthWrite:!transparent,lights:true,forceSinglePass:true
      })
      const mesh=new T.Mesh(geometry,m)
      mesh.renderOrder=2+layer
      this.group.add(mesh)
    }
    const n=6823,u=random(24701)
    const plane=new T.PlaneGeometry(1,1)
    const g=new T.InstancedBufferGeometry()
    g.setAttribute('position',plane.getAttribute('position'))
    g.setAttribute('uv',plane.getAttribute('uv'))
    g.setIndex(plane.getIndex())
    g.setAttribute('grain',new T.InstancedBufferAttribute(Float32Array.from({length:4*n},()=>u()),4))
    g.instanceCount=n
    g.boundingSphere=geometry.boundingSphere
    const m=new T.ShaderMaterial({
      uniforms:{...sky.params,sprayDensity:this.density},vertexShader:mistVertex,fragmentShader:mistFragment,
      transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true
    })
    this.clouds=new T.Mesh(g,m)
    this.clouds.renderOrder=5
    this.group.add(this.clouds)
    scene.add(this.group)
  }
  update(c:T.PerspectiveCamera){
    const p=c.position
    const d=Math.hypot(p.x+210,p.z-7)
    // Prime the spray on the same HDR targets as its parent waterfall.
    // Its normal distance cull would otherwise hide the first dry draw
    // from the driver until the observer flew over the gorge.
    const warm=!this.clouds.frustumCulled
    this.density.value=1-smooth(104,124,d)
    this.group.visible=warm||d<236
    this.clouds.visible=warm||d<124
  }
}
