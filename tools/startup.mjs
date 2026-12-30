import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Send the first movement as soon as the document is interactive, while
// the game bundle is still in flight. No modifications to the game clock.
const mode=process.argv[2]||'move'
assert.ok(['move','release','eyes','watch'].includes(mode))
const before=async page=>{
  await page.addInitScript(()=>window.addEventListener('keydown',()=>performance.mark('input'),{once:true}))
  await page.route(/\/assets\/game-.*\.js$/,async route=>{
    await new Promise(resolve=>setTimeout(resolve,300))
    await route.continue()
  })
}
await desktop(async ({page})=>{
  const k=page.keyboard,m=page.mouse
  if(mode==='watch'||mode==='eyes'){
    await k.press(mode==='watch'?'o':'v')
    await page.waitForFunction(()=>window.valleyTick>0)
    const s=await page.evaluate(()=>{
      const w=window.valleySnapshot()
      return {observer:w.observer,eyes:w.eyes,ticks:w.ticks,transition:w.transition,camera:w.camera}
    })
    console.log(s)
    assert.equal(s.observer,mode==='watch')
    assert.equal(s.eyes,mode==='eyes')
    assert.equal(s.transition,0)
    assert.ok(s.camera[1]>2.5&&s.camera[2]>10)
    return
  }
  await k.down('w')
  if(mode==='release'){
    await k.up('w')
    await k.press('p')
    await k.press('m')
    await page.waitForFunction(()=>window.valleyTick>=17)
    const s=await page.evaluate(()=>{
      const w=window.valleySnapshot()
      return {m:w.survival,p:w.peace,t:w.animals[0].travel,held:w.held}
    })
    assert.deepEqual(s,{m:true,p:true,t:0,held:[]})
    console.log('early release',s)
    return
  }
  await m.move(480,240)
  await m.down({button:'right'})
  await m.move(340,271,{steps:2})
  await m.up({button:'right'})
  await page.waitForFunction(()=>window.valleyTick>=42)
  await k.up('w')
  const s=await page.evaluate(()=>{
    const w=window.valleySnapshot()
    const time=name=>Math.round(performance.getEntriesByName(name)[0]?.startTime)
    return {down:time('input'),bound:time('valley.controls'),connected:time('valley.connected'),live:time('valley.live'),
      travel:w.animals[0].travel,yaw:w.animals[0].yaw,look:w.yaw,audio:w.audio,held:w.held,action:w.animals[0].action}
  })
  console.log(s)
  assert.ok(s.bound<=s.down&&s.down<s.connected&&s.connected<s.live)
  const angle=s.yaw-(Math.PI-.17)
  assert.ok(s.travel>.4&&Math.atan2(Math.sin(angle),Math.cos(angle))>.1,'early movement and look')
  assert.equal(s.action,'none')
  assert.equal(s.audio,'running')
  assert.deepEqual(s.held,[])
},{port:Number(process.env.PORT)||4192,release:true,query:'?sample',width:1440,height:810,before})
