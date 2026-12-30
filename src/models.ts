import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Kind } from './sim/species.ts'
import {files,readTissue} from './tissue.ts'
export type { Kind }
import type { Model } from './skeleton.ts'
export { instantiate, type Model } from './skeleton.ts'
const loader=new GLTFLoader()
const cache = new Map<Kind,Promise<Model>>()
let tissue:Promise<ReturnType<typeof readTissue>>|undefined
async function loadTissue(){
  const res=await fetch(import.meta.env.BASE_URL+'valley/tissue.bin')
  if(!res.ok)throw Error('Missing tissue measurements')
  return readTissue(await res.arrayBuffer())
}
export function loadModel(kind:Kind) {
  const model=cache.get(kind)
  if(model)return model
  const glb=loader.loadAsync(import.meta.env.BASE_URL+'animals/'+files[kind]+'.glb')
  const ready=Promise.all([glb,tissue??=loadTissue()]).then(async ([gltf,apply]) => {
    apply(kind,gltf.scene)
    const speeds = new Map<string,number>()
    for(const clip of gltf.parser.json.animations) {
      if(clip.extras?.speed) speeds.set(clip.name,clip.extras.speed)
    }
    const levels=new Map<number,import('three').BufferAttribute>()
    for(const mesh of gltf.parser.json.meshes)for(const id of mesh.extras?.silhouettes??[]){
      levels.set(id,await gltf.parser.getDependency('accessor',id))
    }
    return {scene:gltf.scene,levels,clips:new Map(gltf.animations.map(clip=>[clip.name,clip])),speeds}
  })
  cache.set(kind,ready)
  return ready
}
