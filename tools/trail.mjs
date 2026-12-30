import {desktop,step,beginCapture} from './browser.mjs'
import assert from 'node:assert/strict'

const label=process.argv[2]||'spoor'
const live=process.argv.includes('--live')
const width=Number(process.env.WIDTH)||1440
await desktop(async ({page,shot})=>{
  const k=page.keyboard
  await k.press('Shift')
  const finish=live?await beginCapture(page,label+'-trail'):null
  const visit=async(t,name)=>{
    if(live)await page.waitForFunction(t=>window.game.world.ticks>=t,t)
    else await step(page,Math.max(1,t-await page.evaluate(()=>window.game.world.ticks)))
    if(!name)return
    const status=await page.evaluate(()=>{
      const {world:w,lens}=window.game,a=w.playerAnimal,p=a.reading
      const u=p&&lens.camera.position.clone().set(p.x,p.y,p.z).project(lens.camera)
      return [a.id,p?.source,w.ticks,p?.time,u?.x,u?.y,lens.camera.fov]
    })
    console.log(name,...status)
    if(!live&&name==='eye'){
      const depth=await page.evaluate(()=>{
        const g=window.game
        const target=g.world.playerAnimal.reading
        const prints=g.terrain.soil.prints,b=prints.buffer,u=prints.uniforms.footprintSpace.value
        const x=Math.floor((.5+(target.x-u.x)*u.z)*b.width)
        const y=Math.floor((.5+(target.z-u.y)*u.z)*b.height)
        const length=56
        const data=new Uint8Array(length*length*4)
        g.renderer.readRenderTargetPixels(b,x-length/2,y-length/2,length,length,data)
        return {x,y,pixels:data.filter((v,i)=>i%4===0&&v>150).length}
      })
      console.log('track centre, deep texels',depth.x,depth.y,depth.pixels)
      assert.ok(depth.pixels>135)
    }
    if(!live)await shot(label+'-'+name)
    if(name==='fresh'||name==='eye'){
      assert.equal(status[1],0)
      assert.ok(Math.max(Math.abs(status[4]),Math.abs(status[5]))<.91)
    }
  }
  await visit(108)
  await k.down('w')
  await k.down('Shift')
  await visit(195)
  await k.up('w')
  await k.up('Shift')
  await k.down('q')
  await visit(202)
  await k.up('q')
  await visit(224)
  await k.down('b')
  await visit(261)
  await k.up('b')
  await visit(349,'before')
  await k.down('f')
  await visit(431,'fresh')
  await k.press('v')
  await visit(508,'eye')
  await k.down('h')
  await visit(533,'label')
  await k.up('h')
  await k.up('f')
  await visit(592,'return')
  if(finish)await finish()
},{width,height:width*9/16,live})
