import {test} from 'node:test'
import assert from 'node:assert/strict'
import {weatherMaps} from '../src/render/weather-maps.ts'

test('the cloud volume and the wind field are repeatable after a graphics reset',()=>{
  const {density,noise}=weatherMaps()
  assert.equal(noise.data.length,noise.width*noise.height*4)
  assert.equal(density.data.length,density.width*density.height*density.depth*4)
  const again=weatherMaps()
  assert.deepEqual(again.noise.data,noise.data)
  assert.deepEqual(again.density.data,density.data)
})

test('the four channels of the cloud volume wrap without a visible seam on any face',()=>{
  const {density:{data:d,width:n}}=weatherMaps()
  for(let channel=0;channel<4;channel++){
    for(const step of [1,n,n*n]){
      // Position zero is a grid point of every smooth noise octave.
      // Compare the intervals immediately before and after that point.
      let boundary=0,first=0
      for(let j=0;j<n*n*n;j++){
        if(Math.floor(j/step)%n!==0)continue
        const local=d[4*j+channel]
        boundary+=Math.abs(local-d[4*(j+step*(n-1))+channel])
        first+=Math.abs(local-d[4*(j+step)+channel])
      }
      const ratio=boundary/first
      assert.ok(ratio>.79&&ratio<1.21,'channel '+channel+' stride '+step+' edge ratio '+ratio)
    }
  }
})
