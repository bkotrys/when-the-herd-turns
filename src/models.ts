import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Kind } from './sim/species.ts'
const urls:Record<Kind,string> = {
  rex:'tyrannosaurus-rex',trike:'triceratops',raptor:'velociraptor',
  brachio:'brachiosaurus',ptera:'pteranodon',
  anky:'ankylosaurus',para:'parasaurolophus',stego:'stegosaurus',spino:'spinosaurus'
}
export type { Kind }
import type { Model } from './skeleton.ts'
export { instantiate, type Model } from './skeleton.ts'
const loader=new GLTFLoader()
const cache = new Map<Kind,Promise<Model>>()
export function loadModel(kind:Kind) {
  if(!cache.has(kind)) cache.set(kind, loader.loadAsync(import.meta.env.BASE_URL+'animals/'+urls[kind]+'.glb').then(async gltf => {
    const speeds = new Map<string,number>()
    for(const clip of gltf.parser.json.animations) {
      if(clip.extras?.speed) speeds.set(clip.name,clip.extras.speed)
    }
    const levels=new Map<number,import('three').BufferAttribute>()
    for(const mesh of gltf.parser.json.meshes)for(const id of mesh.extras?.silhouettes??[]){
      levels.set(id,await gltf.parser.getDependency('accessor',id))
    }
    return {scene:gltf.scene,levels,clips:new Map(gltf.animations.map(clip=>[clip.name,clip])),speeds}
  }))
  return cache.get(kind)!
}
