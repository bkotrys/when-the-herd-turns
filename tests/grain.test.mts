import test from 'node:test'
import assert from 'node:assert/strict'
import {scaleRelief,skinTexels} from '../src/render/grain.ts'

test('scale slopes agree with the periodic height and retain variance in the mip chain',()=>{
  const tile=scaleRelief(),side=skinTexels,n=side*side
  assert.equal(tile,scaleRelief())
  assert.equal(tile.image.depth,3)
  assert.ok(tile.generateMipmaps)
  const data=tile.image.data!
  const sample=(x:number,y:number)=>{
    const i=4*((x+side)%side+side*((y+side)%side))
    return (data[i]+.092*data[i+2])/255
  }
  let sumX=0,sumY=0,moment=0
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const i=(n+x+side*y)*4
    const u=(data[i]/255-.5)/1.69,v=(data[i+1]/255-.5)/1.69
    assert.ok(Math.abs(u-.5*(sample(x+1,y)-sample(x-1,y)))<.0012)
    assert.ok(Math.abs(v-.5*(sample(x,y+1)-sample(x,y-1)))<.0012)
    const m=data[i+2]/(255*6.7)
    assert.ok(Math.abs(m-u*u-v*v)<.0014)
    sumX+=u
    sumY+=v
    moment+=m
  }
  assert.ok(Math.hypot(sumX,sumY)/n<.00001)
  assert.ok(moment/n>.004&&moment/n<.016)
})

test('water caps have finite gradients and no relief outside the covered area',()=>{
  const {data}=scaleRelief().image,n=skinTexels*skinTexels
  let fill=0
  for(let i=8*n;i<12*n;i+=4){
    const mask=data[i+2],x=data[i]-128,y=data[i+1]-128
    assert.ok(data[i+3]<=mask)
    assert.ok(Math.hypot(x,y)<=mask*.5+1)
    fill+=mask
  }
  assert.ok(fill/(255*n)>.09&&fill/(255*n)<.28)
})
