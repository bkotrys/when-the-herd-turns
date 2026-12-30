import './style.css'
import * as T from 'three'
import { instantiate, loadModel } from './models.ts'
import { ground } from './terrain.ts'
import type { Kind } from './models.ts'

const canvas=document.querySelector<HTMLCanvasElement>('#world')!
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
renderer.toneMapping=T.ACESFilmicToneMapping
const camera=new T.PerspectiveCamera(51,1,.05,480)
const scene=new T.Scene()
scene.background=new T.Color('#cbc9c0')
scene.fog=new T.FogExp2('#cbc9c0',0.0095)
const light = new T.DirectionalLight('#fff3dd',3)
light.position.set(-25,22,-12)
Object.assign(light.shadow.camera,{left:-38,right:38,top:38,bottom:-38,near:.1,far:110})
light.castShadow=true
light.shadow.mapSize.set(2048,2048)
light.shadow.normalBias=.021
scene.add(light,new T.HemisphereLight('#fcfdff','#847360',1.45))
const floor=new T.PlaneGeometry(300,300,340,340).rotateX(-Math.PI/2)
const p=floor.attributes.position
for(let i=0;i<p.count;i++)p.setY(i,ground(p.getX(i),p.getZ(i)))
floor.computeVertexNormals()
const bank=new T.Mesh(floor,new T.MeshStandardMaterial({color:'#827a70'}))
bank.receiveShadow=true
const water=new T.Mesh(new T.PlaneGeometry(300,300).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:'#72888e',roughness:0.19,transparent:true,opacity:.61}))
water.receiveShadow=true
scene.add(bank,water)
const options=new URLSearchParams(location.search)
const fixed=options.has('fixed')
const angle=options.get('angle') || 'player'
const marks:[Kind,number,number,number,number][] = [
  ['rex',-1.6,18.3,Math.PI-.17,1], ['trike',0,2,-.18,1],
  ['trike',4,0,-2.16,.52],['trike',7,-4,-1.7,1.08],['brachio',-13,-15,.93,1],['ptera',4,-9,1.8,1],
  ['raptor',-7,14,.82,1]
]
const poses:Record<string,number[]> = {
  player:[1.6,6.6,23.1,1.1,2.1,0],
  side:[15,4,12,0,2.7,11], front:[.6,2.3,-4,-1,3.8,11],
  rex:[11,3.8,18,-1,3.35,17],
  trike:[8,2,4,0,1.35,2],
  herd:[3,3.8,11,0,1.4,-1]
}
async function boot() {
  const rigs = await Promise.all(marks.map(async ([kind,x,z,yaw,size],i) => {
    const model=await loadModel(kind)
    const {root,mixer,bones}=instantiate(model)
    root.rotation.y=yaw
    root.scale.setScalar(size)
    const action=kind==='ptera'?'Fly':i<2?'Walk':'Idle'
    mixer.clipAction(model.clips.get(action)!).play()
    const speed=model.speeds.get(action)??0
    return {root,x,z,yaw,mixer,speed,kind,bones}
  }))
  for(const rig of rigs)scene.add(rig.root)
  if(!options.has('skin'))scene.overrideMaterial=new T.MeshStandardMaterial({color:'#b9b8b2',roughness:.72})
  const shoot=(a:string,time:number)=>{
    const [x,y,z,tx,ty,tz]=poses[a]||poses.player
    camera.position.set(x,y,z)
    camera.lookAt(tx,ty,tz)
    for (const rig of rigs) {
      const px=rig.x+Math.sin(rig.yaw)*rig.speed*time,pz=rig.z+Math.cos(rig.yaw)*rig.speed*time
      rig.root.position.set(px,rig.kind==='ptera'?9:ground(px,pz),pz)
      rig.mixer.setTime(time)
      rig.root.updateMatrixWorld()
    }
    renderer.render(scene,camera)
    return rigs.slice(0,2).map(rig=>['Head','LeftFoot','RightFoot','LeftHand'].map(k=>rig.bones.get(k)?.getWorldPosition(new T.Vector3()).toArray()))
  }
  function resize(){
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(innerWidth,innerHeight,false)
  }
  resize()
  window.addEventListener('resize',resize)
  const start=performance.now()
  if(!fixed)renderer.setAnimationLoop(()=>shoot(angle,((performance.now()-start)/1000)%4))
  shoot(angle,Number(options.get('t')))
  Object.assign(window,{study:{shoot},ready:true})
}
boot()
