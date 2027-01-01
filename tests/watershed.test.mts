import test from 'node:test'
import assert from 'node:assert/strict'
import {volcano} from '../src/terrain.ts'
import {highGroves} from '../src/render/uplands.ts'
import {initialTerrain,levels,patchData,size,subdivisions} from '../src/render/landform.ts'
import {catchment,watershed} from '../src/render/watershed.ts'

// Evaluate the same texel centres and diagonal as in the actual mesh.
test('the mountain field covers both sides of the caldera and resolves the terrain below the ash',()=>{
  const tiles=initialTerrain(),field=watershed(tiles)
  const {x:x0,z:z0,width,height,spacing}=catchment
  assert.equal(field.length,width*height*4)
  const decode=(p:number)=>((field[p]*256+field[p+1])/128)-40
  const cells=new Set<number>()
  let inlet=Infinity,rim=-Infinity,flows=0,lee=0
  for(const {x,z,steps:n,bed} of tiles){
    const p=bed.pos
    const l=n+1,sx=(p[3*n]-x)/n,sz=(p[l*n*3+2]-z)/n
    for(let i=0;i<height;i+=3){
      const bz=z0+(i+.5)*spacing
      const row=(bz-z)/sz,b=Math.floor(row)
      if(b<0||b>=n)continue
      for(let j=0;j<width;j+=3){
        const bx=x0+(j+.5)*spacing
        const col=(bx-x)/sx,a=Math.floor(col)
        if(a<0||a>=n)continue
        const index=i*width+j,k=4*index
        assert.ok(!cells.has(index))
        cells.add(index)
        const m=3*(b*l+a)+1
        const u=col-a,v=row-b
        const value=u+v<=1?p[m]+(p[m+3]-p[m])*u+(p[m+l*3]-p[m])*v:
          p[m+3*l+3]*(v+u-1)+p[m+3*l]*(1-u)+p[m+3]*(1-v)
        const y=decode(k)
        assert.ok(Math.abs(value-y)<.0041,`height disagreement at ${bx}, ${bz}`)
        const radius=Math.hypot(bx-volcano.x,bz-volcano.z)
        if(radius<6)inlet=Math.min(inlet,y)
        if(radius<30)rim=Math.max(rim,y)
        if(radius<176&&field[k+3]>124)flows++
        if(radius<176&&field[k+2]<192)lee++
      }
    }
  }
  assert.equal(cells.size,Math.ceil(width/3)*Math.ceil(height/3))
  assert.ok(inlet<116&&rim>129&&rim-inlet>23)
  assert.ok(flows>81&&lee>124)
})

test('normal vectors respect the different north and east spacing of a perimeter tile',()=>{
  const n=72,l=n+1,delta=1e-5
  const {pos:p,normal}=patchData(-384,-672,size*8,n,size*7)
  for(let i=1;i<n;i++)for(let j=1;j<n;j++){
    const k=3*(i+j*l)
    const dx=p[k+4]-p[k-2],dz=p[k+l*3+1]-p[k-l*3+1]
    assert.ok(Math.abs(2*size*8/n*normal[k]+dx*normal[k+1])<delta)
    assert.ok(Math.abs(2*size*7/n*normal[k+2]+dz*normal[k+1])<delta)
  }
})

test('upland trees stay rooted when the slope changes subdivision',()=>{
  const tiles=initialTerrain()
  const trees=highGroves(watershed(tiles))
  let checked=0
  for(const {x,z,steps,bed,distance} of tiles){
    const stems=trees.filter(t=>t.x>=x&&t.z>=z&&t.x<bed.pos[3*steps]&&t.z<bed.pos[3*(steps+1)*steps+2])
    if(!stems.length)continue
    checked+=stems.length
    const densities=Number.isFinite(distance)?[...levels.map(l=>l.steps),subdivisions(Infinity)]:[steps]
    for(const n of densities){
      const p=(n===steps?bed:patchData(x,z,size,n)).pos,l=n+1
      for(const tree of stems){
        const col=(tree.x-x)*n/(p[n*3]-x),row=(tree.z-z)*n/(p[3*n*l+2]-z)
        const i=Math.floor(col),j=Math.floor(row),u=col-i,v=row-j,k=3*(i+j*l)+1
        const height=u+v<=1?p[k]*(1-u-v)+p[k+3]*u+p[k+l*3]*v:
          p[k+3*l+3]*(v+u-1)+p[k+3*l]*(1-u)+p[k+3]*(1-v)
        // The lowest ring sits 45.5% of the tree's scale below its pivot.
        assert.ok(tree.y-.13-.455*tree.scale<height,`floating tree at ${tree.x}, ${tree.z}`)
        assert.ok(tree.y-.13+tree.scale>height,'buried crown')
      }
    }
  }
  assert.ok(checked>5000)
  assert.equal(checked,trees.length)
})
