import {desktop,step,beginCapture} from './browser.mjs'
import assert from 'node:assert/strict'

// Two inputs sharing a display frame in the fixed run. In --live let
// normal keyboard timings determine which side of a frame they fall on.
const label=process.argv[2]||'profile'
const keys=process.argv[3]||'123456789'
const live=process.argv.includes('--live')
const width=Number(process.env.WIDTH)||1280
await desktop(async ({page,shot})=>{
  const k=page.keyboard
  await k.press('Shift')
  const finish=live?await beginCapture(page,label+'-watch'):null
  const visit=async n=>{
    if(!live)return step(page,n)
    const goal=await page.evaluate(n=>window.game.world.ticks+n,n)
    await page.waitForFunction(t=>window.game.world.ticks>=t,goal)
  }
  for(const key of keys){
    await k.press(key)
    await visit(61)
    await k.press('o')
    await k.press('v')
    await visit(54)
    const [active,following,subject,clearance]=await page.evaluate(()=>{
      const {world:w,lens}=window.game
      return [w.observer,lens.follow,w.player,lens.lastShoulder]
    })
    console.log(key,subject,active,following,clearance)
    assert.ok(active&&following)
    if(!live)await shot(label+'-'+key)
    else await visit(193)
    await k.press('o')
    await visit(54)
    assert.ok(await page.evaluate(()=>!window.game.world.observer&&!window.game.lens.follow))
  }
  if(finish)await finish()
},{width,height:width*9/16,live})
