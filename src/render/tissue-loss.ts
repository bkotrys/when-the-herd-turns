import * as T from 'three'
import {clamp,smooth} from '../math.ts'
import type {Mouthful} from '../sim/animal.ts'
import type {Anchor} from './impact.ts'

// Wide bites on the same flank coalesce. A complete carcass has at
// most 24 servings, but only the open faces enter the vertex program.
const slots=6
const entries=()=>Array.from({length:slots},()=>new T.Vector4(0,0,0,0))
type Opening={
  anchor:Anchor
  area:number
  width:number
  depth:number
  begin:number
  rise:number
  limit:number
}
const delta=new T.Vector3(),blend=new T.Vector3()
export class TissueLoss {
  sites:Opening[]=[]
  taken=0
  count={value:0}
  skull=new T.Vector2(-1,-1)
  bind(mesh:T.SkinnedMesh){
    const bones=mesh.skeleton.bones
    this.skull.set(bones.findIndex(b=>b.name==='Head'),bones.findIndex(b=>b.name==='Jaw'))
  }
  // The head and torso share a mesh on several animals. In particular
  // the frill sits almost against the overturned shoulder. Use the same
  // weights for picking, jaw placement, skin, depth and motion.
  soft(mesh:T.SkinnedMesh,i:number){
    const {skinIndex,skinWeight}=mesh.geometry.attributes
    let rigid=0
    for(let k=0;k<4;k++){
      const index=skinIndex.getComponent(i,k)
      if(index===this.skull.x||index===this.skull.y)rigid+=skinWeight.getComponent(i,k)
    }
    return 1-smooth(.056,.394,rigid)
  }
  pit=entries()
  pull=entries()
  lastPit=entries()
  lastPull=entries()
  apply(shader:T.WebGLProgramParametersWithUniforms,depth=false){
    shader.uniforms.skullPair={value:this.skull}
    shader.uniforms.openCount=this.count
    shader.uniforms.pit={value:this.pit}
    shader.uniforms.pull={value:this.pull}
    if(!depth){
      shader.uniforms.oldPit={value:this.lastPit}
      shader.uniforms.oldPull={value:this.lastPull}
    }
  }
  remember(){
    for(let i=0;i<this.count.value;i++){
      this.lastPit[i].copy(this.pit[i])
      this.lastPull[i].copy(this.pull[i])
    }
  }
  add(anchor:Anchor,meal:Mouthful,bodyRadius:number){
    const {center,normal}=anchor
    let best=-1,distance=Infinity
    for(let i=0;i<this.sites.length;i++){
      const s=this.sites[i],n=s.anchor.normal.dot(normal)
      const reach=Math.max(.101,Math.min(1.09*meal.radius,Math.sqrt(s.area)))
      const d=center.distanceTo(s.anchor.center)/reach+Math.max(0,1-n)*.76
      if(d<distance){best=i;distance=d}
    }
    const size=meal.radius*1.08
    if(distance>.674&&this.sites.length<slots){
      best=this.sites.length
      this.sites.push({anchor,area:0,width:0,depth:0,begin:0,rise:0,limit:bodyRadius})
    }
    const site=this.sites[best]
    site.area+=size*size*(site.area?.58:1)
    site.width=this.pit[best].w?1/Math.sqrt(this.pit[best].w):0
    site.depth=this.pull[best].w
    site.begin=meal.time
    site.rise=clamp(.374+.258*meal.radius/Math.max(.15,bodyRadius),.28,.6)
    this.count.value=this.sites.length
  }
  update(time:number){
    for(let i=0;i<this.count.value;i++){
      const s=this.sites[i],{center:c,normal:n}=s.anchor
      const t=smooth(.14,.14+s.rise,time-s.begin)
      const size=Math.sqrt(s.area)
      const width=s.width+(Math.min(s.limit*1.48,size)-s.width)*Math.sqrt(t)
      const depth=s.depth+(Math.min(s.limit*.468,size*.385)-s.depth)*t
      this.pit[i].set(c.x,c.y,c.z,width>.0001?1/(width*width):0)
      this.pull[i].set(-n.x,-n.y,-n.z,depth)
    }
  }
  // Weighted union, not the sum of overlapping depressions. A second
  // nearby bite can widen a cavity without going through the other side.
  offset(x:number,y:number,z:number,out:T.Vector3){
    out.setScalar(0)
    let total=0
    for(let i=0;i<this.count.value;i++){
      const p=this.pit[i],n=this.pull[i]
      if(!n.w)continue
      const f=1-p.w*delta.set(x-p.x,y-p.y,z-p.z).lengthSq()
      if(f<=0)continue
      const w=f*f*n.w
      total+=w
      out.x+=n.x*w*w
      out.y+=n.y*w*w
      out.z+=n.z*w*w
    }
    if(total>0)out.multiplyScalar(1/total)
    return out
  }
  deform(mesh:T.SkinnedMesh,i:number,p:T.Vector3,x:number,y:number,z:number){
    if(this.count.value)p.addScaledVector(this.offset(x,y,z,blend),this.soft(mesh,i))
  }
}

export const lossUniforms=`
  uniform int openCount;
  uniform vec4 pit[${slots}];
  uniform vec4 pull[${slots}];
`

export const lossVertex=lossUniforms+`
  uniform vec2 skullPair;
  float flexible(){
    vec4 delta=min(abs(skinIndex-skullPair.x),abs(skinIndex-skullPair.y));
    return smoothstep(.606,.944,dot(step(vec4(.5),delta),skinWeight));
  }
  #ifdef SURFACE_MOTION
    uniform vec4 oldPit[${slots}];
    uniform vec4 oldPull[${slots}];
  #endif
  vec3 hollow(vec4 centers[${slots}],vec4 moves[${slots}],out mat3 J){
    // J is the full derivative of the displacement. Both the normal
    // and tangent change along the steep inside rim of the cavity.
    vec3 translation=vec3(0.),slope=vec3(0.);
    J=mat3(0.);
    float total=0.;
    for(int i=0;i<openCount;i++){
      vec4 c=centers[i],n=moves[i];
      vec3 d=position-c.xyz;
      float f=max(0.,1.-dot(d,d)*c.w);
      if(f==0.||n.w==0.)continue;
      float w=f*f*n.w;
      vec3 gradient=d*(-4.*f*c.w*n.w);
      vec3 travel=n.xyz*w;
      J+=outerProduct(2.*travel,gradient);
      slope+=gradient;
      translation+=travel*w;
      total+=w;
    }
    if(total>0.){
      translation/=total;
      J=(J-outerProduct(translation,slope))/total;
    }
    float soft=flexible();
    J*=soft;
    return translation*soft;
  }
`

// The edge of the hide, fat just under it and the muscle below have
// different albedo, roughness and height. Coordinates follow the same
// open faces as the moving skin, even when the animal rolls in the water.
export const exposed=`
  if(zone<.5&&openCount>0&&vSoft>.019){
    float footprint=length(fwidth(p))*unit;
    float deepest=0.;
    vec2 plane=vec2(0.);
    float spread=0.;
    float depth=0.;
    for(int i=0;i<openCount;i++){
      vec4 c=pit[i],m=pull[i];
      vec3 delta=(p-c.xyz)*sqrt(c.w);
      if(dot(delta,delta)>1.46||m.w<=0.)continue;
      vec3 n=-m.xyz;
      vec3 x=normalize(cross(abs(n.y)>.92?vec3(1.,0.,0.):vec3(0.,1.,0.),n));
      vec3 y=cross(n,x);
      vec2 uv=vec2(dot(delta,x),dot(delta,y));
      float side=smoothstep(-.4,.09,dot(normalize(vAxis),n));
      float edge=length(vec3(uv*vec2(.91,1.14),dot(delta,n)*1.25));
      float width=(1.-edge)*side*smoothstep(0.,.12,m.w*unit)*vSoft;
      if(width>deepest){
        deepest=width;
        plane=uv;
        spread=inversesqrt(max(.000001,c.w))*unit;
        depth=m.w*unit;
      }
    }
    if(deepest>0.){
      // Broken crescents where the dental row pulled across scales.
      vec2 q=plane*spread;
      float lod=log2(max(.0002,footprint*384.));
      vec4 fleck=textureLod(hideMap,vec3(.633*q,0.),max(lod-.66,0.))-.5;
      vec4 dint=textureLod(hideMap,vec3(q*1.912+.16*fleck.ga,0.),max(lod+.97,0.))-.5;
      vec2 reach=plane+vec2(.11*fleck.a,.06*dint.g);
      float tear=.052*sin(q.x*21.+q.y*26.+2.7*fleck.g)+.021*cos(q.y*44.+2.8*cow.g);
      float rim=deepest-.314+tear+.24*fleck.a+.159*dint.a+.112*fleck.g+.14*seam;
      rim-=.069*reach.y+.05*cos(11.*reach.x)*smoothstep(.2,.62,abs(reach.y));
      float torn=smoothstep(-.018,.034,rim);
      float border=smoothstep(-.23,-.047,rim+.097*dint.g+.11*speck);
      // Large fascicles, darker splits between bundles, a fine fibrous
      // grain, then islands of pale connective tissue just under the skin.
      vec2 uv=vec2(q.x+.12*q.y,q.y+.057*sin(7.*q.x+q.y*7.)+.083*fleck.g+.019*dint.g);
      vec4 cords=textureLod(hideMap,vec3(uv*vec2(.232,1.34),0.),max(lod-.03,0.));
      vec4 tissue=textureLod(hideMap,vec3(uv*vec2(.732,6.14),0.),max(lod+1.86,0.));
      float bundles=smoothstep(.188,.715,cords.a+.31*cords.g-.123+.33*dint.g);
      float thread=(tissue.g-.5)+.57*(tissue.a-.5);
      float fascia=band((rim-.066)*25.)*smoothstep(.029,.31,fleck.a+.46*seam+.67*dint.g+.46*thread+.066);
      float seamLine=band((cords.g-.536)*46.)*smoothstep(.363,.77,cords.a+.52*thread);
      float deep=smoothstep(.047,.481,rim+.153*fleck.g-.146*bundles);
      // The bony ridges are fixed to the trunk as the opening widens.
      float ribLine=p.z*unit+.22*pow(abs((p.y-bodyY)*unit),1.53)+.017*dint.g+.007*seam;
      float core=sin(10.49*ribLine+1.146);
      float ribs=band(4.35*core)*(1.-smoothstep(.82,1.36,abs(p.z*unit)));
      float bone=ribs*smoothstep(.207,.394,depth)*smoothstep(.105,.362,rim+.257*dint.g-.19*fleck.a);
      float age=remains.x;
      float cheek=smoothstep(.019,.15,rim)*(1.-smoothstep(.209,.424,rim));
      vec3 raw=mix(vec3(.091,.0034,.0042),vec3(.311,.022,.014),.29+.59*bundles+.39*thread+.38*seam+.19*cheek);
      raw*=clamp(.65+.38*cheek-.537*deep+.356*dint.a+.13*speck,.146,1.153);
      raw+=vec3(.079,.027,.02)*seamLine*(.65+.37*thread);
      raw=mix(raw,vec3(.425,.158,.099)*(.583+.53*speck),fascia*.87);
      raw=mix(raw,vec3(.537,.297,.143)*(.611+.57*fleck.g+.29*speck),bone);
      raw*=vec3(1.-.49*age,1.-.23*age,1.-.26*age);
      natural=mix(natural,.163*natural+vec3(.053,.0021,.0024),border*.93);
      natural=mix(natural,raw,torn);
      friction=mix(friction,-.381+.134*age+.094*bone+.082*speck+.045*thread,border);
      height=mix(height,-2.14-.837*deep+2.01*bundles+.729*thread+.48*seamLine+1.8*bone,torn)+1.85*fascia;
      reliefMix*=1.-.957*torn;
    }
  }
`
