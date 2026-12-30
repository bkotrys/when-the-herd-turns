import * as T from 'three'
import { footprint } from './penumbra.ts'
import { random,smooth } from '../math.ts'
import { flowSource } from './river.ts'
import { probe,dielectric,preintegrated } from './radiance.ts'
import { skyParams, type Sky } from './sky.ts'

const fall=skyParams+flowSource+`
  float course(float z){
    float lane=smoothstep(-7.81,-4.18,z)*(1.-smoothstep(17.91,20.56,z));
    lane*=smoothstep(.72,2.38,abs(z-1.42))*smoothstep(1.07,2.89,abs(z-13.31));
    return lane;
  }
  // t is the number of seconds since this parcel crossed the lip.
  // Horizontal velocity varies between the fast interior and the banks.
  vec3 cascade(float z,float t,float layer){
    float depth=course(z);
    float r=clamp(t*.412,0.,1.);
    float v=.959+depth*1.061+.367*sin(z*2.59)+.204*cos(z*5.61+layer*7.71);
    float advect=t-airClock.x;
    vec3 n=textureLod(worldNoise,vec2(z*.071,advect*.189+layer*.643),1.8).gab-.5;
    float speed=v+layer*.618+moisture.z*.39;
    vec2 spread=vec2(n.x+.59*n.y,n.y+.46*n.z)*r*(.73+r*1.72);
    float x=-213.138+speed*t+spread.x;
    x+=(.241*sin(z*.95+t*2.58)+.132*depth*sin(z*7.6+t*3.1))*smoothstep(.0,.47,t);
    float y=29.+moisture.z+swell(vec2(-213.01,z)).x-4.905*t*t+.066*n.x*r;
    y+=r*(.411*n.x+.73*n.y);
    return vec3(x,y,z+spread.y+.18*sin(z*3.1)*t);
  }
  varying vec3 vDrop;
  varying vec3 vPosition;
`
const sheetVertex=fall+`
  #include <common>
  #include <shadowmap_pars_vertex>
  uniform float layer;
  void main(){
    float z=-8.63+30.21*uv.x;
    float t=uv.y*2.516;
    vec3 p=cascade(z,t,layer);
    #ifdef SURFACE_MOTION
      vPreviousShift=cascade(z,max(0.,t-deltaFrame),layer)-p;
    #endif
    vDrop=vec3(z,t,course(z));
    vPosition=p;
    vec4 worldPosition=vec4(p,1.);
    vec3 transformedNormal=normalMatrix*normalize(vec3(t*9.81,1.71,0.));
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
    float distanceToEye=distance(vPosition,cameraPosition);
    float jet=smoothstep(.094,.71,age);
    float disperse=smoothstep(.51,2.49,age);
    float flow=age-airClock.x;
    vec2 p=vec2(z*.0271+layer*.618,flow*.173);
    vec3 body=texture2D(worldNoise,p).gab;
    vec3 tubes=texture2D(worldNoise,p*vec2(4.71,.772)+.017*body.xy).gab;
    vec3 rip=texture2D(worldNoise,p*vec2(8.63,3.124)+(.053+.074*disperse)*tubes.xy).gab;
    vec3 fine=texture2D(worldNoise,p*vec2(17.92,7.661)+.035*rip.xy).gba;
    float drag=.492*body.y+.281*tubes.x+.227*tubes.y;
    float foam=clamp(.321*body.x+.312*tubes.y+.24*rip.y+.136*fine.z+.09*(fine.y-.5),0.,1.);
    float cloud=smoothstep(.283,.762,foam+(.19*disperse+.149*jet-.21)+.41*(drag-.5));
    float fibrous=tubes.y*.476+rip.x*.271+rip.z*.163+fine.y*.09;
    float light=selfShade()*cloudSun(vPosition);
    vec3 n=normalize(cross(dFdx(vPosition),dFdy(vPosition)));
    vec3 ray=normalize(cameraPosition-vPosition);
    // Break the specular lobe along stretched, falling filaments.
    vec3 gradient=vec3(fine.x-.5,.231*(tubes.z-.5),rip.y-.5);
    n=normalize(n+(gradient-n*dot(n,gradient))*(.94+.37*jet));
    float rough=.168+.426*cloud+.217*disperse;
    vec3 dark=mix(vec3(.063,.133,.123),vec3(.113,.276,.239),fibrous)*(.16+.84*airClock.y);
    vec3 ambient=mix(zenith*.438,horizon*.756,.66)*(.66+body.x*.389);
    vec4 sky=valleyLight(vPosition+n*.46);
    vec3 tint=skyTint(n,sky);
    ambient=mix(ambient,indirectLight(bentSky(n,sky)),.438)*tint;
    dark*=mix(vec3(1.),tint,.66);
    vec3 pearl=ambient*.861+light*sunPower*.138+airClock.w*vec3(.34,.45,.56);
    float peak=smoothstep(.712,.921,fine.z+.31*rip.y)*smoothstep(.376,.86,drag);
    vec3 colour=mix(dark,pearl,.116+.796*cloud+.088*peak);
    colour*=.548+.588*drag+.322*(fine.y-.5);
    colour*=.719+.281*smoothstep(.0,.48,depth);
    float edge=specularWeight(abs(dot(n,ray)),rough,.02037);
    vec3 reflected=radiance(reflect(-ray,n),rough)*skySpecular(reflect(-ray,n),sky,rough);
    colour=mix(colour,reflected,edge*(1.-cloud*.71));
    colour+=light*sunPower*(min(.88,directGGX(n,ray,sunDirection,rough,.02037))+.051*peak);
    float alpha=smoothstep(.0,.37,depth+.19*(rip.z-.56));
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
      float coverage=clamp(.721*puff+.713*streak-.281,.0,.861);
      alpha*=jet*coverage;
      gl_FragColor=vec4(mix(colour,pearl,.46),alpha);
    }
  }
`

const mistVertex=fall+`
  attribute vec4 grain;
  uniform float sprayDensity;
  varying float vapor;
  void main(){
    float z=-5.524+24.43*grain.x;
    bool spray=grain.w>.236;
    float duration=spray?2.49:2.36+1.711*grain.y;
    float age=fract(grain.z+airClock.x/duration);
    float width;
    vec3 p;
    float alpha;
    if(spray){
      float t=duration*age;
      p=cascade(z,t,.26+1.49*grain.w);
      p.z+=(grain.y-.5)*t*2.5;
      p.x+=sin(grain.z*673.)*.382*t;
      width=(.013+.069*grain.y*grain.y)*(.24+t*.484);
      alpha=smoothstep(.18,.473,age)*(.751-.42*age)*course(z);
    }else{
      float scale=.636+grain.w*2.637;
      p=vec3(-209.22+grain.y*2.918,moisture.z+.18,z);
      p.x+=age*3.38+windFlux.x*age*1.071;
      p.z+=age*(1.316*sin(grain.z*321.1)+windFlux.y*1.31);
      p.y+=smoothstep(.0,.883,age)*scale*3.82;
      width=scale*(.491+age*2.713);
      alpha=(1.-smoothstep(.134,1.,age))*.059*(.58+course(z)*.67);
    }
    vapor=spray?0.:1.;
    #ifdef SURFACE_MOTION
      float span=duration*age;
      float dt=min(deltaFrame,span);
      vPreviousShift=spray?cascade(z,span-dt,.26+1.49*grain.w)-cascade(z,span,.26+1.49*grain.w):
        -vec3(3.38+windFlux.x*1.071,2.4,1.316*sin(grain.z*321.1)+windFlux.y*1.31)*(dt/duration);
    #endif
    vec4 view=viewMatrix*vec4(p,1.);
    vec2 size=width*vec2(1.,spray?1.896:1.);
    view.xy+=size*position.xy;
    gl_Position=projectionMatrix*view;
    vPosition=p;
    vDrop=vec3(uv,alpha*sprayDensity*smoothstep(.37,2.,-view.z));
  }
`
const mistFragment=fall+probe+`
  varying float vapor;
  void main(){
    vec2 uv=2.*vDrop.xy-1.;
    float d=dot(uv,uv);
    if(d>.992)discard;
    vec4 sky=valleyLight(vPosition);
    vec3 n=normalize(cameraPosition-vPosition);
    vec3 glint=skyTint(n,sky)*(mix(horizon,zenith,.47)*.351+indirectLight(bentSky(n,sky))*.237);
    glint+=sunPower*cloudSun(vPosition)*.021;
    glint*=1.+.892*(1.-vapor);
    vec3 turbulence=texture2D(worldNoise,vDrop.xy*.129+vPosition.xz*.066).gab;
    float mask=1.-smoothstep(.0,1.,d);
    mask*=1.+vapor*(1.84*turbulence.x+1.176*turbulence.y-1.411);
    gl_FragColor=vec4(glint,vDrop.z*mask);
  }
`

export class Whitewater {
  group=new T.Group()
  clouds:T.Mesh
  private density={value:0}
  constructor(scene:T.Scene,sky:Sky){
    this.group.name='The cataract'
    const geometry=new T.PlaneGeometry(1,1,179,93)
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
    const n=4723,u=random(24701)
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
