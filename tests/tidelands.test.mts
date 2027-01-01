import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {ground,surface,waterLevel} from '../src/terrain.ts'
import {offshoreLift} from '../src/swell.ts'
import {stackShape} from '../src/render/stacks.ts'
import {rockSites,shoalSites} from '../src/render/spindrift.ts'
import {stacks,mainland} from '../src/render/tidelands.ts'

test('shoreline culling bounds the offshore swells and leaves the upstream ford unchanged',()=>{
  let lowest=0,highest=0
  for(let i=0;i<48000;i++){
    const x=-137+(i*137.071)%514,z=173*Math.sin(i*1.231),t=(i*1.913)%1980
    const flood=(i%231)*.003
    const h=surface(x,z,t,flood)-waterLevel(x,flood)
    if(x<=185){
      const reference=Math.sin(x*.88+z*.51-t*1.9)*.026+Math.sin(x*.34-z*.77-t*1.44)*.022+Math.sin(x*2.07-z*.12-t*3.1)*.008
      assert.ok(Math.abs(h-reference)<1e-10)
    }
    assert.ok(Math.abs(h)<offshoreLift)
    lowest=Math.min(lowest,h)
    highest=Math.max(highest,h)
  }
  assert.ok(highest>.47&&lowest<-.36&&offshoreLift<.94)
})

test('waves meet the pillars and both exposed headlands inside their respective atlas windows',()=>{
  const bytes=readFileSync(new URL('../public/valley/stacks.bin',import.meta.url))
  const geometry=stackShape(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
  const rock=rockSites(geometry),north=shoalSites(-1),south=shoalSites(1)
  assert.ok(rock.length>900&&north.length>165&&south.length>165)
  for(const set of [rock,north,south]){
    const field=set===rock?stacks:mainland
    for(const {x,z,nx,nz} of set){
      assert.ok(x>field.x+4&&x<field.x+field.dx*256-4)
      assert.ok(z>field.z+10&&z<field.z+field.dz*768-10)
      assert.ok(Math.abs(1-Math.hypot(nx,nz))<1e-7)
      if(set===rock)continue
      assert.ok(Math.abs(ground(x,z))<.17)
      assert.ok(ground(x-.53*nx,z-.53*nz)>ground(x+.53*nx,z+.53*nz))
    }
  }
})
