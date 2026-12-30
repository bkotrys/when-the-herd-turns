import * as T from 'three'
import { microstructure } from './microstructure.ts'
import { clamp, mix, random, smooth } from '../math.ts'
import { attach } from './anatomical-surface.ts'
import type { Animal } from '../sim/animal.ts'

type Form='contour'|'primary'|'tip'|'crest'|'covert'
interface Root {ids:number[],weights:number[]}

const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const p=v(),q=v(),b=v(),outward=v(),side=v(),previous=v()
const shaft=new T.Color(),streak=new T.Color('#bda177')
const soot=new T.Color('#271f1a'), honey=new T.Color('#94603b')
const russet=new T.Color('#884820'), cream=new T.Color('#d7b885')
const mantle=new T.Color('#333128'), nut=new T.Color('#4f3927')
const edge=new T.Color('#d0b183')

/** A feather is a curved keel and two uneven vanes with a tapered, split end.
 * The wing and tail have long barred pennaceous feathers. The short contour
 * feathers follow the skin at their roots and lie along its local tangent. */
class Vanes {
  position:number[]=[]
  color:number[]=[]
  uv:number[]=[]
  vertices:number[]=[]
  ids:number[]=[]
  weights:number[]=[]
  rand=random(30073)

  add(base:T.Vector3,span:T.Vector3,across:T.Vector3,normal:T.Vector3,
      halfWidth:number,curl:number,tint:T.Color,root:Root,form:Form){
    const long=form==='primary'||form==='tip'
    const n=long?12:form==='covert'?6:3
    const light=.73+this.rand()*.35
    const twist=(this.rand()-.5)*.53
    const offset=this.position.length/3
    const tone=this.rand()
    for(let i=0;i<=n;i++){
      const u=i/n
      const belly=Math.sin(u*Math.PI)
      const width=halfWidth*(long?( .21+.977*Math.pow(belly,.47))*(1-.38*u):.632+.36*belly)
      const delta=width*(i===n?.022:1)
      p.copy(base).addScaledVector(span,u).addScaledVector(normal,curl*belly)
      q.copy(across).addScaledVector(normal,twist*u).normalize()
      for(let j=-1;j<=1;j++){
        const d=delta*(.82+.22*this.rand())*(j<0?.837:1)
        b.copy(p).addScaledVector(q,d*j)
        if(j)b.addScaledVector(normal,-d*.221)
        if(j&&i>0&&i<n)b.addScaledVector(span,.061*(this.rand()-.59))
        if(i===n)b.addScaledVector(span,-Math.abs(j)*.04)
        shaft.copy(tint)
        if(long){
          const bar=clamp(.17+.85*Math.sin((u+tone*.025)*23.81+1.6)+.14*j)
          shaft.lerp(soot,.77*bar).lerp(edge,.314*smooth(.87,1,u))
          if(!j)shaft.lerp(streak,.101)
        }else if(form==='covert')shaft.lerp(cream,smooth(.69,1,u)*(.133+tone*.27))
        else if(form==='crest')shaft.lerp(soot,smooth(.63,.98,u)*.69)
        else shaft.lerp(edge,smooth(.8,1,u)*tone*.14)
        const luminosity=light*mix(.56,1,u)*(!j?1.061:.934)
        this.position.push(b.x,b.y,b.z)
        this.uv.push(u,j)
        this.color.push(shaft.r*luminosity,shaft.g*luminosity,shaft.b*luminosity)
        this.ids.push(...root.ids)
        this.weights.push(...root.weights)
        if(!i||j<0)continue
        const k=offset+i*3+j+1
        this.vertices.push(k-4,k-3,k-1,k-3,k,k-1)
      }
    }
  }
  finish(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.position,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.ids,4))
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(this.weights,4))
    g.setAttribute('color',new T.Float32BufferAttribute(this.color,3))
    g.setIndex(this.vertices)
    g.computeVertexNormals()
    return g
  }
}

function fan(body:T.SkinnedMesh){
  const plumes=new Vanes(),rand=plumes.rand
  const joint=(name:string)=>body.skeleton.bones.findIndex(b=>b.name===name)
  const pin=(name:string,next=name,transition=0):Root=>({
    ids:[joint(name),joint(next),0,0],weights:[1-transition,transition,0,0]
  })
  const colour=new T.Color()
  // Keep the first primaries on the hand. The remaining feathers transfer
  // smoothly onto the ulna and away from the talons as the wing folds.
  for(const s of [-1,1]){
    const limb=s<0?'Right':'Left'
    for(let tier=0;tier<3;tier++){
      const n=tier===0?19:15
      for(let i=0;i<n;i++){
        const t=i/(n-1),along=smooth(.04,.77,t)
        const start=v(s*(.087+.007*tier),.467+.059*t+.007*tier,.317-.132*t)
        const root=pin(limb+'Hand',limb+'ForeArm',smooth(.04,.613,t))
        const size=(1-tier*.249)*(.847+.218*rand()+Math.sin(t*3.31)*.126)
        const span=v(s*(.076+.013*along),-.144+.146*t,-.231+.134*along).multiplyScalar(size)
        const normal=v(s,.13,-.04)
        const across=v().crossVectors(normal,span).normalize()
        colour.copy(tier===0?nut:mantle).lerp(russet,.21*along+.179*rand())
        plumes.add(start,span,across,normal,.015+rand()*.004,.007+tier*.003,colour,root,tier?'covert':'primary')
      }
    }
    for(let i=0;i<17;i++){
      const u=i/16
      const start=v(s*.075,.615-u*.083,.249-.059*u)
      const span=v(s*(.046+u*.026),-.056+u*.024,-.07-u*.036)
      const normal=v(s,.23,.09)
      colour.copy(honey).lerp(mantle,.45+.37*rand())
      plumes.add(start,span,v().crossVectors(normal,span).normalize(),normal,.017,.007,colour,pin(limb+'Arm',limb+'ForeArm',smooth(.69,1,u)),'covert')
    }
    for(let i=0;i<23;i++){
      const u=i/22
      const start=v(s*.007,.677-u*.015,-1.288+.352*u)
      const span=v(s*(.016+.102*Math.sin(Math.PI*u)**.6),.022-.048*u,-.172+.043*u)
      colour.copy(mantle).lerp(russet,.33+.5*u)
      const joint=pin('Tail5','Tail4',.66*smooth(.53,1,u))
      plumes.add(start,span,v().crossVectors(v(0,1,0),span).normalize(),v(0,1,0),.019,.008,colour,joint,'tip')
    }
  }
  return plumes.finish()
}

function undercoat(body:T.SkinnedMesh,head:T.SkinnedMesh){
  const plumes=new Vanes(),rand=plumes.rand
  const colour=new T.Color()
  const direction=v(),origin=v(),span=v()
  const verts=[v(),v(),v()]
  const norms=[v(),v(),v()]
  for(const mesh of [body,head]){
    const g=mesh.geometry,idx=g.index!
    const {position,normal,skinIndex,skinWeight}=g.attributes
    for(let i=0;i<idx.count;i+=3){
      const ids=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)]
      for(let k=0;k<3;k++){
        verts[k].fromBufferAttribute(position,ids[k])
        norms[k].fromBufferAttribute(normal,ids[k])
      }
      const area=outward.subVectors(verts[1],verts[0]).cross(previous.subVectors(verts[2],verts[0])).length()*.5
      const density=verts[0].y>.821?13800:verts[0].z<-.5?3550:5380
      const count=Math.floor(rand()+area*density)
      for(let k=0;k<count;k++){
        const r=Math.sqrt(rand()),s=rand(),weights=[1-r,r*(1-s),r*s]
        origin.set(0,0,0)
        outward.set(0,0,0)
        for(let l=0;l<3;l++){
          origin.addScaledVector(verts[l],weights[l])
          outward.addScaledVector(norms[l],weights[l])
        }
        outward.normalize()
        const {x,y,z}=origin
        if(y<.398||z> .538||z< -1.244)continue
        if(mesh===head&&((y<.93&&z>.476)||(y<.968&&z>.522)))continue
        if(z>.166&&y<.526)continue
        const joint=ids[weights.indexOf(Math.max(...weights))]
        const bone=mesh.skeleton.bones[skinIndex.getX(joint)].name
        if(/Hand|ForeArm|Hock|Foot|Jaw/.test(bone))continue
        if(y<.492&&/Arm/.test(bone))continue
        const root:Root={ids:[],weights:[]}
        for(let h=0;h<4;h++){
          root.ids.push(skinIndex.getComponent(joint,h))
          root.weights.push(skinWeight.getComponent(joint,h))
        }
        const neck=smooth(.697,.887,y)
        const crown=smooth(.882,.989,y)*smooth(.297,.415,z)
        const thigh=/Thigh/.test(bone)
        const tail=smooth(.109,.85,-z)
        const bib=smooth(.22,.8,-outward.y+.48*outward.z)
        const dark=smooth(.14,.89,outward.y)
        const raised=outward.y>.37&&z>.277
        const crest=raised&&y>.874&&z<.539&&Math.abs(x)<.036
        direction.set((rand()-.5)*.421,-.306-neck*.63-(thigh?1.56:0)-.234*rand()+tail*.69,-1)
        if(crest)direction.y=-.12
        direction.addScaledVector(outward,-direction.dot(outward))
        if(direction.lengthSq()<.012)direction.set(.172,-.415,-.82)
        direction.normalize()
        side.crossVectors(outward,direction).normalize()
        const length=(.062+rand()*.031)*(1-.36*neck-.35*crown-.35*tail)*(thigh?.81:1)
        const raisedBy=(.014+.009*rand())*(1-.61*crown-.43*tail)
        span.copy(direction).multiplyScalar(length)
        span.addScaledVector(outward,raisedBy)
        if(crest)span.add(v(0,.005+rand()*.014,-.04+rand()*.02))
        origin.addScaledVector(outward,-.005)
        const patch=clamp(.5+.32*Math.sin((y*16+z*28)+.59*Math.sin(z*12)+.26*rand())+rand()*.202)
        colour.copy(honey).lerp(nut,.18+patch*.65).lerp(mantle,dark*.795)
        colour.lerp(russet,neck*(.16+.55*patch)).lerp(cream,bib*.87)
        if(crest)colour.copy(soot).lerp(russet,rand()*.45)
        if(tail>.37)colour.lerp(mantle,patch*.77)
        plumes.add(origin,span,side,outward,(.010+rand()*.006)*(1-.44*neck-.255*crown-.26*tail),
          raisedBy*.393,colour,root,crest?'crest':'contour')
      }
    }
  }
  return plumes.finish()
}

const cache=new WeakMap<T.BufferGeometry,T.BufferGeometry[]>()
export function feather(root:T.Group,meshes:Map<string,T.SkinnedMesh>,a:Animal,weather:T.Vector4){
  const body=meshes.get('Body')!
  let shapes=cache.get(body.geometry)
  if(!shapes){
    shapes=[fan(body),undercoat(body,meshes.get('Head_1')!)]
    cache.set(body.geometry,shapes)
  }
  const tone=new T.Color().setRGB(.71+.63*a.hue,.85+.3*a.hue,1.19-a.hue*.395)
  const m=new T.MeshStandardMaterial({color:tone,side:T.DoubleSide,roughness:.811,vertexColors:true})
  m.customProgramCacheKey=()=> 'barbs'
  m.onBeforeCompile=shader=>{
    shader.uniforms.skinTime={value:weather}
    shader.uniforms.fledgling={get value(){return a.bornAt>=0?1-smooth(.218,.538,a.size):0}}
    shader.vertexShader='varying vec2 vane;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vane=uv;
    `)
    shader.fragmentShader='varying vec2 vane; uniform vec4 skinTime; uniform float fledgling;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float d=abs(vane.y);
        float stalk=(1.-smoothstep(.0,.051,d))*(1.-vane.x);
        float layer=sin((vane.x-.135*d)*273.61+sin(28.*vane.x)*.69);
        float barb=smoothstep(.15,.83,layer)*.61+.28*sin(vane.x*482.+d*92.);
        if(d>.797+.207*barb+.07*sin(vane.x*36.)+smoothstep(.013,.058,fwidth(vane.x))*.201)discard;
        float wet=clamp(skinTime.x*.49+skinTime.z*.71,0.,1.);
        // Buff tips and a warmer bib give way to adult barring as the
        // small hunter grows. Initials and shadows remain visible beneath.
        float down=fledgling*smoothstep(.04,.31,vane.x)*smoothstep(.006,.078,diffuseColor.r);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.641,.385,.169)*(.81+.24*barb),down*.842);
        diffuseColor.rgb*=1.+layer*.182*(1.-smoothstep(.014,.073,fwidth(vane.x)))+.62*stalk-.23*wet;
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor-=.227*wet;
      `)
    microstructure(shader,'vane','vec2((vane.x-.135*d)*1.89,d*.23)','1.-.49*wet',.63,.387)
  }
  return shapes.map((g,i)=>attach(root,body,i?'Contour feathers':'Flight feathers',g,m))
}
