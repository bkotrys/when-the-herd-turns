import * as T from 'three'
import { microstructure } from './microstructure.ts'
import { RigidPiece } from './velocity.ts'
import { Branches, V, polar } from './botany.ts'
import type { World } from '../sim/world.ts'
import type { Food } from '../sim/habitat.ts'
import type { Clutch } from '../sim/broods.ts'
import { hash, mix, random, smooth, TAU } from '../math.ts'
import { ground } from '../terrain.ts'

/** Thread stems through a shallow bowl made of soil scraped from its rim.
 * The lower layers hug the same slope as the parent and hatchling. */
function litter(n:Clutch,noise:T.Texture){
  const u=random(73431+n.id)
  const b=new Branches()
  const drum=(t:number,d:number)=>{
    const p=polar(t,d*n.radius)
    p.y=ground(p.x+n.x,n.z+p.z)-n.y+n.radius*(
      .072+.104*Math.exp(-42*(d-.713)**2)+.017*Math.sin(t*7+d*2)+
      .022*Math.sin(t*13.4-d*16)-.224*smooth(.762,1.1,d))
    return p
  }
  const rings=19,seg=57
  for(let i=0;i<=rings;i++)for(let j=0;j<=seg;j++){
    const t=j/seg*TAU
    const d=i/rings
    const p=drum(t,d*(1.096+.064*Math.sin(t*7)))
    const v=(.56+.61*u())*mix(.048,.116,d)
    b.point(p,V(0,1,0),d,t,V(v,v*.62,v*.343),0,0)
    if(i&&j){
      const k=i*(seg+1)+j,l=k-seg-1
      b.indices.push(l-1,k-1,l,l,k-1,k)
    }
  }
  for(let i=0;i<542;i++){
    const t=TAU*u()
    const d=i<138?.7*Math.sqrt(u()):.507+.44*u()
    const len=(.21+.53*u())*(.55+d*.46)
    const v=(.071+.296*u()**1.762)*(.457+.54*d)
    const pigment=V(v,v*(.52+.394*u()),v*(.238+.14*u()))
    const path=[],r=[]
    const thick=n.radius*(.0024+.0097*u()**2)
    const lift=n.radius*(.025+u()*.031)
    const twist=.508*(u()-.5)
    for(let j=0;j<=4;j++){
      const a=j/4
      const p=drum(t+a*len,d+twist*(a-.5)+.028*u())
      p.y+=lift*(.41+Math.sin(a*Math.PI))
      path.push(p)
      r.push(thick*(1-.271*a))
    }
    b.limb(path,r,5,pigment)
    if(i%5===1){
      for(let j=1;j<=3;j++){
        const tip=path[j].clone().add(polar(t+j*len*.25+u()*.32,n.radius*(.039+u()*.112),.028*u()))
        const at=b.positions.length/3
        b.frond(0,path[j],tip,n.radius*.025,.011,u()*.77,pigment,4,.217)
        for(let k=at;k<b.positions.length/3;k++){
          const v=Math.floor((k-at)/3)/4
          const t=Math.max(0,1.64*v-.69)**2
          b.positions[k*3]+=t*(tip.x-b.positions[k*3])
          b.positions[k*3+1]+=t*(tip.y-b.positions[k*3+1])
          b.positions[k*3+2]+=t*(tip.z-b.positions[k*3+2])
        }
      }
    }
  }
  const g=b.build()
  g.computeVertexNormals()
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({roughness:.962,vertexColors:true,side:T.DoubleSide}))
  mesh.material.onBeforeCompile=s=>{
    s.uniforms.nestLitter={value:noise}
    s.vertexShader='varying vec3 seedling;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n seedling=position;')
    s.fragmentShader='varying vec3 seedling; uniform sampler2D nestLitter;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 st=(seedling.xz+seedling.y*vec2(.427,-.52));
        vec3 blot=texture2D(nestLitter,st*.862).rga;
        vec2 bits=texture2D(nestLitter,st*3.13).rb;
        diffuseColor.rgb*=.24+blot.g*.73+blot.r*.47+blot.b*.19+bits.x*.29;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.091,.059,.02),.67*smoothstep(.71,.91,bits.y));
      `)
    microstructure(s,'litter','st*6.37','1.',.89,.2)
  }
  mesh.castShadow=mesh.receiveShadow=true
  mesh.position.set(n.x,n.y,n.z)
  return mesh
}

// Two matching irregular lips share an unbroken pattern in object space.
function half(n:Clutch,f:Food,upper:boolean){
  const b=new Branches()
  const rows=12,cols=47
  const factor=n.kind==='trike'?1.148:n.kind==='raptor'?1.371:1.291
  const tint=n.kind==='trike'?V(.572,.45,.297):n.kind==='raptor'?V(.327,.394,.296):V(.451,.478,.344)
  tint.multiplyScalar(.81+.287*hash(f.id,21))
  for(let j=0;j<=cols;j++){
    const a=TAU*j/cols
    const seam=.23+.372*(hash(j%cols,f.id)-.57)
    for(let i=0;i<=rows;i++){
      const h=upper?mix(seam,1,i/rows):mix(-1,seam,i/rows)
      const w=Math.sqrt(1-h*h)*(1-.144*h)
      const p=polar(a,w,h*factor)
      const normal=polar(a,w+.161*(1-h*h)*h,h/factor+.094*(1-h*h)).normalize()
      const light=.317+.683*smooth(-.86,.2,h)
      b.point(p,normal,j/cols,.5+.5*h,tint.clone().multiplyScalar(light),0,0)
      if(i&&j){
        const k=j*(rows+1)+i,l=k-rows-1
        b.indices.push(l-1,k-1,l,l,k-1,k)
      }
    }
  }
  return b.build()
}

function mineral(){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.81,side:T.DoubleSide})
  m.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 shell;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n shell=position;')
    s.fragmentShader=`
      varying vec3 shell;
      float fleck(vec3 v){
        vec3 p=fract(v*vec3(.107,.217,.138));
        p+=dot(p,p.yzx+17.371);
        return fract((p.x+p.z)*p.y);
      }
      float spot(vec3 v,float upper){
        vec3 cell=floor(v);
        float mark=fleck(cell);
        float r=.07+.26*fleck(cell+23.);
        vec3 j=vec3(fleck(cell+8.),fleck(cell+3.),fleck(cell+5.));
        vec3 local=fract(v)-.31-.38*j;
        return smoothstep(.61-upper,.786-upper,mark)*(1.-smoothstep(.41,1.,length(local)/r));
      }
    `+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float pock=(fleck(floor(shell*107.))-.5)*.117;
      float stain=spot(shell*16.,.13)*.87+spot(shell*5.+pock,shell.y*.113);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.113,.06,.037),min(.873,stain));
      diffuseColor.rgb*=1.+pock*1.72;
      if(!gl_FrontFacing) diffuseColor.rgb=vec3(.274,.189,.126);
    `)
    microstructure(s,'shell','(shell.xz+shell.y*vec2(.429,.69))*1.871','1.',.39,.32)
  }
  return m
}

type Pieces={egg:Food; node:T.Group; lower:T.Mesh; cap:T.Mesh}
export class Nursery {
  nests:{site:Clutch,group:T.Group,pieces:Pieces[]}[]=[]
  constructor(scene:T.Scene,w:World,noise:T.Texture){
    for(const n of w.broods.list){
      const group=new T.Group()
      group.name='Nest '+n.kind
      group.add(litter(n,noise))
      const pieces=n.eggshells.map(egg=>{
        const node=new T.Group()
        const lower=new RigidPiece(half(n,egg,false),mineral())
        const cap=new RigidPiece(half(n,egg,true),mineral())
        lower.castShadow=lower.receiveShadow=cap.castShadow=cap.receiveShadow=true
        node.add(lower,cap)
        node.scale.setScalar(n.shell)
        node.position.set(egg.x,egg.y,egg.z)
        group.add(node)
        return {egg,node,lower,cap}
      })
      this.nests.push({site:n,group,pieces})
      scene.add(group)
    }
  }

  update(w:World,camera:T.PerspectiveCamera){
    for(const {group,site,pieces} of this.nests){
      const d=camera.position.distanceToSquared(group.children[0].position)
      group.visible=d<44*44
      if(!group.visible)continue
      for(const {egg,node,lower,cap} of pieces){
        node.visible=d<26*26
        const elapsed=w.time-egg.lastBite
        const smashed=site.opened!==egg.id
        const t=egg.amount?0:smooth(0,smashed?.24:.817,elapsed)
        const roll=site.handled===egg.id?Math.sin(smooth(0,.692,w.time-site.lastTurn)*Math.PI):0
        const shiver=site.warmth>.82&&egg.amount>0?.044*Math.sin(w.time*29+egg.id*.228):0
        node.rotation.set(.136+.347*hash(egg.id,19)+shiver,egg.angle,.117+.439*roll,'YXZ')
        node.position.y=egg.y+site.shell*(.077*roll-.354*t)
        cap.rotation.x=t*2.52
        cap.position.set(.13*t,2.1*Math.sin(t*Math.PI)-.168*t,1.88*t)
        lower.rotation.z=-t*.984
        lower.position.x=t*(smashed?.51:1.46)
      }
    }
  }
}
