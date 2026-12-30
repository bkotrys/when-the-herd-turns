import {test} from 'node:test'
import assert from 'node:assert/strict'
import {clearSky} from '../src/render/clear-sky.ts'
import type {Obstacle} from '../src/sim/habitat.ts'

const grid={nx:37,nz:37,ny:14,cell:2,rise:2,base:-1}
const conifer:Obstacle={x:0,z:0,y:0,yaw:0,height:22,r:.85,seed:4,type:'conifer',fork:false}
const flat=()=>0
const open=[255,128,128,0]

function sample(data:Uint8Array,i:number,k:number,j=0){
  const a=((k*37+18+j)*37+18+i)*4
  return [...data.subarray(a,a+4)]
}

test('open space has unit sky visibility, no preferred direction and no leaf tint',()=>{
  const data=clearSky([],flat,grid)
  assert.equal(data.length,grid.nx*grid.nz*grid.ny*4)
  for(const z of [-18,0,18])for(const x of [-18,-11,0,14,18])
    for(const h of [0,6,13])assert.deepEqual(sample(data,x,h,z),open)
})

test('the horizontal moment points out from the cliff and recovers above it',()=>{
  const data=clearSky([],x=>x>4?19:0,grid)
  const [light,east,north,leaves]=sample(data,0,0)
  assert.ok(light<200&&light>116)
  assert.ok(east<60)
  assert.equal(north,128)
  assert.equal(leaves,0)
  assert.ok(sample(data,2,0)[0]<light)
  assert.deepEqual(sample(data,0,12),open)
})

test('the canopy is porous, directionally symmetric, and admits different light than stone',()=>{
  const tree=clearSky([conifer],flat,grid)
  const stone=clearSky([{...conifer,type:'boulder',r:4.7}],flat,grid)
  const a=sample(tree,2,0),b=sample(tree,-2,0)
  assert.equal(a[0],b[0])
  assert.equal(a[1]+b[1],256)
  assert.ok(a[1]>128)
  assert.ok(a[3]>8&&a[3]===b[3])
  assert.equal(sample(stone,2,0)[3],0)
  assert.ok(sample(stone,2,0)[0]<a[0])
  assert.deepEqual(sample(tree,0,12),open)
  for(let i=0;i<tree.length;i+=4)assert.ok(tree[i]+tree[i+3]<=256)
})
