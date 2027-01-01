/** Isolated lighting and a turntable for inspecting skinned meshes in development. */
import * as T from 'three'
import {loadModel} from './models.ts'
import {species,type Kind} from './sim/species.ts'
import {Animal,type Action} from './sim/animal.ts'
import {Rig} from './render/pose.ts'

const portrait=location.search.includes('field')
const renderer=new T.WebGLRenderer({alpha:portrait,canvas:document.querySelector<HTMLCanvasElement>('canvas')!,antialias:true})
renderer.setSize(innerWidth,innerHeight)
renderer.toneMapping=T.ACESFilmicToneMapping
renderer.toneMappingExposure=1.18
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
const scene=new T.Scene()
scene.background=new T.Color('#aeaea2')
const hemi=new T.HemisphereLight('#e4f2ff','#ceb99f',1.98)
const sun=new T.DirectionalLight('#fff1d2',2.92)
sun.castShadow=true
sun.shadow.mapSize.set(2048,2048)
sun.shadow.bias=-.0002
sun.shadow.normalBias=.006
const rim=new T.DirectionalLight('#fff3dc',1.55)
const floor=new T.Mesh(new T.PlaneGeometry(240,240).rotateX(-Math.PI/2),new T.ShadowMaterial({opacity:.34}))
floor.receiveShadow=true
scene.add(hemi,sun,sun.target,rim,rim.target,floor)
if(portrait){
  scene.background=null
  floor.visible=false
  sun.color.set('#ffda9d')
  sun.intensity=3.9
  hemi.color.set('#cedae0')
  hemi.groundColor.set('#cbaf92')
  hemi.intensity=1.72
  rim.color.set('#ffdc94')
  rim.intensity=5.28
}
const grey=new T.MeshStandardMaterial({color:'#aaa99f',roughness:.7,side:T.DoubleSide})
const lens=new T.PerspectiveCamera(33,innerWidth/innerHeight,.009,244)

let rig:Rig|undefined
let active=-1
async function draw(kind:Kind,view:string,mode:string,t:number,plain=false){
  if(!rig||rig.animal.kind!==kind){
    if(rig)scene.remove(rig.root)
    const model=await loadModel(kind)
    const a=new Animal(species.indexOf(kind),kind,0,0,0)
    if(location.search.includes('young'))a.calf=true
    a.x=a.y=a.z=a.yaw=0
    rig=new Rig(model,a)
    // The turntable has an unoccluded hemisphere and a single shadow map.
    // Supply their physical values in place of the valley lighting volumes.
    for(const mesh of rig.meshes.values()){
      const m=mesh.material
      if(!(m instanceof T.MeshStandardMaterial))continue
      m.defines={...m.defines,
        sunTransmittance:'1.0',gridLight:'vec4(1.0)',
        lightFootprint:'vec4(0.00048828125,1.0,0.00465,1.0)'}
    }
    rig.feet.elevation=()=>0
    scene.add(rig.root)
    active=0
  }
  const a=rig.animal,s=a.species
  a.walk=mode==='walk'||mode==='run'?1:0
  a.gait=mode==='run'?1:0
  a.stride=t
  const inspect=mode==='recoil'||mode==='display'
  a.do((a.walk||mode==='flight'||mode==='glide'||mode==='idle'||inspect?'none':mode) as Action,1)
  if(mode==='browse'){
    a.do('eat',1)
    a.goal={x:0,y:9.12,z:7.214}
  }
  if(mode==='sip'){
    a.do('drink',1)
    a.goal={x:0,y:.032,z:6.99}
  }
  a.air=mode==='flight'||mode==='glide'
  a.elapsed=t
  if(a.air)a.y=3
  else a.y=0
  a.exertion=mode==='flight'?1:0
  a.flap=a.exertion
  rig.feet.reset()
  active+=.125
  if(inspect)active=10+t
  a.woundAt=mode==='recoil'?10:0
  a.displayAt=mode==='display'?10:-1e4
  a.wound=mode==='recoil'?.46:0
  a.pain=mode==='recoil'?Math.exp(-3.8*t):0
  rig.update(active)
  if(portrait&&(kind==='rex'||kind==='spino'||kind==='raptor')){
    const jaw=rig.bones.get('Jaw')!
    jaw.rotation.x=kind==='rex'?-.061:-.18
    jaw.updateMatrixWorld(true)
  }
  const head=rig.bones.get('Head')!.getWorldPosition(new T.Vector3())
  const target=head.clone()
  const size=({rex:1.75,trike:2.28,raptor:.25,brachio:1.47,ptera:1.46,anky:1.13,para:1.46,stego:1.12,spino:2.41})[kind]
  target.z+=size*(kind==='trike'?.147:.251)
  target.y+=size*(kind==='trike'?.089:-.052)
  const width=s.muzzle+s.tail
  let cameraOffset=new T.Vector3(1,.17,.63)
  let d=size*1.41
  switch(view){
    case 'icon':
    case 'field': {
      const [reach,rise,span,yaw,pitch]=(view==='icon'?{
        rex:[.351,-.216,2.11,.805,.079],trike:[.119,.043,2.345,.81,.165],
        raptor:[.293,-.147,1.936,.779,.126],brachio:[.364,-.12,2.006,.78,.039],
        ptera:[.15,-.068,1.142,1.35,.043],anky:[.129,-.091,1.842,.83,.146],
        para:[.056,-.045,2.164,.671,.096],stego:[.26,-.136,1.86,.63,.123],
        spino:[.247,-.18,1.795,.951,.127],
      }:{
        rex:[.229,-.172,2.079,.631,.045],trike:[.129,.15,2.02,.58,.128],
        raptor:[.273,-.091,1.91,.56,.052],brachio:[.199,-.082,1.975,.58,.027],
        ptera:[.183,-.032,1.153,1.3,.063],anky:[.176,-.04,1.71,.56,.18],
        para:[-.03,.097,2.13,.478,.069],stego:[.152,-.089,1.62,.49,.063],
        spino:[.312,-.157,1.65,.767,.115],
      })[kind]
      cameraOffset.set(1,pitch,yaw)
      d=size*span
      target.z=head.z+size*reach
      target.y=head.y+size*rise
      break
    }
    case 'snout':cameraOffset.set(.24,.07,1);d=size*1.61;break
    case 'side':cameraOffset.set(1,0,0);d=size*1.56;break
    case 'pupil':{
      const eye=rig.meshes.get('Eye_R')!
      if(!eye.geometry.boundingBox)eye.geometry.computeBoundingBox()
      const box=eye.geometry.boundingBox!
      target.set(0,0,0)
      const n=eye.geometry.attributes.position.count,temp=new T.Vector3()
      for(let i=0;i<n;i++)target.add(eye.localToWorld(eye.getVertexPosition(i,temp)))
      target.multiplyScalar(1/n)
      cameraOffset.set(-1,.03,.321)
      d=box.getSize(temp).z*6.37
      break
    }
    case 'eye':cameraOffset.set(1,.06,.32);d=size*.56;target.z=head.z+size*.22;target.y=head.y+size*.11;break
    case 'mouth':cameraOffset.set(.92,-.22,.39);d=size*1.12;target.y-=size*.16;break
    case 'left':cameraOffset.set(-1,.03,.19);break
    case 'top':cameraOffset.set(.07,1,.04);d=width*1.89;target.set(0,s.chest,0);break
    case 'back':cameraOffset.set(.68,.35,-1);d=width*.67;target.set(0,s.chest*.89,s.skull*.47);break
    case 'full':cameraOffset.set(1,.016,.095);d=width*1.11;target.set(0,s.height*.5,(s.muzzle-s.tail)*.5);break
    case 'three':cameraOffset.set(.8,.21,1);d=width*1.03;target.set(0,s.height*.51,s.muzzle*.14);break
    case 'wings':cameraOffset.set(.16,.88,.84);d=7;target.set(0,a.y+1,0);break
    case 'flight':cameraOffset.set(.043,.26,-1);d=6.61;target.set(0,a.y+1,0);break
    case 'over':cameraOffset.set(.01,1,.05);d=6.76;target.set(0,a.y+1,0);break
    case 'below':cameraOffset.set(.04,-1,.49);d=6.8;target.set(0,a.y+1,0);break
    case 'profile':cameraOffset.set(1,.052,.03);d=4.53;target.set(0,a.y+1,.138);break
    case 'beak':cameraOffset.set(1,.15,.07);d=1.785;target.set(head.x,head.y,head.z+.237);break
    case 'land':cameraOffset.set(.36,.29,.94);d=6.65;target.set(0,a.y+1,.043);break
    case 'feet':cameraOffset.set(1,.208,.47);d=s.radius*4.77;target.set(0,s.radius*.82,0);break
    case 'neck':cameraOffset.set(1,.01,.095);d=14.32;target.set(0,8.514,4.212);break
    case 'body':cameraOffset.set(1,.01,.075);d=24.32;target.set(0,6.124,0);break
    case 'chest':cameraOffset.set(.96,.04,.22);d=width*.62;target.set(0,s.chest,s.skull*.51);break
  }
  if(a.fighting&&['side','snout','head','left','mouth'].includes(view)){
    target.y-=size*.257
    target.z-=size*.059
    d*=1.616
  }
  lens.position.copy(target).addScaledVector(cameraOffset.normalize(),d)
  lens.lookAt(target)
  const r=Math.max(width*.7,size*1.9)
  sun.target.position.copy(target)
  rim.target.position.copy(target)
  sun.position.copy(target).addScaledVector(new T.Vector3(.512,1,.55),r*1.4)
  rim.position.copy(target).addScaledVector(new T.Vector3(-.72,.69,-.74),r)
  if(portrait){
    sun.position.copy(target).addScaledVector(new T.Vector3(.55,.743,1.062),r)
    rim.position.copy(target).addScaledVector(new T.Vector3(-.956,.564,-.733),r)
  }
  Object.assign(sun.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:.01,far:r*4})
  sun.shadow.camera.updateProjectionMatrix()
  scene.overrideMaterial=plain?grey:null
  renderer.render(scene,lens)
  return [a.kind,view,renderer.info.render.triangles]
}
Object.assign(window,{draw,ready:true})
