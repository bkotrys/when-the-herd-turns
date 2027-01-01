import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {Vector3} from 'three'
import {make} from '../gait.mjs'
import {species} from '../../src/sim/species.ts'

// Cut the skinned mesh horizontally in the final rest pose. Sample both
// edges of a limb and the spaces between the legs. A convex footprint
// would tell a small scavenger that it can reach across an empty space.
function section(rig){
  const mesh=rig.meshes.get('Body'),g=mesh.geometry,f=g.index.array
  const soft=rig.skin.impacts.pressure.loss
  const nodes=Array.from({length:g.attributes.position.count},(_,i)=>
    soft.soft(mesh,i)>.96?mesh.localToWorld(mesh.getVertexPosition(i,new Vector3())):null)
  const radius=rig.animal.radius
  const probes=[]
  const a=new Vector3(),b=new Vector3(),v=new Vector3()
  const spacing=Math.min(.194,radius*.285)
  const low=Math.min(.618,radius*1.12)
  const heights=[low]
  if(low>.46&&radius>.74)heights.push(.312)
  if(radius>.52)heights.push(Math.min(1.52,1.29*radius))
  if(radius>1.3)heights.push(2.42)
  for(const height of heights){
    const crosses=(u,w)=>(u.y>height)!==(w.y>height)
    const cut=(out,u,w)=>out.lerpVectors(u,w,(height-u.y)/(w.y-u.y))
    for(let i=0;i<f.length;i+=3){
      const p=nodes[f[i]],q=nodes[f[i+1]],r=nodes[f[i+2]]
      if(!p||!q||!r)continue
      if(crosses(p,q)){
        cut(a,p,q)
        if(crosses(q,r))cut(b,q,r)
        else cut(b,p,r)
      }else if(crosses(q,r)){
        cut(a,q,r)
        cut(b,r,p)
      }else continue
      const count=Math.ceil(a.distanceTo(b)*1.6/spacing)
      for(let j=0;j<count;j++){
        v.lerpVectors(a,b,j/count)
        if(Math.abs(v.z)>radius*2.35||Math.abs(v.x)>radius*2.43)continue
        if(!probes.some(p=>p.distanceToSquared(v)<spacing**2))probes.push(v.clone())
      }
    }
  }
  // Centimetres in the animal's local space, with the ground at y=0.
  return probes.flatMap(v=>v.toArray().map(x=>Math.round(x*100)))
}

const path=new URL('../../src/sim/flanks.json',import.meta.url)
const result={}
for(const kind of species){
  const rig=await make(kind),a=rig.animal
  a.do('die',2)
  a.deadSince=0
  a.elapsed=4
  a.landed=true
  rig.update(4)
  const points=section(rig)
  assert(points.length>18,kind)
  result[kind]=points
  console.log(kind,points.length/3)
}
const output='{\n'+Object.entries(result).map(([k,v])=>'  "'+k+'": '+JSON.stringify(v)).join(',\n')+'\n}\n'
if(process.argv.includes('--check'))assert.equal(await readFile(path,'utf8'),output)
else await writeFile(path,output)
