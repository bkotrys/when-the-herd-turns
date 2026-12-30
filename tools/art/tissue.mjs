import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {Vector3} from 'three'
import {readRig} from '../measure-rigs.mjs'
import {probes} from './probes.mjs'
import {pigmentation} from './pigment.mjs'
import {Animal} from '../../src/sim/animal.ts'
import {Rig} from '../../src/render/pose.ts'
import {files,readTissue} from '../../src/tissue.ts'

const path=new URL('../../public/valley/tissue.bin',import.meta.url)
const blocks=[],parts=[]

// Each side of the open wing has identical UVs, including its boundary.
// The gap across a matched pair is well defined even at a folded margin,
// where an inward ray can miss the opposite surface entirely.
function sheet(g){
  const {position,normal,uv}=g.attributes
  const depth=new Float32Array(position.count),pairs=new Map()
  const p=new Vector3(),q=new Vector3()
  for(let i=0;i<position.count;i++){
    const key=uv.getX(i)+'/'+uv.getY(i)
    if(!pairs.has(key)){pairs.set(key,i);continue}
    const j=pairs.get(key)
    pairs.delete(key)
    assert.ok(p.fromBufferAttribute(normal,i).dot(q.fromBufferAttribute(normal,j))<-.8)
    depth[i]=depth[j]=p.fromBufferAttribute(position,i).distanceTo(q.fromBufferAttribute(position,j))
  }
  assert.equal(pairs.size,0)
  return depth
}
for(const [kind,name] of Object.entries(files)){
  const gltf=await readRig(name)
  const a=new Animal(0,kind,0,0,0)
  const model={scene:gltf.scene,clips:new Map(gltf.animations.map(c=>[c.name,c])),speeds:new Map()}
  const rig=new Rig(model,a)
  const colour=await pigmentation(name,rig,a.species.radius)
  const meshes=[...rig.meshes].filter(([key])=>key!=='Face tissue'&&!key.startsWith('Eye'))
  const sample=probes(meshes.map(([,o])=>o.geometry),a.species.radius)
  for(const [mesh,o] of meshes){
    const {position,normal}=o.geometry.attributes
    const gaps=mesh.startsWith('Wing')?sheet(o.geometry):undefined
    const count=position.count,bytes=Buffer.alloc(count*2),point=new Vector3(),n=new Vector3()
    const thicknesses=[]
    for(let i=0;i<count;i++){
      point.fromBufferAttribute(position,i)
      n.fromBufferAttribute(normal,i)
      const {thickness:chord,visibility}=sample(point,n)
      const thickness=gaps?gaps[i]:chord
      assert.ok(thickness>=0&&thickness<=.500001&&visibility>=0&&visibility<=1)
      thicknesses.push(thickness)
      // More precision in a 5 mm membrane than in a half-metre torso.
      bytes[2*i]=Math.round(255*Math.sqrt(2*thickness))
      bytes[2*i+1]=Math.round(255*visibility)
    }
    parts.push(bytes)
    if(colour.has(mesh))parts.push(colour.get(mesh))
    blocks.push({kind,mesh,count})
    thicknesses.sort((a,b)=>a-b)
    const mm=[.05,.5,.95].map(q=>Math.round(thicknesses[Math.floor(q*count)]*1000))
    console.log(kind,mesh,count,'vertices, 5/50/95% in mm',mm.join(' '))
  }
}
const index=Buffer.from(JSON.stringify(blocks))
const header=Buffer.alloc(8)
header.write('HDT2')
header.writeUint32LE(index.length,4)
const payload=Buffer.concat([header,index,...parts])
const apply=readTissue(payload.buffer.slice(payload.byteOffset,payload.byteOffset+payload.byteLength))
for(const [kind,name] of Object.entries(files))apply(kind,(await readRig(name)).scene)
if(process.argv.includes('--check'))assert.ok(payload.equals(await readFile(path)),'Rebuild tissue.bin')
else await writeFile(path,payload)
console.log(payload.length,'bytes')
