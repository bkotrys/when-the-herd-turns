import {readFile, writeFile} from 'node:fs/promises'
import {MeshoptSimplifier as simplify, MeshoptEncoder as encoder} from 'meshoptimizer'
import {clamp, noise, smooth, TAU} from '../../src/math.ts'

// The arch is a three-dimensional field, independent of the landscape
// height function. Positive samples are rock. Intersect tilted lava beds
// with fissures and a weathered tunnel. All distances are in metres.
function rock(x,y,z){
  const bedding=y+.168*z+.148*x
  const lines=1.86*noise(.089*z,.236*bedding,184)+.67*noise(.216*x,.57*bedding,74)
  const cut=noise(.192*z-.025*y,.144*x,91)
  const slant=x+.019*y+.957*cut
  const run=z-.067*y+.163*x+1.18*noise(z*.118,y*.07,68)
  const footing=1-smooth(.4,4.64,y)
  const bank=1-smooth(-.52,12.41,y)
  const block=(u,v,a,b,h,tip)=>{
    const dx=Math.abs((slant-u)/a),dz=Math.abs((run-v)/b)
    const profile=Math.max(dx,dz,.653*dx+.688*dz)
    const stem=(1.-profile)*Math.min(a,b)-.066*y
    return Math.min(stem+bank*1.72+footing*1.43,h+tip*(run-v)-y)
  }
  let signal=Math.max(
    block(-2,-24,14,12,39,.134),block(-9,-32,7.9,11,30,.19),
    block(5,-11,11,10,35,-.84),block(-1,-6,9,10,28,-.43),
    block(1,6,9.3,18,26,-.127),block(3,19,12,11,28,-.35),
    block(-6,23,10,9,22,-.371),block(8,31,9.1,10,14,-.592),
    block(5,42,6,6,9,-.31),block(-9,33,7,5.6,7.8,-.52),
    block(-8,-43,6,8,16,.47),block(-14,-49,5,5,9.6,.37),
    block(5,-52,5.8,4,19,.49),block(8,-55,4,5,11,.38),
    block(3,57,3.8,4,7.2,.17),block(-17,-17,6,13,16,.678),
    block(-15,-29,6,9,20,.96),block(-6,25,4.6,5.3,27,-.67)
  )
  // Tilt and vary the radius along the tunnel. A ledge at the base is
  // undercut at high tide. Isolated fragments sit below the roof.
  const v=z-.116*x-.152*y
  const width=14+.094*x+1.13*noise(.147*x,.134*y,412)
  const crown=Math.sqrt(((v-5.8)/width)**2+(Math.max(-2,y-5.3)/13.84)**2)-1
  signal=Math.min(signal,crown*13+1.32*footing+.36*bank)
  signal=Math.max(signal,block(-14,-8,3.7,4.1,4.6,.08),block(-17,22,4.4,6.1,4.5,-.32),
    block(-21,29,4.6,6.42,3.8,-.57),block(-18,-28,6.81,10.96,4.91,.068),
    block(-11,-15,6,10,18,-.543),block(-4,49,6,4,5.1,-.38))
  const crack=1-Math.abs(noise(z*.097+y*.013,x*.124,681))
  const seam=1-Math.abs(noise(bedding*.283,x*.035,297))
  const jets=.93*cut+1.111*lines+.887*noise(.48*x+.167*z,.43*y,822)
  signal+=jets*.534-1.42*crack**5-1.29*seam**8-.954*(1-smooth(.34,2.38,Math.abs(y-.954)))
  return Math.min(signal,y+8)
}

// One vertex per occupied surface cell, at the mean of the edge
// crossings. Sharing those vertices keeps the soffit welded to the piers.
const step=.587,nx=121,ny=114,nz=272
const plane=nx*ny,count=nx*ny*nz
const values=new Float32Array(count),nodes=new Int32Array(count).fill(-1)
const axis=[1,nx,plane]
const at=(i,j,k)=>i+j*nx+k*plane
for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
  const index=at(i,j,k)
  values[index]=rock((i-63)*step,(j-18)*step,(k-134)*step)
}
// Retain only stone connected to the seabed. A thin spur cut loose
// during erosion cannot hang from empty air.
const queue=new Uint32Array(count)
let active=0
for(let k=1;k<nz-1;k++)for(let j=1;j<18;j++)for(let i=1;i<nx-1;i++){
  const p=at(i,j,k)
  if(values[p]>0){queue[active++]=p;nodes[p]=0}
}
for(let i=0;i<active;i++)for(const d of [1,-1,nx,-nx,plane,-plane]){
  const p=queue[i]+d
  if(values[p]>0&&nodes[p]<0){nodes[p]=0;queue[active++]=p}
}
for(let i=0;i<count;i++)if(nodes[i]<0&&values[i]>0)values[i]=-values[i]
nodes.fill(-1)
const points=[],indices=[]
const centre=new Float64Array(3)
const offsets=Array.from({length:8},(_,v)=>at(v&1,v>>1&1,v>>2&1))
for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
  const index=at(i,j,k)
  const solid=values[index]>0
  let change=false
  for(let corner=1;corner<8;corner++)if((values[index+offsets[corner]]>0)!==solid){change=true;break}
  if(!change)continue
  if(i<1||j<1||k<1||i>=nx-2||j>=ny-2||k>=nz-2)throw Error('Clipped slab '+[i,j,k])
  centre.fill(0)
  let n=0
  for(let corner=0;corner<7;corner++){
    const id=index+offsets[corner],a=values[id]
    for(let d=0;d<3;d++){
      if(corner&(1<<d))continue
      const b=values[id+axis[d]]
      if((a>0)===(b>0))continue
      centre[0]+=corner&1
      centre[1]+=(corner>>1)&1
      centre[2]+=(corner>>2)&1
      centre[d]+=a/(a-b)
      n++
    }
  }
  nodes[index]=points.length
  points.push([i+centre[0]/n,j+centre[1]/n,k+centre[2]/n])
  for(let d=0;d<3;d++){
    if((values[index+axis[d]]>0)===solid)continue
    const a=axis[(d+1)%3],b=axis[(d+2)%3]
    const p=nodes[index],q=nodes[index-a],r=nodes[index-a-b],s=nodes[index-b]
    if(Math.min(q,r,s)<0)throw Error('Missing neighbour')
    if(solid)indices.push(p,q,r,p,r,s)
    else indices.push(p,s,r,p,r,q)
  }
}
await Promise.all([simplify.ready,encoder.ready])
const [faces]=simplify.simplify(Uint32Array.from(indices),Float32Array.from(points.flat()),3,
  3*45600,.0034,['Prune','RegularizeLight'])
// Very thin pieces of enclosed air can each have an interior surface.
// Only the rock surface connected to the base is exposed to the sea.
const parent=Uint32Array.from(points,(_,i)=>i)
function root(i){
  while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
  return i
}
let base=faces[0]
for(let i=0;i<faces.length;i+=3){
  const first=root(faces[i])
  parent[root(faces[i+1])]=first
  parent[root(faces[i+2])]=first
  if(points[faces[i]][1]<points[base][1])base=faces[i]
}
const shell=root(base)
const tris=faces.filter(i=>root(i)===shell)
const [ids,total]=encoder.reorderMesh(tris,true,false)
const vert=new Array(total)
for(let i=0;i<points.length;i++)if(ids[i]<total)vert[ids[i]]=points[i]
if(vert.length>=65536)throw Error('Surface capacity '+vert.length)

// Project sky visibility onto each vertex. Sampling in the original
// field keeps the shade in the arch even beyond the player's shadow map.
const rays=Array.from({length:48},(_,i)=>{
  const y=(i+.5)/48,theta=TAU*.618034*i,r=Math.sqrt(1-y*y)
  return [r*Math.cos(theta),y,r*Math.sin(theta)]
})
function exposure(u,v,w){
  let light=0
  for(const [a,b,c] of rays){
    let t=1.92
    for(;t<93;t=t*1.14+.43){
      const x=Math.round(u+t*a),y=Math.round(v+t*b),z=Math.round(w+t*c)
      if(y>=ny||x<0||x>=nx||z<0||z>=nz||values[at(x,y,z)]>.04)break
    }
    light+=smooth(1,74,t)
  }
  return light/rays.length
}
const data=Buffer.alloc(8+8*vert.length+2*tris.length)
data.writeUInt32LE(vert.length,0)
data.writeUInt32LE(tris.length,4)
for(let i=0;i<vert.length;i++){
  const [u,v,w]=vert[i]
  const x=(u-63)*step,y=(v-18)*step,z=(w-134)*step
  const base=8+i*8
  data.writeInt16LE(Math.round((x*.986+z*.167)*256),base)
  data.writeInt16LE(Math.round(y*256),base+2)
  data.writeInt16LE(Math.round((z*.986-x*.167)*256),base+4)
  data[base+6]=Math.round(255*exposure(u,v,w))
  data[base+7]=Math.round(255*clamp(.559+.267*noise(x*.37+z*.08,y*.61,94)+.282*noise(z*.173,y*.343,825)))
}
for(let j=0;j<tris.length;j++)data.writeUInt16LE(tris[j],8+8*vert.length+2*j)
const path=new URL('../../public/valley/stacks.bin',import.meta.url)
if(process.argv.includes('--check')){
  if(!(await readFile(path)).equals(data))throw Error('Mismatched coastal geology')
}else await writeFile(path,data)
console.log(vert.length+' vertices, '+tris.length/3+' triangles, '+data.length+' bytes')
