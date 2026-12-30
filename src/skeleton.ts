import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

export interface Model {
  scene:T.Group
  levels?:Map<number,T.BufferAttribute>
  clips:Map<string,T.AnimationClip>
  speeds:Map<string,number>
}

export function instantiate(model:Model) {
  const root=clone(model.scene) as T.Group
  const bones=new Map<string,T.Bone>(), meshes=new Map<string,T.SkinnedMesh>()
  root.traverse(node=>{
    if(node instanceof T.Bone) bones.set(node.name,node)
    if(node instanceof T.SkinnedMesh) {
      node.castShadow=node.receiveShadow=true
      node.frustumCulled=false
      meshes.set(node.name,node)
    }
  })
  const mixer=new T.AnimationMixer(root)
  return {root,bones,meshes,mixer}
}
