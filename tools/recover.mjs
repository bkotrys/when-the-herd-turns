import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Both tests target the release build. Only Chrome's advertised extension
// and its real loss/restoration events are involved, no game state writes.
const port=Number(process.env.PORT)||4192
const optional=process.argv[2]
const settings={release:true,port,width:1200,height:752}
await desktop(async ({page:p,shot})=>{
  await p.waitForFunction(()=>window.valleyTick>66)
  const state=()=>p.evaluate(()=>{
    const {ticks,subject,paused,tracks,impressions,animals,held,pending,observer,peace,survival}=window.valleySnapshot()
    return {ticks,subject,paused,tracks,impressions,animals,held,pending,observer,peace,survival}
  })
  // Downsample a screenshot to measure the area-weighted colour. The
  // antialiasing history, motion blur and exposure history restart on
  // recovery, so comparing individual edge pixels would be misleading.
  const colours=async()=>{
    const pixels=await p.screenshot({style:'body>*:not(canvas){visibility:hidden!important}'})
    return p.evaluate(async bytes=>{
      const bitmap=await createImageBitmap(new Blob([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))]))
      const ctx=new OffscreenCanvas(120,75).getContext('2d')
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(bitmap,0,0,120,75)
      bitmap.close()
      return Array.from(ctx.getImageData(0,0,120,75).data)
    },pixels.toString('base64'))
  }
  const lose=async()=>{
    await p.evaluate(()=>{
      const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl2')
      const extension=gl.getExtension('WEBGL_lose_context')
      if(!extension)throw Error('WEBGL_lose_context unavailable')
      window.restartGraphics=()=>extension.restoreContext()
      extension.loseContext()
    })
    await p.locator('.recovery').waitFor({state:'visible',timeout:3500})
  }
  const recover=async n=>{
    await p.evaluate(()=>window.restartGraphics())
    await p.waitForFunction(count=>performance.getEntriesByName('valley.restored').length===count,n)
    await p.locator('.recovery').waitFor({state:'detached'})
    const error=await p.evaluate(()=>document.querySelector('canvas').getContext('webgl2').getError())
    assert.equal(error,0)
    assert.equal(await p.locator('.pause').isVisible(),true)
  }
  await p.keyboard.press('Escape')
  await p.waitForFunction(()=>window.valleySnapshot().paused)
  const original=await state()
  const a=await colours()
  // Once the world is running, resuming it must not need a connection.
  await p.context().setOffline(true)
  await lose()
  await p.keyboard.press('5')
  await p.keyboard.press('w')
  assert.deepEqual(await state(),original)
  await recover(1)
  assert.deepEqual(await state(),original)
  const b=await colours()
  const drift=[0,1,2].map(channel=>{
    let total=0
    for(let i=channel;i<a.length;i+=4)total+=a[i]-b[i]
    return +(total*4/a.length).toFixed(3)
  })
  assert.ok(drift.every(x=>Math.abs(x)<1.9),JSON.stringify(drift))
  assert.ok(Math.max(...b.filter((_,i)=>i%4===0))>=195)
  if(optional)await shot(optional+'-resumed')
  await p.keyboard.press('Escape')
  await p.keyboard.press('5')
  await p.waitForFunction(t=>window.valleyTick>t+97,original.ticks)
  await p.keyboard.down('Space')
  await p.waitForFunction(()=>window.valleySnapshot().held.includes('Space'))
  await lose()
  await p.keyboard.up('Space')
  const air=await state()
  assert.equal(air.animals[air.subject].kind,'ptera')
  assert.ok(air.paused&&!air.held.length&&!air.pending.length)
  await p.setViewportSize({width:1066,height:696})
  await recover(2)
  assert.deepEqual(await state(),air)
  await p.keyboard.down('w')
  await p.waitForFunction(t=>window.valleyTick>t+30,air.ticks)
  await p.keyboard.up('w')
  const arrived=await state()
  assert.equal(arrived.subject,air.subject)
  assert.equal(arrived.paused,false)
  const render=await p.evaluate(()=>window.valleySnapshot().render)
  assert.equal(render.width,1066)
  assert.ok(render.triangles>100000&&render.textures>150)
  if(optional)await shot(optional+'-flying')
  console.log({drift,paused:original.ticks,flying:air.ticks,resumed:arrived.ticks,render})
},{...settings,query:'?sample'})

const before=async page=>{
  await page.addInitScript(()=>{
    const get=WebGL2RenderingContext.prototype.getExtension
    WebGL2RenderingContext.prototype.getExtension=function(name){
      return /^EXT_color_buffer_(half_)?float$/.test(name)?null:get.call(this,name)
    }
  })
}
await desktop(async ({page:p,errors,shot})=>{
  await p.locator('#opening button').waitFor({state:'visible'})
  assert.match(await p.locator('.arrival-label').innerText(),/WebGL 2.*HDR/)
  assert.equal(errors.length,1,JSON.stringify(errors))
  assert.match(String(errors[0]),/buforami HDR/)
  errors.shift()
  const loads=await p.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.endsWith('.glb')).length)
  assert.equal(loads,0)
  if(optional)await shot(optional+'-unsupported')
  console.log('Missing half-float support explained before loading any animal models.')
},{...settings,before})
