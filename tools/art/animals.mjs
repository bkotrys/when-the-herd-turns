// Preserve the complete hierarchy, skin, UVs and animation data. Detailed
// keratin and scale relief is applied in the game. Spend the texture budget
// on pigment and trim the much larger, relatively weak tangent-space maps.
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {MeshoptSimplifier} from 'meshoptimizer'

await MeshoptSimplifier.ready

const root=new URL('../../',import.meta.url)
const folder=new URL('public/animals/',root)
const keys=['tyrannosaurus-rex','triceratops','velociraptor','brachiosaurus','pteranodon',
  'ankylosaurus','parasaurolophus','stegosaurus','spinosaurus']
const pad=n=>(n+3)&~3
const sources=fileURLToPath(new URL('tools/prepare-animals.mjs',root))
execFileSync(process.execPath,[sources,'--offline','--all'],{stdio:'inherit'})
await mkdir(folder,{recursive:true})

function joinGLB(d,views){
  const blocks=[]
  let position=0
  for(const [i,v] of d.bufferViews.entries()){
    const data=views[i]
    v.byteOffset=position
    v.byteLength=data.length
    position+=pad(data.length)
    blocks.push(data,Buffer.alloc(pad(data.length)-data.length))
  }
  d.buffers[0].byteLength=position
  const json=Buffer.from(JSON.stringify(d))
  const header=Buffer.alloc(28+pad(json.length),32)
  header.write('glTF')
  header.writeUint32LE(2,4)
  header.writeUint32LE(header.length+position,8)
  header.writeUint32LE(pad(json.length),12)
  header.write('JSON',16)
  json.copy(header,20)
  header.writeUint32LE(position,header.length-8)
  header.write('BIN\0',header.length-4)
  return Buffer.concat([header,...blocks])
}

// Store two extra index buffers only. Using the same skinned vertices
// preserves rig weights and keeps the full silhouette close to the camera.
function silhouettes(d,views){
  for(const mesh of d.meshes){
    const prim=mesh.primitives[0],faces=d.accessors[prim.indices],p=d.accessors[prim.attributes.POSITION]
    if(faces.count<3600)continue
    assert.equal(p.componentType,5126)
    assert.equal(faces.componentType,5123)
    const points=views[p.bufferView],indices=views[faces.bufferView]
    const stride=(d.bufferViews[p.bufferView].byteStride||12)/4
    const verts=new Float32Array(points.buffer,points.byteOffset+(p.byteOffset||0),p.count*stride)
    const tris=new Uint32Array(new Uint16Array(indices.buffer,indices.byteOffset+(faces.byteOffset||0),faces.count))
    const levels=[]
    for(const [ratio,error] of [[.28,.0047],[.085,.019]]){
      const size=3*Math.floor(faces.count/3*ratio)
      const [copy]=MeshoptSimplifier.simplify(tris,verts,stride,size,error,['RegularizeLight'])
      const bytes=Buffer.from(new Uint16Array(copy).buffer)
      const bufferView=d.bufferViews.length
      d.bufferViews.push({buffer:0,byteLength:bytes.length,target:34963})
      views.push(bytes)
      levels.push(d.accessors.length)
      d.accessors.push({bufferView,componentType:5123,count:copy.length,type:'SCALAR'})
    }
    mesh.extras={...mesh.extras,silhouettes:levels}
  }
}

async function prepare(name){
  const path=name+'.glb',blob=await readFile(new URL('.cache/animals/'+path,root))
  const end=20+blob.readUint32LE(12)
  const d=JSON.parse(blob.toString('utf8',20,end))
  const views=d.bufferViews.map(v=>blob.subarray(end+8+v.byteOffset,end+8+v.byteOffset+v.byteLength))
  assert.equal(d.buffers.length,1)
  assert.equal(d.asset.extras.license,'CC BY 4.0')
  await Promise.all(d.materials.map(async m=>{
    const compact=async (texture,size,quality,colour=false)=>{
      if(!texture)return
      const image=d.images[d.textures[texture.index].source]
      assert.equal(image.mimeType,'image/jpeg')
      const data=views[image.bufferView]
      const raw=sharp(data)
      const {width}=await raw.metadata()
      if(width<=size)return
      views[image.bufferView]=await raw.resize({width:size}).jpeg({
        quality,chromaSubsampling:colour?'4:2:0':'4:4:4',optimiseCoding:true
      }).toBuffer()
    }
    const p=m.pbrMetallicRoughness
    // Eyes receive a procedural iris in the renderer.
    await compact(p.baseColorTexture,m.name==='Eye'?96:1536,89,true)
    await compact(m.normalTexture,1024,83)
    if(m.occlusionTexture&&p.metallicRoughnessTexture)assert.equal(m.occlusionTexture.index,p.metallicRoughnessTexture.index)
    await compact(p.metallicRoughnessTexture,512,84)
  }))
  silhouettes(d,views)
  d.asset.extras.modifications='Reduced texture maps, extra index sets for When the Herd Turns. Full meshes and animation data are unchanged. See CREDITS.md.'
  const output=joinGLB(d,views)
  await writeFile(new URL(path,folder),output)
  console.log(path,blob.length,'→',output.length)
}
for(const name of keys)await prepare(name)
