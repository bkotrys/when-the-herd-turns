import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Input against a production page. The only clock is the fixed simulation
// step driven by the live renderer. Snapshots can observe but never drive it.
export async function play(run,options={}){
  const outside=[],failed=[]
  const before=async page=>{
    page.on('request',req=>{
      const url=new URL(req.url())
      if(url.protocol!=='data:'&&url.protocol!=='blob:'&&url.hostname!=='127.0.0.1')outside.push(req.url())
    })
    page.on('requestfailed',req=>failed.push([req.url(),req.failure()?.errorText]))
    if(options.before)await options.before(page)
  }
  const width=options.width||Number(process.env.WIDTH)||1920
  await desktop(async({page,shot})=>{
    const k=page.keyboard,m=page.mouse
    const read=()=>page.evaluate(()=>window.valleySnapshot())
    const now=()=>page.evaluate(()=>window.valleyTick)
    async function at(tick){
      await page.waitForFunction(t=>window.valleyTick>=t,tick,{timeout:35000})
    }
    const wait=async n=>at(n+await now())
    const look=async(dx,dy=0,steps=2)=>{
      const x=Math.round((width-dx)*.5),y=Math.round((width*9/16-dy)*.5)
      await m.move(x,y)
      await m.down({button:'right'})
      await m.move(x+dx,y+dy,{steps})
      await m.up({button:'right'})
    }
    await at(1)
    assert.equal(await page.evaluate(()=>typeof window.game),'undefined')
    const start=await read()
    assert.equal(start.control,0)
    assert.equal(start.animals.length,51)
    await k.press('Shift') // unlock only game audio
    await run({page,read,now,wait,at,look,k,m,shot,start})
    const end=await read()
    assert.equal(end.audio,'running')
    assert.ok(end.camera.every(Number.isFinite)&&!end.paused)
    assert.equal(end.control,end.observer?null:end.subject)
    assert.ok(end.ticks>start.ticks)
    assert.deepEqual(outside,[])
    assert.deepEqual(failed,[])
  },{port:Number(process.env.PORT)||4192,release:true,query:'?sample',width,height:width*9/16,before})
}
