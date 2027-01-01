import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { colonies, flightGeometry, Soar } from '../src/render/soaring.ts'
import { coastalGroves } from '../src/render/uplands.ts'
import { stackShape } from '../src/render/stacks.ts'
import { limits } from '../src/terrain.ts'

function data(name:string){
  const b=readFileSync(new URL('../public/valley/'+name+'.bin',import.meta.url))
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength) as ArrayBuffer
}

test('the distant glide and jointed wingbeats share compact topology and complete normals',()=>{
  const bytes=data('soaring')
  const {geo,field}=flightGeometry(bytes)
  const {width,height,data:table}=field.image
  assert.ok(width<3072&&width===2*geo.attributes.position.count)
  assert.ok(height>10&&bytes.byteLength<220000)
  let down=1,up=-1
  for(let i=0;i<table.length;i+=8){
    const len=Math.hypot(table[i+4],table[i+5],table[i+6])
    assert.ok(Math.abs(len-1)<.00001)
    down=Math.min(down,table[i+1])
    up=Math.max(up,table[i+1])
  }
  for(const id of geo.index!.array)assert.ok(id<width/2)
  assert.ok(down< -1.5&&up>1.3)
  assert.throws(()=>flightGeometry(bytes.slice(0,-2)))
})

test('soaring groups clear each other, the playable airspace and the tallest stacks, even in a gale',()=>{
  const rock=stackShape(data('stacks'))
  const trees=coastalGroves(rock)
  const points=rock.attributes.position
  const crown=trees.map(t=>[t.x,t.y+1.06*t.scale,t.z])
  for(let i=0;i<points.count;i++){
    if(points.getY(i)>35)crown.push([points.getX(i),points.getY(i),points.getZ(i)])
  }
  const poses=colonies.map(()=>new Soar())
  let span=Infinity,clearance=Infinity,reserve=Infinity
  for(let tick=0;tick<990*5;tick++){
    for(let i=0;i<colonies.length;i++){
      const a=poses[i].pose(colonies[i],tick*.2,1)
      reserve=Math.min(reserve,Math.max(a.y-68,a.x-limits.east))
      if(a.x>340&&a.z<0&&a.y<52)for(const [x,y,z] of crown){
        if((a.x-x)**2+(a.z-z)**2<36)clearance=Math.min(clearance,a.y-y)
      }
      for(let j=0;j<i;j++){
        const b=poses[j]
        span=Math.min(span,(b.x-a.x)**2+(b.y-a.y)**2+(b.z-a.z)**2)
      }
    }
  }
  assert.ok(span>8*8&&reserve>19&&clearance>5&&clearance<Infinity)
})
