import {desktop,step} from './browser.mjs'
import assert from 'node:assert/strict'

// Turn toward the far bank on the first handoff. The Ankylosaurus and
// Spinosaurus have not been in the main view. Changing distance and
// crossing their silhouettes should not allocate new muscle textures.
await desktop(async({page})=>{
  const route=[
    [56,'+w'],[56,'+Shift'],[143,'-w'],[143,'-Shift'],[143,'+q'],[149,'-q'],
    [170,'+b'],[208,'-b'],[236,'']
  ]
  let tick=0
  for(const [frame,action] of route){
    if(frame>tick)await step(page,frame-tick)
    tick=frame
    if(action)await page.keyboard[action.startsWith('+')?'down':'up'](action.slice(1))
  }
  assert.equal(await page.evaluate(()=>window.game.world.playerAnimal.kind),'trike')
  const seen=new Set()
  for(let i=1;i<=9;i++){
    await page.keyboard.press(String(i))
    const [,kind,id]=await step(page,3)
    assert.equal(await page.evaluate(id=>window.game.rigs[id].silhouette.tier,id),0)
    seen.add(kind)
    await step(page,11)
  }
  const uploads=await page.evaluate(()=>window.uploads)
  const duringPlay=uploads.filter(u=>u.frame>=0)
  const mb=records=>Number((records.reduce((sum,o)=>sum+o.bytes,0)/1048576).toFixed(2))
  console.log({species:seen.size,initialMiB:mb(uploads.filter(u=>u.frame<0)),handoffMiB:mb(duringPlay.filter(u=>u.frame<=236)),duringPlay})
  assert.equal(seen.size,9)
  assert.ok(uploads.some(o=>o.bytes>=1048576),'did not detect the initial morph upload')
  assert.ok(duringPlay.every(u=>u.frame>236),'new morph texture on the first handoff')
  assert.ok(duringPlay.every(o=>o.bytes<1048576),'new muscle texture in play')
},{width:1440,height:810,before:page=>page.addInitScript(()=>{
  window.uploads=[]
  const proto=WebGL2RenderingContext.prototype,upload=proto.texSubImage3D
  proto.texSubImage3D=function(...args){
    const [target,,,,,w,h,layers,,type]=args
    if(target===this.TEXTURE_2D_ARRAY&&type===this.FLOAT){
      window.uploads.push({frame:window.game?Math.round(window.game.world.time*60):-1,bytes:16*w*h*layers})
    }
    return upload.apply(this,args)
  }
})})
