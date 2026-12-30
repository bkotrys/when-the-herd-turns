import test from 'node:test'
import assert from 'node:assert/strict'
import {levels,patchData,subdivisions,tileDistance,size} from '../src/render/landform.ts'
import {smooth} from '../src/math.ts'
import {ground} from '../src/terrain.ts'

test('contracted ridges reproduce every parent vertex, normal, trail and skirt',()=>{
  for(const [x,z] of [[-240,0],[-48,-48],[192,144],[0,0]])for(const {steps:n} of levels){
    const fine=patchData(x,z,size,n),coarse=patchData(x,z,size,n/2),parent=fine.parent!
    const l=n+1,r=n/2+1
    for(let i=0;i<fine.pos.length/3;i++){
      const a=i*3
      const u=Math.round((fine.pos[a]-x)*n/size),v=Math.round((fine.pos[a+2]-z)*n/size)
      const ix=u>>1,iz=(v+1)>>1
      let k=ix+r*iz
      if(i>=l*l){
        const edge=Math.floor((i-l*l)/l)
        k=r*r+edge*r+[ix,iz,r-1-ix,r-1-iz][edge]
      }else if(n===96)assert.ok(Math.abs(fine.pos[a+1]-ground(fine.pos[a],fine.pos[a+2]))<.00001)
      assert.ok(Math.abs(parent[i*8+3]-coarse.pos[k*3+1])<.00002)
      for(let j=0;j<3;j++){
        assert.equal(parent[i*8+j],coarse.normal[k*3+j])
        assert.equal(parent[i*8+j+4],coarse.data[k*4+j])
      }
      assert.equal(parent[i*8+7],size/n)
    }
  }
})

test('coarsening cannot invert a face, even when a band crosses a cell diagonally',()=>{
  for(const {near,far,steps} of levels){
    const step=size/steps
    for(let a=0;a<6.28;a+=.134)for(let d=near-3;d<far+4;d+=.17){
      const offsetX=d*Math.cos(a),offsetZ=d*Math.sin(a)
      const xy=(i:number,j:number)=>{
        const m=smooth(near,far,Math.hypot(i*step-offsetX,j*step-offsetZ))
        return [i-(i&1)*m,j+(j&1)*m]
      }
      const area=([x,z]:number[],[u,v]:number[],[w,y]:number[])=>(v-z)*(w-x)-(y-z)*(u-x)
      for(let i=0;i<2;i++)for(let j=0;j<2;j++){
        const a=xy(i,j),b=xy(i+1,j),c=xy(i,j+1),d=xy(i+1,j+1)
        assert.ok(area(a,c,b)>=-1e-10)
        assert.ok(area(b,c,d)>=-1e-10)
      }
    }
  }
})

test('every mesh switch fits entirely between adjacent distance bands',()=>{
  for(const [i,{far,steps}] of levels.entries()){
    assert.equal(subdivisions(far+5,steps/2),steps)
    assert.equal(subdivisions(far+6,steps/2),steps/2)
    assert.equal(subdivisions(far+10,steps),steps)
    assert.equal(subdivisions(far+11,steps),steps/2)
    if(i+1<levels.length)assert.ok(far+11+Math.SQRT2*size<levels[i+1].near)
  }
  assert.equal(subdivisions(tileDistance(-240,0,290,210)),96)
  assert.equal(subdivisions(tileDistance(-240,-48,290,210)),96)
})
