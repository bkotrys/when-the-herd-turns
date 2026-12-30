import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {Vector3} from 'three'

// Linearise before averaging. A head and torso have different UV charts,
// different texel densities and independent material slots.
const linear=Float64Array.from({length:256},(_,i)=>i<11?i/3294.6:((i/255+.055)/1.055)**2.4)
const parts=[['Body','Body'],['Head_1','Head']]

async function texels(file,doc,material){
  const m=doc.materials.find(m=>m.name===material)
  const id=m.pbrMetallicRoughness.baseColorTexture.index
  const image=doc.images[doc.textures[id].source]
  const view=doc.bufferViews[image.bufferView]
  const start=28+file.readUInt32LE(12)+view.byteOffset
  const {data,info:{width,height,channels}}=await sharp(file.subarray(start,start+view.byteLength))
    .removeAlpha().raw().toBuffer({resolveWithObject:true})
  assert.equal(channels,3)
  return (u,v,target,weight)=>{
    const x=Math.min(width-1,Math.max(0,Math.floor(u*width)))
    const y=Math.min(height-1,Math.max(0,Math.floor(v*height)))
    const i=3*(y*width+x)
    for(let k=0;k<3;k++)target[k]+=weight*linear[data[i+k]]
  }
}

export async function pigmentation(name,rig,radius){
  const file=await readFile(new URL('../../public/animals/'+name+'.glb',import.meta.url))
  const doc=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)))
  const shared=new Map(),vertices=new Map()
  const point=new Vector3(),u=new Vector3(),v=new Vector3()
  for(const [mesh,material] of parts){
    const sample=await texels(file,doc,material)
    const g=rig.meshes.get(mesh).geometry
    const {position,uv}=g.attributes
    const nodes=Array.from({length:position.count},(_,i)=>{
      point.fromBufferAttribute(position,i)
      const key=point.toArray().map(x=>x.toFixed(5)).join('/')
      const first=shared.get(key)
      if(first){
        if(first.mesh!==mesh)first.gap=0
        return first
      }
      const node={mesh,point:point.clone(),gap:Infinity,area:0,rgb:[0,0,0],links:new Set()}
      shared.set(key,node)
      return node
    })
    vertices.set(mesh,nodes)
    const tri=g.index.array
    for(let i=0;i<tri.length;i+=3){
      const ids=[tri[i],tri[i+1],tri[i+2]]
      const [a,b,c]=ids.map(id=>nodes[id])
      u.subVectors(b.point,a.point)
      v.subVectors(c.point,a.point)
      const area=u.cross(v).length()
      if(area<1e-14)continue
      const x=ids.map(id=>uv.getX(id)),y=ids.map(id=>uv.getY(id))
      // Seven samples in each triangle. Integrate in surface area, not
      // image area, so denser charts cannot pull a seam towards their hue.
      const tone=[0,0,0],mx=(x[0]+x[1]+x[2])/3,my=(y[0]+y[1]+y[2])/3
      sample(mx,my,tone,.25)
      for(let j=0;j<3;j++){
        sample(mx+.71*(x[j]-mx),my+.71*(y[j]-my),tone,.125)
        sample(mx-.41*(x[j]-mx),my-.41*(y[j]-my),tone,.125)
      }
      for(const node of [a,b,c]){
        node.area+=area
        for(let k=0;k<3;k++)node.rgb[k]+=area*tone[k]
        if(node!==a)node.links.add(a)
        if(node!==b)node.links.add(b)
        if(node!==c)node.links.add(c)
      }
    }
  }

  const width=Math.min(radius,1.14)*.37
  const edge=[...shared.values()].filter(q=>q.gap===0)
  assert.ok(edge.length>25,name+' has no shared collar')
  // Only walk along the mesh. A lip, eyelid or horn above the collar can
  // be nearby in 3D without belonging to the same patch of skin.
  for(let i=0;i<edge.length;i++){
    const node=edge[i]
    for(const next of node.links){
      const d=node.gap+next.point.distanceTo(node.point)
      if(d<next.gap&&d<width){
        next.gap=d
        edge.push(next)
      }
    }
  }
  for(const q of shared.values())for(let k=0;k<3;k++)q.rgb[k]/=Math.max(1e-16,q.area)
  for(let pass=0;pass<3;pass++){
    for(const node of shared.values()){
      const smooth=node.rgb.map(x=>x*4)
      for(const peer of node.links)for(let k=0;k<3;k++)smooth[k]+=peer.rgb[k]
      node.next=smooth.map(x=>x/(node.links.size+4))
    }
    for(const node of shared.values())node.rgb=node.next
  }
  const fields=new Map()
  for(const [mesh,nodes] of vertices){
    const data=Buffer.alloc(nodes.length*4)
    for(let i=0;i<nodes.length;i++){
      const n=nodes[i]
      for(let k=0;k<3;k++)data[i*4+k]=Math.round(255*Math.sqrt(Math.min(1,n.rgb[k])))
      data[i*4+3]=Math.round(255*Math.min(1,n.gap/width))
    }
    fields.set(mesh,data)
  }
  return fields
}
