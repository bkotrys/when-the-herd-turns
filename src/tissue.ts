import {BufferAttribute,SkinnedMesh,type Group} from 'three'
import type {Kind} from './sim/species.ts'

export const files:Record<Kind,string> = {
  rex:'tyrannosaurus-rex',trike:'triceratops',raptor:'velociraptor',
  brachio:'brachiosaurus',ptera:'pteranodon',
  anky:'ankylosaurus',para:'parasaurolophus',stego:'stegosaurus',spino:'spinosaurus'
}

interface Block {kind:Kind;mesh:string;count:number}

// The two channels follow the original glTF vertex order. All silhouette
// index sets refer to those same vertices and all animals share the buffer.
export function readTissue(data:ArrayBuffer){
  const view=new DataView(data)
  if(view.getUint32(0)!==0x48445431)throw Error('Invalid tissue header')
  let offset=8+view.getUint32(4,true)
  const blocks:Block[]=JSON.parse(new TextDecoder().decode(new Uint8Array(data,8,offset-8)))
  const fields=new Map<string,BufferAttribute>()
  for(const {kind,mesh,count} of blocks){
    const block=new Uint8Array(data,offset,count*2)
    fields.set(kind+'/'+mesh,new BufferAttribute(block,2,true))
    offset+=block.length
  }
  if(offset!==data.byteLength)throw Error('Incomplete tissue data')
  return (kind:Kind,scene:Group)=>{
    scene.traverse(mesh=>{
      if(!(mesh instanceof SkinnedMesh)||mesh.name.startsWith('Eye'))return
      const field=fields.get(kind+'/'+mesh.name)
      if(!field||field.count!==mesh.geometry.attributes.position.count)throw Error('Wrong tissue geometry for '+kind)
      mesh.geometry.setAttribute('tissue',field)
    })
  }
}
