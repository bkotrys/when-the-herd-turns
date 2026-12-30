import {play} from './expedition.mjs'
import assert from 'node:assert/strict'

// Stand behind the conifer at (7,25), aim at the original hunter, then
// strafe clear. A reticle alone must never transfer through the trunk.
const label=process.argv[2]||'conifer'
await play(async({read,k,wait,look,shot,page})=>{
  async function aim(x,y,z){
    const {camera:[px,py,pz],forward:[u,v,w]}=await read()
    const yaw=Math.atan2(x-px,z-pz)-Math.atan2(u,w)
    const pitch=Math.atan2(y-py,Math.hypot(x-px,z-pz))-Math.asin(v)
    await look(Math.round(-Math.atan2(Math.sin(yaw),Math.cos(yaw))/.0027),Math.round(-pitch/.0027),9)
    await wait(2)
    return Math.hypot(x-px,y-py,z-pz)
  }
  async function sight(blocked){
    const a=(await read()).animals[0]
    await aim(a.x+Math.sin(a.yaw)*.86,a.y+3.2,a.z+Math.cos(a.yaw)*.86)
    await k.down('q')
    await wait(4)
    const state=await read()
    console.log(state.ticks,blocked?'behind trunk':'alongside',state.camera.map(v=>+v.toFixed(2)),state.target)
    await shot(label+(blocked?'-hidden':'-clear'))
    assert.equal(state.control,null)
    assert.equal(state.target,blocked?undefined:0)
    assert.equal(await page.locator('.highlight.picked:visible').count(),blocked?0:1)
    await k.up('q')
    await wait(6)
    assert.equal((await read()).control,blocked?null:0)
  }
  await k.press('o')
  await wait(36)
  const span=await aim(10.49,5.63,27.94)
  await k.down('w')
  await wait(Math.round(span/.15))
  await k.up('w')
  await wait(3)
  await sight(true)
  await k.down('d')
  await wait(54)
  await k.up('d')
  await wait(3)
  await sight(false)
})
