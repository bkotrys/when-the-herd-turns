import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {headlands} from '../src/render/headlands.ts'
import {initialTerrain,levels,patchData,subdivisions,size,type Section} from '../src/render/landform.ts'
import {limits} from '../src/terrain.ts'
import {watershed} from '../src/render/watershed.ts'

// Evaluate the actual diagonals on each side of the change to a fixed mesh.
// A sample from the erosion field is too coarse to catch an exposed base.
function floor(tiles:Section[]){
  const cache=new Map<Section,{n:number,p:Float32Array}[]>()
  return (x:number,z:number)=>{
    const cell=tiles.find(({x:u,z:v,steps,bed})=>x>=u&&z>=v&&
      x<bed.pos[steps*3]&&z<bed.pos[3*steps*(steps+1)+2])!
    assert.ok(cell)
    let meshes=cache.get(cell)
    if(!meshes){
      const ns=Number.isFinite(cell.distance)?[subdivisions(Infinity),...levels.map(l=>l.steps)]:[cell.steps]
      meshes=ns.map(n=>({n,p:n===cell.steps?cell.bed.pos:patchData(cell.x,cell.z,size,n).pos}))
      cache.set(cell,meshes)
    }
    let h=Infinity
    for(const {n,p} of meshes){
      const l=n+1,r=(x-cell.x)*n/(p[n*3]-cell.x),s=(z-cell.z)*n/(p[3*n*l+2]-cell.z)
      const a=Math.floor(r),b=Math.floor(s),u=r-a,v=s-b,k=3*(a+l*b)+1
      const y=u+v<=1?p[k]*(1-u-v)+p[k+3]*u+p[k+l*3]*v:
        p[k+3*l+3]*(v+u-1)+p[k+3*l]*(1-u)+p[k+3]*(1-v)
      h=Math.min(h,y)
    }
    return h
  }
}

test('the coastal cliffs clear the flight boundary and every foot penetrates every terrain mesh',()=>{
  const tiles=initialTerrain(),bed=floor(tiles)
  const cliffs=headlands(watershed(tiles))
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  let triangles=0,bases=0
  for(const g of cliffs){
    const p=g.attributes.position,q=g.index!.array
    assert.equal(g.attributes.weathering.count,p.count)
    assert.ok(p.count>0)
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      assert.ok(Math.max(x-limits.east,z-limits.south,limits.north-z)>14)
      if(i%4!==0)continue
      assert.ok(y<bed(x,z)-.1,'exposed column foot at '+x+', '+z)
      bases++
    }
    const edges=new Map<number,number>()
    for(let i=0;i<q.length;i++){
      const u=q[i],v=q[i%3===2?i-2:i+1]
      const k=Math.min(u,v)*p.count+Math.max(u,v)
      edges.set(k,(edges.get(k)??0)+(u<v?1:-1))
      if(i%3!==0)continue
      a.fromBufferAttribute(p,u)
      b.fromBufferAttribute(p,v)
      c.fromBufferAttribute(p,q[i+2])
      assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-10)
      triangles++
    }
    for(const n of edges.values())assert.equal(n,0,'open seam in the cliff')
  }
  assert.ok(bases>5000&&triangles<80000)
})
