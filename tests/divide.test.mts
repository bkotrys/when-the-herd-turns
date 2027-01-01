import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {initialTerrain,beyond} from '../src/render/landform.ts'
import {stackShape} from '../src/render/stacks.ts'
import {coastalGroves} from '../src/render/uplands.ts'
import {ground,limits} from '../src/terrain.ts'

test('the divide leaves the entire collision region and a camera margin unchanged',()=>{
  let cells=0
  for(let z=limits.north-29;z<=limits.south+29;z+=2.76)
    for(let x=limits.west-29;x<=limits.east+29;x+=2.61){
      assert.equal(beyond(x,z),ground(x,z))
      cells++
    }
  assert.ok(cells>40000)
})

test('fixed mountain tiles agree along every common edge including intermediate vertices',()=>{
  const tiles=initialTerrain().filter(o=>!Number.isFinite(o.distance))
  let checked=0,transitions=0
  for(const a of tiles)for(const b of tiles){
    if(a.steps<b.steps||a===b)continue
    const across=a.z===b.z&&Math.abs(a.x-b.x)===384
    if(!across&&!(a.x===b.x&&Math.abs(a.z-b.z)===336))continue
    const n=a.steps,m=b.steps
    const vertex=(i:number,last:boolean,steps:number)=>across?
      (last?steps:0)+i*(steps+1):i+(last?steps*(steps+1):0)
    const high=across?a.x<b.x:a.z<b.z
    if(n!==m)transitions++
    for(let i=0;i<=n;i++){
      const t=i*m/n,j=Math.floor(t),u=t-j
      const k=vertex(i,high,n),p=vertex(j,!high,m),q=vertex(Math.min(m,j+1),!high,m)
      for(let d=0;d<3;d++){
        const point=b.bed.pos[p*3+d]*(1-u)+b.bed.pos[q*3+d]*u
        assert.ok(Math.abs(a.bed.pos[k*3+d]-point)<.000032)
      }
      checked++
    }
  }
  assert.ok(checked>6800&&transitions>=16)
})

test('sea stack is a connected, submerged mesh with an open passage and rooted trees',()=>{
  const bytes=readFileSync(new URL('../public/valley/stacks.bin',import.meta.url))
  const geo=stackShape(Uint8Array.from(bytes).buffer)
  const p=geo.getAttribute('position'),index=geo.index!.array
  const root=Array.from({length:p.count},(_,i)=>i)
  const find=(k:number):number=>{
    while(root[k]!==k){root[k]=root[root[k]];k=root[k]}
    return k
  }
  for(let i=0;i<index.length;i+=3){
    const first=find(index[i])
    root[find(index[i+1])]=first
    root[find(index[i+2])]=first
  }
  assert.equal(new Set(root.map(find)).size,1)
  geo.computeBoundingBox()
  assert.ok(geo.boundingBox!.min.y< -6&&geo.boundingBox!.min.x>limits.east+29)
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide}))
  const ray=new T.Raycaster()
  const clear=(y:number,z:number)=>{
    ray.set(new T.Vector3(300,y,z),new T.Vector3(1,0,0))
    return !ray.intersectObject(mesh).length
  }
  for(let y=1;y<=13;y+=2)for(let z=-34;z<=-26;z+=2){
    assert.ok(clear(y,z))
    assert.ok(!clear(21,z)&&!clear(y,-53)&&!clear(y,-15))
  }
  const plants=coastalGroves(geo)
  assert.ok(plants.length>=40)
  const surface=new Set<string>()
  for(let i=0;i<p.count;i++)surface.add([p.getX(i),p.getY(i),p.getZ(i)].join(','))
  for(const {x,y,z} of plants)assert.ok(y>5&&surface.has([x,y,z].join(',')))
})
