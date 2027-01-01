import { readFile,writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import * as T from 'three'
import { MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { readRig } from '../measure-rigs.mjs'
import { Animal } from '../../src/sim/animal.ts'
import { Rig } from '../../src/render/pose.ts'

// Long-shot pteranodons share a single, small pose atlas. Sample after
// the game's camber, shoulder, wing-root and bill corrections. Positions
// for every frame refer to precisely the same vertices on the animal.
const input=new URL('../../public/animals/pteranodon.glb',import.meta.url)
const output=new URL('../../public/valley/soaring.bin',import.meta.url)
const src=await readFile(input)
const len=src.readUInt32LE(12)
const doc=JSON.parse(src.toString('utf8',20,20+len))
const gltf=await readRig('pteranodon')
const animal=new Animal(0,'ptera',0,0,0)
animal.y=0
animal.clearance=41
animal.air=true
animal.speed=11
const rig=new Rig({scene:gltf.scene,clips:new Map(gltf.animations.map(c=>[c.name,c])),speeds:new Map()},animal)
const steps=14
function pose(row){
  rig.poseTime=0
  animal.stride=row?((row-1)/steps):0
  animal.flap=row?1:0
  rig.update(0,true,0,1)
  rig.root.updateMatrixWorld(true)
}
const v=new T.Vector3()
function sample(mesh,i){
  mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld)
  v.y-=1.12
  return v
}
pose(0)
await MeshoptSimplifier.ready
const points=[],colour=[],elements=[]
for(const [part,target,slot] of [['Body',684,0],['Head_1',234,1],['Wing_L',291,2],['Wing_R',291,2]]){
  const mesh=rig.meshes.get(part)
  const geometry=mesh.geometry
  const ref=doc.materials[slot].pbrMetallicRoughness.baseColorTexture.index
  const view=doc.bufferViews[doc.images[doc.textures[ref].source].bufferView]
  const bytes=src.subarray(28+len+view.byteOffset,28+len+view.byteOffset+view.byteLength)
  const image=await sharp(bytes).resize(128,128).removeAlpha().raw().toBuffer()
  const {uv,position}=geometry.attributes
  const xyz=new Float32Array(position.count*3)
  for(let i=0;i<position.count;i++)sample(mesh,i).toArray(xyz,3*i)
  const [indices,error]=MeshoptSimplifier.simplify(new Uint32Array(geometry.index.array),xyz,3,target*3,.034,['Permissive'])
  assert.ok(error<.032)
  const compact=new Map()
  for(const id of indices){
    if(!compact.has(id)){
      compact.set(id,points.length)
      points.push({mesh,id})
      const u=Math.floor(uv.getX(id)*128)&127,v=Math.floor(uv.getY(id)*128)&127
      const k=3*(v*128+u)
      colour.push(image[k],image[k+1],image[k+2],slot===2?255:0)
    }
    elements.push(compact.get(id))
  }
}
const count=points.length
assert.ok(count<1536)
const geometry=new T.BufferGeometry()
const position=new T.Float32BufferAttribute(new Float32Array(count*3),3)
geometry.setAttribute('position',position)
geometry.setIndex(elements)
const pixels=Buffer.alloc(count*(steps+1)*8)
for(let row=0;row<=steps;row++){
  pose(row)
  for(const [i,{mesh,id}] of points.entries())sample(mesh,id).toArray(position.array,i*3)
  geometry.computeVertexNormals()
  for(let i=0;i<count;i++){
    const k=(row*count+i)*8
    for(let d=0;d<3;d++)pixels.writeInt16LE(Math.round(position.array[3*i+d]*8192),k+2*d)
    v.fromBufferAttribute(geometry.attributes.normal,i)
    if(v.lengthSq()<.8)v.set(0,1,0)
    v.divideScalar(Math.abs(v.x)+Math.abs(v.y)+Math.abs(v.z))
    const fold=(x,y)=>(1-Math.abs(y))*(x<0?-1:1)
    pixels[k+6]=Math.round(127.5*(1+(v.z<0?fold(v.x,v.y):v.x)))
    pixels[k+7]=Math.round(127.5*(1+(v.z<0?fold(v.y,v.x):v.y)))
  }
}
const head=Buffer.from(new Uint32Array([0x31524150,count,elements.length,steps]).buffer)
const out=Buffer.concat([head,Buffer.from(colour),pixels,Buffer.from(new Uint16Array(elements).buffer)])
if(process.argv.includes('--check'))assert.ok((await readFile(output)).equals(out))
else await writeFile(output,out)
console.log(count,'vertices',elements.length/3,'triangles',steps,'wing positions plus glide',out.length,'bytes')
