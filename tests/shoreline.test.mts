import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Shoreline} from '../src/render/shoreline.ts'
import {size} from '../src/render/landform.ts'

function floor(steps:number,height:number){
  const pos=new Float32Array((steps+1)**2*3)
  for(let i=1;i<pos.length;i+=3)pos[i]=height
  return {pos}
}
function basin(){
  const gate=new Shoreline()
  for(let i=-8;i<8;i++)for(let j=-7;j<7;j++){
    const edge=i===7||Math.abs(j+.5)>6
    gate.set(i*size,j*size,12,floor(12,edge?69:1.75))
  }
  const lens=new T.PerspectiveCamera(54,16/9,.06,1450)
  lens.position.set(13,10,34)
  lens.lookAt(12,0,-12)
  return {gate,lens}
}
test('a changing terrain subdivision keeps even a single low river sample visible',()=>{
  const {gate,lens}=basin()
  assert.equal(gate.needed(lens,0,0,1080),false)
  // Look down into the small depression rather than across its bank.
  lens.position.set(13,48,6)
  lens.lookAt(12,0,-6)
  for(const n of [12,24,48,96]){
    const bed=floor(n,1.18)
    const vertex=(n+1)*(n-3)+n/4+1
    bed.pos[vertex*3+1]=-.2
    gate.set(0,-size,n,bed)
    assert.equal(gate.needed(lens,0,0,1080),true)
    bed.pos[vertex*3+1]=.61
    gate.set(0,-size,n,bed)
    assert.equal(gate.needed(lens,0,0,1080),false)
    assert.equal(gate.needed(lens,.72,0,1080),true)
  }
})
test('an intervening ridge blocks the whole ray bundle until the camera rises',()=>{
  const {gate,lens}=basin()
  gate.set(0,-size*2,24,floor(24,0))
  assert.equal(gate.needed(lens,0,0,1080),true)
  gate.set(0,-size,24,floor(24,16))
  assert.equal(gate.needed(lens,0,0,1080),false)
  lens.position.y=62
  lens.lookAt(22,0,-82)
  assert.equal(gate.needed(lens,0,0,1080),true)
})
test('new wakes, a view out to sea, an incomplete grid and submersion retain the mirror',()=>{
  const {gate,lens}=basin()
  gate.set(0,0,48,floor(48,.238))
  assert.equal(gate.needed(lens,0,0,1080),false)
  assert.equal(gate.needed(lens,0,.316,1080),true)
  gate.set(0,-7*size,12,floor(12,2))
  lens.lookAt(18,9,-311)
  assert.equal(gate.needed(lens,0,0,1080),true)
  assert.equal(new Shoreline().needed(lens,0,0,1080),true)
  lens.position.y=-1
  assert.equal(gate.needed(lens,0,0,1080),true)
})
