import fs from 'node:fs/promises'
import path from 'node:path'
import {MeshoptSimplifier as simplify,MeshoptEncoder as encoder} from 'meshoptimizer'
import sharp from 'sharp'

// Only mesh and UV streams. Colours, normal and roughness live in two
// separate atlases, with the original baked occlusion multiplied into colour.
const root='.cache/haven/',out='public/valley/'
const parts=[
  ['rock_moss_set_01','stone',[2376,362,62]],
  ['tree_stump_01','stump',[4772,646,92]],
  ['pine_roots','root',[2384,476],0],
  ['pine_roots','tangle',[2720,486],1],
  ['dead_tree_trunk','pole',[3944,513,131]],
  ['dead_tree_trunk_02','fallen',[5824,785,141]],
  ['namaqualand_cliff_01','scarp',[5112,1208,241]],
  ['dry_branches_medium_01','brush',[506,137]],
  ['bark_debris_01','slab',[414,82]]
]
const scene={
  asset:{version:'2.0',generator:'When the Herd Turns • field kit'},
  scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],
  buffers:[{byteLength:0}],bufferViews:[],accessors:[]
}
const bin=[]
let offset=0
function attribute(stream,dims){
  const piece=Buffer.from(stream.buffer,stream.byteOffset,stream.byteLength)
  const pad=(-piece.length)&3
  const bufferView=scene.bufferViews.length
  scene.bufferViews.push({buffer:0,byteOffset:offset,byteLength:piece.length,target:dims?34962:34963})
  const base={bufferView,componentType:stream instanceof Float32Array?5126:5123,
    count:stream.length/(dims||1),type:dims?'VEC'+dims:'SCALAR'}
  if(dims===2)base.normalized=true
  if(dims===3){
    base.min=[Infinity,Infinity,Infinity]
    base.max=[-Infinity,-Infinity,-Infinity]
    for(let i=0;i<stream.length;i++){
      base.min[i%3]=Math.min(base.min[i%3],stream[i])
      base.max[i%3]=Math.max(base.max[i%3],stream[i])
    }
  }
  bin.push(piece,Buffer.alloc(pad))
  offset+=piece.length+pad
  scene.accessors.push(base)
  return scene.accessors.length-1
}
await Promise.all([simplify.ready,encoder.ready])
const color=[],face=[]
const resolution=1024
const read=async p=>sharp(p).resize(resolution,resolution).toColourspace('srgb').removeAlpha().raw().toBuffer()
for(const [id,label,targets,material] of parts){
  const slot=color.length
  const folder=path.join(root,id)
  const file=async ext=>fs.readFile(path.join(folder,id+'.'+ext))
  const doc=JSON.parse(await file('gltf'))
  const stream=await file('bin')
  const chan=k=>{
    let a=doc.accessors[k],v=doc.bufferViews[a.bufferView]
    const n={SCALAR:1,VEC2:2,VEC3:3}[a.type]
    const aType={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType]
    if(v.byteStride)throw Error('interleaved')
    return new aType(stream.buffer,stream.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),n*a.count)
  }
  const m=doc.materials[material||0]
  const image=s=>path.join(folder,doc.images[doc.textures[s.index].source].uri)
  const [col,nrm,arm]=await Promise.all([m.pbrMetallicRoughness.baseColorTexture,m.normalTexture,m.pbrMetallicRoughness.metallicRoughnessTexture].map(s=>read(image(s))))
  if([col,nrm,arm].some(q=>q.length!==resolution*resolution*3))throw Error(id)
  for(let i=0;i<col.length;i+=3){
    const ao=id.startsWith('rock')?1:.439+.561*arm[i]/255
    col[i]*=ao;col[i+1]*=ao;col[i+2]*=ao
    nrm[i+2]=arm[i+1]
  }
  const tile={left:(slot%3)*resolution,top:Math.floor(slot/3)*resolution,raw:{width:resolution,height:resolution,channels:3}}
  color.push({...tile,input:col})
  face.push({...tile,input:nrm})
  let j=0
  for(const node of doc.nodes){
    for(const primitive of doc.meshes[node.mesh].primitives){
      if(material!=null&&material!==primitive.material)continue
      const ref=primitive.attributes
      const index=Uint32Array.from(chan(primitive.indices))
      const uv=chan(ref.TEXCOORD_0),pos=chan(ref.POSITION),normal=chan(ref.NORMAL)
      const attr=new Float32Array(pos.length/3*5)
      for(let i=0;i<pos.length/3;i++){
        attr.set(normal.subarray(i*3,i*3+3),i*5)
        attr.set(uv.subarray(2*i,2*i+2),i*5+3)
      }
      let report=[]
      for(let level=0;level<targets.length;level++){
        const key=label+'_'+j+'_'+level
        const options=level===0?['Permissive']:['Permissive','Prune']
        const weights=level===0?[.083,.083,.083,.427,.427]:[.052,.052,.052,.133,.133]
        const [idx,err]=simplify.simplifyWithAttributes(index,pos,3,attr,5,weights,null,targets[level]*3,1,options)
        const [replace,n]=encoder.reorderMesh(idx,true,false)
        if(n>65534||!n)throw Error(key)
        const points=new Float32Array(3*n),norms=new Float32Array(3*n),tex=new Uint16Array(2*n)
        for(let i=0;i<replace.length;i++){
          const to=replace[i]
          if(to>=n)continue
          points.set(pos.subarray(i*3,i*3+3),to*3)
          norms.set(normal.subarray(i*3,i*3+3),to*3)
          const u=Math.min(.999,Math.max(.001,uv[i*2]))
          const v=Math.min(.999,Math.max(.001,uv[i*2+1]))
          tex[2*to]=Math.round((slot%3+u)*65535/3)
          tex[2*to+1]=Math.round((Math.floor(slot/3)+v)*65535/3)
        }
        const data={POSITION:attribute(points,3),NORMAL:attribute(norms,3),TEXCOORD_0:attribute(tex,2)}
        const counts=attribute(Uint16Array.from(idx),0)
        scene.scenes[0].nodes.push(scene.nodes.length)
        scene.nodes.push({mesh:scene.meshes.length,name:key})
        scene.meshes.push({name:key,primitives:[{attributes:data,indices:counts}]})
        report.push(idx.length/3+' '+err.toFixed(3))
      }
      console.log(label,j,report.join(' / '))
      j++
    }
  }
}
scene.buffers[0].byteLength=offset
const info=Buffer.from(JSON.stringify(scene),'utf8')
const json=Buffer.concat([info,Buffer.alloc((-info.length)&3,32)])
const binary=Buffer.concat(bin)
const writeList=a=>Buffer.from(Uint32Array.from(a).buffer)
const glb=Buffer.concat([
  writeList([0x46546c67,2,28+json.length+binary.length,json.length,0x4e4f534a]),json,
  writeList([binary.length,0x004e4942]),binary
])
await fs.writeFile(out+'driftwood.glb',glb)
console.log('driftwood.glb',glb.length)
for(const [layers,name,quality] of [[color,'stones',84],[face,'stone-n',86]]){
  const atlas=sharp({create:{width:resolution*3,height:resolution*3,channels:3,background:'#333'}}).composite(layers)
  const result=await atlas.webp({quality,effort:5,smartSubsample:true}).toFile(out+name+'.webp')
  console.log(name,result.size)
}
