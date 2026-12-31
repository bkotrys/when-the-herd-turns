import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DataUtils} from 'three'
import {airTable,atmosphereBytes,molecularPhase,aerosolPhase,elevation,lightRow} from '../src/render/scattering.ts'
import {reference,sunlight} from '../tools/art/optics.mjs'

test('both angular phase functions integrate to one over the sphere',()=>{
  const n=4096
  for(const phase of [molecularPhase,aerosolPhase]){
    let area=0
    for(let i=0;i<n;i++)area+=phase((2*i+1)/n-1)
    assert.ok(Math.abs(area*4*Math.PI/n-1)<.000022)
  }
  assert.ok(aerosolPhase(1)>aerosolPhase(-1)*100)
})

test('interpolated solar transmission follows an independent fine optical depth integral',()=>{
  for(let h=0;h<=90;h+=1.75)for(const y of [.006,.009,.025,.048,.118,.251,.613,.793,1]){
    const approx=sunlight(h,y),actual=reference(h,y)
    for(let i=0;i<3;i++){
      assert.ok(Math.abs(approx[i]-actual[i])<.0014)
      assert.ok(approx[i]>=0&&approx[i]<=1)
    }
  }
  assert.deepEqual(sunlight(0,-.006),[0,0,0])
  const low=sunlight(0,.04),noon=sunlight(0,.91)
  assert.ok(low[0]>low[2]*8&&noon[0]<noon[2]*1.4)
})

test('baked ground transmittance and the twilight row agree with the sky elevation',()=>{
  const data=readFileSync(new URL('../public/valley/air.bin',import.meta.url))
  const {views,lights,azimuths,twilight,night}=airTable
  assert.equal(atmosphereBytes,data.length)
  assert.equal(lightRow(-1),0)
  assert.equal(elevation(0),night)
  assert.equal(elevation(twilight),0)
  assert.equal(elevation(lights-1),1)
  const read=(i:number)=>DataUtils.fromHalfFloat(data.readUInt16LE(i*2))
  for(let j=0;j<lights;j++){
    const height=elevation(j)
    assert.ok(Math.abs(lightRow(height)-j)<1e-10)
    const direct=sunlight(0,height)
    for(let z=0;z<azimuths;z++)for(let k=0;k<3;k++){
      const i=4*(j*views+k+z*views*lights)+3
      assert.ok(Math.abs(read(i)-direct[k])<.0005)
      const diffuse=read(i+azimuths*lights*views*4)
      assert.ok(diffuse>=0&&diffuse<.1)
    }
  }
})
