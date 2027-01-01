import * as T from 'three'
import {smooth} from '../math.ts'
import type {Kind} from '../sim/species.ts'
import type {Rig} from './pose.ts'

// Inscribed volumes in the bind pose, attached to individual joints.
// The tail, skull and moving jaw must not leave a shadow behind when
// the animal turns. All distances are metres at full adult scale.
type Volume=[joint:string,height:number,forward:number,radius:number,side?:number]
const shapes:Record<Kind,Volume[]>={
  rex:[
    ['Tail1',3.4,-1.62,.534],['Hips',3.27,-.69,.794],['Spine1',3.2,.29,.93],
    ['Chest',3.31,1.31,.758],['Neck1',3.86,1.92,.574],['Neck2',4.38,2.52,.524],
    ['Head',4.94,3.33,.463],['Head',4.99,3.92,.327],['Head',4.791,4.457,.271],
    ['Jaw',4.524,3.79,.236],['Jaw',4.44,4.316,.206]
  ],
  trike:[
    ['Tail1',2.45,-1.934,.356],['Hips',2.3,-1.053,.783],['Spine1',2.2,-.174,1.016],
    ['Chest',2.166,.842,.934],['Neck1',2.267,1.725,.659],
    ['Head',2.4,2.554,.562],['Head',2.133,3.132,.325],
    ['Head',3.16,2.117,.478,.551],['Head',3.16,2.117,.478,-.551],
    ['Head',2.884,3.56,.116,.331],['Head',2.884,3.56,.116,-.331],
    ['Head',2.863,4.03,.059,.339],['Head',2.859,4.03,.059,-.333]
  ],
  raptor:[
    ['Hips',.586,-.057,.124],['Spine1',.58,.086,.146],['Chest',.613,.219,.109],
    ['Neck2',.826,.39,.066],['Head',.93,.567,.073],['Head',.916,.665,.039]
  ],
  brachio:[
    ['Tail1',4.36,-3.47,.767],['Hips',4.368,-1.947,1.449],['Spine1',4.26,-.32,1.734],
    ['Chest',4.913,1.475,1.512],['Neck1',6.412,2.889,.805],['Neck2',7.463,3.5,.672],
    ['Neck3',8.55,4,.559],['Neck4',9.59,4.5,.456],['Neck5',10.6,5.08,.373],
    ['Head',11.243,5.943,.437],['Head',11.047,6.544,.289]
  ],
  ptera:[
    ['Hips',.781,-.219,.146],['Spine1',.811,-.011,.168],['Chest',.899,.139,.157],
    ['Neck2',1.117,.384,.109],['Head',1.297,.629,.129],['Head',1.153,.947,.069]
  ],
  anky:[
    ['Tail3',.955,-2.523,.246],['Tail5',.911,-3.594,.352],
    ['Hips',1.017,-1.075,.637],['Spine1',1.058,-.258,.849],['Chest',1.033,.786,.756],
    ['Neck1',1.041,1.507,.52],['Head',1.001,2.19,.429],['Head',.904,2.634,.237]
  ],
  para:[
    ['Tail1',2.664,-1.821,.411],['Hips',2.544,-.906,.685],['Spine1',2.514,.048,.779],
    ['Chest',2.473,1.035,.681],['Neck1',2.843,1.762,.422],['Neck2',3.192,2.226,.34],
    ['Head',3.693,3.167,.322],['Head',3.512,3.682,.207]
  ],
  stego:[
    ['Tail3',1.93,-3.313,.203],['Tail1',2.43,-1.777,.463],['Hips',2.3,-.926,.827],
    ['Spine1',2.248,.092,.843],['Chest',1.98,1.074,.656],['Neck2',1.735,2.173,.293],
    ['Head',1.491,3.172,.237],['Head',1.38,3.564,.169]
  ],
  spino:[
    ['Tail1',3.636,-1.796,.56],['Hips',3.53,-.699,.949],['Spine1',3.414,.527,.996],
    ['Chest',3.61,1.882,.793],['Neck1',4.195,2.789,.512],['Neck2',4.57,3.396,.422],
    ['Head',5.022,4.463,.379],['Head',4.965,5.05,.216],['Head',4.81,5.67,.154],
    ['Jaw',4.418,5.548,.147]
  ]
}

const limit=12
export class Part {
  local=new T.Vector3()
  center=new T.Vector3()
  bone:T.Bone
  radius=0
  adult:number
  constructor(s:T.Skeleton,[name,y,z,r,x=0]:Volume){
    const i=s.bones.findIndex(b=>b.name===name)
    this.bone=s.bones[i]
    this.local.set(x,y,z).applyMatrix4(s.boneInverses[i])
    this.adult=r
  }
  pose(size:number){
    this.radius=this.adult*size
    this.center.copy(this.local).applyMatrix4(this.bone.matrixWorld)
  }
}

export const coverSource=`
  uniform int coverCount;
  uniform vec4 neighbour[${limit}];
  // Approximate the cosine-weighted solid angle subtended by the neighbours.
  // Overlapping proxies share most of their cone. Retain the largest and
  // a small contribution from adjacent volumes instead of multiplying them.
  float bodyCover(vec3 p,vec3 n){
    float covered=0.,total=0.;
    for(int i=0;i<coverCount;i++){
      vec4 part=neighbour[i];
      vec3 v=part.xyz-p;
      float inv=inversesqrt(max(.000001,dot(v,v)));
      float s=min(1.,part.w*inv);
      float cap=smoothstep(.281,.648,s);
      float projected=clamp(dot(v,n)*inv+.298*s,.0,1.);
      float a=cap*s*s*mix(projected,1.,.75*smoothstep(.68,1.,s));
      covered=max(covered,a);
      total+=a;
    }
    return min(.864,covered*.795+.152*min(1.,total-covered));
  }
`
export const coverLight=`
  if(coverCount>0){
    vec3 surfacePoint=cameraPosition-vViewPosition*mat3(viewMatrix);
    float block=bodyCover(surfacePoint,nonPerturbedNormal*mat3(viewMatrix));
    reflectedLight.indirectDiffuse*=1.-block;
    reflectedLight.indirectSpecular*=1.-.81*block;
  }
`

// Narrow phase only for nearby pairs. A bounded list makes the shader
// cost independent of the herd size. Rank by the gap to the nearest
// receiving surface relative to the radius of the occluder.
export class BodyShadow {
  readonly parts:Part[]
  readonly count={value:0}
  readonly blockers=new Float32Array(4*limit)
  private ranks=new Float32Array(limit)
  private range=0
  constructor(kind:Kind,skeleton:T.Skeleton){
    this.parts=shapes[kind].map(part=>new Part(skeleton,part))
  }
  uniforms(shader:T.WebGLProgramParametersWithUniforms){
    shader.uniforms.neighbour={value:this.blockers}
    shader.uniforms.coverCount=this.count
  }
  pose(size:number,distance:number){
    this.count.value=0
    this.range=1-smooth(24,36,distance)
    if(this.range>0)for(const part of this.parts)part.pose(size)
  }
  receive(other:BodyShadow){
    const strength=this.range*other.range
    if(!strength||other===this)return
    for(const part of other.parts){
      const {center,radius}=part
      let nearest=3.48
      for(const here of this.parts){
        const d=here.center.distanceToSquared(center)
        const start=here.radius+radius*nearest
        if(start>0&&d<start*start)nearest=(Math.sqrt(d)-here.radius)/radius
      }
      if(nearest>=3.48)continue
      const ranks=this.ranks,b=this.blockers
      const n=this.count.value
      let i=n
      while(i>0&&nearest<ranks[i-1])i--
      if(i>=limit)continue
      const end=Math.min(n+1,limit)
      if(i+1<end){
        ranks.copyWithin(i+1,i,end-1)
        b.copyWithin((i+1)*4,i*4,(end-1)*4)
      }
      this.count.value=end
      ranks[i]=nearest
      center.toArray(b,4*i)
      b[4*i+3]=radius*strength*(1-smooth(2.49,3.48,nearest))
    }
  }
}

export function coverAnimals(actors:Rig[],camera:T.Vector3){
  for(const rig of actors){
    const d=rig.root.visible?rig.root.position.distanceTo(camera):Infinity
    rig.skin.cover.pose(rig.animal.size,d)
  }
  for(let i=0;i<actors.length;i++){
    const a=actors[i]
    if(!a.root.visible||a.root.position.distanceToSquared(camera)>36*36)continue
    for(let j=0;j<i;j++){
      const b=actors[j]
      if(!b.root.visible)continue
      const reach=a.animal.species.muzzle*a.animal.size+b.animal.species.muzzle*b.animal.size+5
      if(a.root.position.distanceToSquared(b.root.position)>reach*reach)continue
      a.skin.cover.receive(b.skin.cover)
      b.skin.cover.receive(a.skin.cover)
    }
  }
}
