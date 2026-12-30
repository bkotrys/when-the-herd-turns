import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Vector3, AnimationMixer, LoopOnce } from 'three'

// Read only geometry, bindings and tracks. No image decoder or DOM is needed.
export async function readRig(name,source=false) {
  const prefix=source?'../.cache/animals/':'../public/animals/'
  const file=await readFile(new URL(prefix+name+'.glb',import.meta.url))
  const length=file.readUInt32LE(12)
  const data=JSON.parse(file.toString('utf8',20,20+length))
  delete data.images
  delete data.textures
  delete data.materials
  for(const mesh of data.meshes)for(const primitive of mesh.primitives) delete primitive.material
  const gltf=Buffer.from(JSON.stringify(data))
  const padded=(gltf.length+3)&~3
  const clean=Buffer.alloc(20+padded+file.length-(20+length),32)
  file.copy(clean,0,0,20)
  clean.writeUInt32LE(clean.length,8)
  clean.writeUInt32LE(padded,12)
  gltf.copy(clean,20)
  file.copy(clean,20+padded,20+length)
  return await new GLTFLoader().parseAsync(clean.buffer,'')
}
function point(bone){
  const v=bone.getWorldPosition(new Vector3())
  return [v.y,v.z].map(x=>x.toFixed(2)).join('/')
}

if (process.argv[1]?.endsWith('/measure-rigs.mjs')) {
 const args=process.argv.slice(2)
 const names=args.length?args:['tyrannosaurus-rex','triceratops','velociraptor','brachiosaurus','pteranodon']
 for(const name of names) {
  const model=await readRig(name),root=model.scene
  const joints={}
  root.traverse(n=>{if(n.isBone)joints[n.name]=n})
  console.log(name, 'height/forward at time fractions 0, .125, ... 1')
  for(const clip of model.animations) {
    if(!['Idle','Walk','Run','Bite','Eat','Charge','Trot','Horn Toss','Rear Up to Feed','Leap and Slash','Fly','Glide','Death','Take Off','Land'].includes(clip.name))continue
    const mixer=new AnimationMixer(root)
    const action=mixer.clipAction(clip).setLoop(LoopOnce,1)
    action.clampWhenFinished=true
    action.play()
    const samples=[]
    const foot=['Walk','Run','Trot','Charge'].includes(clip.name)
    for(let i=0;i<=8;i++) {
      mixer.setTime((i/8)*clip.duration)
      root.updateMatrixWorld(true)
      samples.push(foot?[point(joints.LeftFoot),point(joints.LeftHand || joints.LeftWingHand)].join(' '):
        point(joints.Head)+' '+point(joints.Jaw_End)+' '+joints.Jaw.rotation.x.toFixed(2))
    }
    console.log(clip.name,samples.join(' | '))
    mixer.stopAllAction()
  }
 }
}
