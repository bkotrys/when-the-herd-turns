import test from 'node:test'
import assert from 'node:assert/strict'
import {RepeatWrapping} from 'three'
import {irisTile} from '../src/render/eye.ts'
import {scaleEncoding,scaleRelief,shieldRelief,skinTexels} from '../src/render/grain.ts'

test('iris pigment and fibres wrap with no outlier at the polar seam',()=>{
  const tex=irisTile()
  assert.equal(tex,irisTile())
  assert.equal(tex.wrapS,RepeatWrapping)
  assert.ok(tex.generateMipmaps)
  const {width:w,height:h,data}=tex.image
  for(let k=0;k<4;k++){
    let mean=0,squares=0,all=0,seam=0
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=4*(x+y*w)+k
      const diff=Math.abs(data![i]-data![x===w-1?i-4*(w-1):i+4])
      mean+=data![i]
      squares+=data![i]*data![i]
      all+=diff
      if(x===w-1)seam+=diff
    }
    assert.ok(Math.sqrt(squares/(w*h)-(mean/(w*h))**2)>28)
    assert.ok(seam*w<1.6*all)
  }
})

test('scale slopes agree with the periodic height and retain variance in the mip chain',()=>{
  const tile=scaleRelief(),side=skinTexels,n=side*side
  assert.equal(tile,scaleRelief())
  assert.equal(tile.image.depth,5)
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

test('the coarser scale atlas preserves steep ridges and quantized variance on both axes',()=>{
  const side=skinTexels,size=side*side
  const projected=scaleRelief().image.data!.subarray(16*size)
  const [slope,moment]=scaleEncoding[1]
  const source=shieldRelief(side)
  const read=(x:number,y:number)=>{
    const i=4*((side+x)%side+side*((side+y)%side))
    return (source[i]+.092*source[i+2])/255
  }
  let error=0,peak=0,total=0
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const i=4*(x+y*side)
    const u=.5*(read(x+1,y)-read(x-1,y))
    const v=.5*(read(x,y+1)-read(x,y-1))
    error=Math.max(error,Math.abs((projected[i]/255-.5)/slope-u),
      Math.abs((projected[i+1]/255-.5)/slope-v),
      Math.abs(projected[i+2]/(255*moment)-u*u-v*v))
    assert.equal(projected[i+3],source[i])
    peak=Math.max(peak,Math.abs(u),Math.abs(v))
    total+=u*u+v*v
  }
  assert.ok(error<.0017,'Maximum packing error '+error)
  assert.ok(peak>.3&&total/size>.012)
})
