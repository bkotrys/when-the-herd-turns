import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

const release=process.argv.includes('--release')
const drag=process.argv.includes('--drag')
const label=(process.argv[2]||'keys')+(drag?'-drag':'-capture')
const before=async page=>{
  await page.addInitScript(drag=>{
    if(drag)Object.defineProperty(HTMLCanvasElement.prototype,'requestPointerLock',{value:undefined})
    window.visibility=[]
    window.blurs=0
    window.addEventListener('blur',()=>window.blurs++)
    document.addEventListener('visibilitychange',()=>window.visibility.push([document.hidden,window.valleyTick??window.game?.world.ticks]))
  },drag)
}

await desktop(async ({page,shot})=>{
  const ctx=page.context(),cdp=await ctx.newCDPSession(page)
  await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:false})
  const k=page.keyboard,m=page.mouse
  if(release)await page.waitForFunction(()=>window.valleyTick>=1)
  const get=()=>page.evaluate(()=>{
    if(window.valleySnapshot){
      const w=window.valleySnapshot(),a=w.animals[w.subject]
      return {t:w.ticks,muted:w.muted,locked:w.locked,paused:w.paused,error:w.lockFailed,audio:w.audio,
        held:w.held,pending:w.pending,m:w.survival,p:w.peace,o:w.observer,v:w.eyes,follow:w.follow,
        yaw:w.yaw,moving:a.speed>.2,id:w.subject,act:a.action,hp:a.health,cam:w.camera,
        offset:w.transition,help:!document.querySelector('.guide').hidden,
        preview:!document.querySelector('.highlight').hidden,visibility:window.visibility,blurs:window.blurs,reduced:w.reduced}
    }
    const g=window.game,w=g.world,a=w.playerAnimal,i=g.input
    return {t:w.ticks,muted:g.muted,locked:i.locked,paused:g.paused,error:i.lockFailed,audio:g.sound.ctx?.state,
      held:[...i.held],pending:[...i.pending],m:w.survival,p:w.peaceful,o:w.observer,v:g.lens.first,follow:g.lens.follow,
      yaw:g.lens.yaw,moving:a.motion>.24,id:a.id,act:a.action,hp:a.vitality,cam:g.lens.camera.position.toArray(),
      offset:g.lens.transition,help:!g.overlay.guide.hidden,preview:!g.overlay.highlight.hidden,visibility:window.visibility,blurs:window.blurs,reduced:g.lens.reduced}
  })
  const wait=async n=>{
    const goal=(await get()).t+n
    await page.waitForFunction(t=>(window.valleyTick??window.game.world.ticks)>=t,goal,{timeout:4200})
  }
  const clean=await get()
  assert.ok(!clean.locked&&!clean.help&&!clean.paused)
  await m.click(641,392)
  await wait(5)
  let state=await get()
  console.log('capture',state.locked,'paused',state.paused,'action',state.act,'audio',state.audio)
  assert.equal(state.locked,!drag)
  assert.equal(state.act,'none')
  if(drag){
    await m.down()
    await m.move(751,411,{steps:10})
    await m.up()
  }else if(state.locked)await m.move(751,411,{steps:9})
  await wait(3)
  state=await get()
  console.log('after look',state.yaw,state.act,state.held,state.pending)
  assert.equal(state.act,'none')
  assert.ok(Math.abs(state.yaw)>.2)
  await m.click(751,411)
  await wait(4)
  state=await get()
  console.log('action',state.act,state.error)
  assert.equal(state.act,'bite')
  await k.press('Escape')
  await page.waitForTimeout(330)
  const paused=await get()
  await page.waitForTimeout(150)
  assert.equal(paused.t,(await get()).t)
  console.log('pause',paused.paused,paused.locked,paused.audio)
  assert.ok(paused.paused&&!paused.locked)
  await shot(label+'-pause')
  await k.press('Escape')
  await wait(3)
  await k.down('w')
  await k.down('q')
  await wait(5)
  assert.ok((await get()).preview)
  const tab=await ctx.newPage()
  await tab.bringToFront()
  await page.waitForTimeout(162)
  await page.bringToFront()
  await tab.close()
  await page.waitForTimeout(420)
  const back=await get()
  console.log('background',back.held,back.visibility,back.audio,back.paused)
  if(!back.visibility.length){
    await cdp.send('Page.setWebLifecycleState',{state:'frozen'})
    await new Promise(resolve=>setTimeout(resolve,300))
    await cdp.send('Page.setWebLifecycleState',{state:'active'})
    await page.waitForTimeout(171)
    console.log('lifecycle',await get())
  }
  if(!(await get()).blurs&&!(await get()).visibility.length){
    console.log('no browser blur, dispatching event in headless mode')
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
  }
  await cdp.detach()
  assert.deepEqual((await get()).held,[])
  await k.up('w')
  await k.up('q')
  if((await get()).paused)await k.press('Escape')
  await wait(3)
  console.log('after release',await get())
  assert.equal((await get()).id,0)
  await k.press('2')
  await wait(55)
  await m.down()
  await wait(27)
  state=await get()
  console.log('long press',state.act,state.locked)
  if(drag)assert.equal(state.act,'brace')
  await m.up()
  await wait(2)
  if(drag)assert.equal((await get()).act,'charge')
  await k.press('k')
  await k.press('m')
  await k.press('p')
  await k.down('h')
  for(const [width,height] of [[1152,648],[812,464],[740,368],[1920,1080]]){
    await page.setViewportSize({width,height})
    await wait(5)
    console.log('layout',await page.evaluate(()=>{
      const c=document.querySelector('canvas'),h=document.querySelector('.guide')
      return [c.width,c.height,h.clientWidth,h.scrollWidth,h.clientHeight,h.scrollHeight,Math.round(h.getBoundingClientRect().top)]
    }))
    assert.ok(await page.evaluate(()=>{const h=document.querySelector('.guide');return h.clientHeight===h.scrollHeight}))
    await shot(label+'-'+width)
  }
  await k.up('h')
  state=await get()
  assert.ok(state.p&&state.m&&state.muted)
  await k.press('o')
  await wait(28)
  const free=await get()
  assert.ok(free.o)
  await k.down('Space')
  await wait(20)
  await k.up('Space')
  assert.ok((await get()).cam[1]>free.cam[1]+1.5)
  await k.press('v')
  await wait(30)
  assert.ok((await get()).follow)
  await k.press('o')
  await wait(52)
  assert.ok(!(await get()).o)
  const kinds=['rex','trike','raptor','brachio','ptera','anky','para','stego','spino']
  const nearest=kind=>page.evaluate(kind=>{
    const w=window.valleySnapshot?.()||window.game.world
    const a=w.animals[w.subject??w.player]
    const distance=b=>Math.hypot(b.x-a.x,b.z-a.z)
    return w.animals.filter(b=>b.kind===kind&&b.alive).sort((a,b)=>distance(a)-distance(b))[0].id
  },kind)
  for(let i=0;i<24;i++){
    const expected=await nearest(kinds[i%9])
    await k.press(String(i%9+1))
    await wait(i%3+1)
    const result=await get()
    assert.equal(result.id,expected)
    assert.ok(!result.o)
  }
  const returning=await nearest('rex')
  await k.press('1')
  await wait(55)
  console.log('after 25 selections',await get())
  const restored=await get()
  assert.ok(restored.id===returning&&!restored.o&&!restored.preview&&!restored.help&&!restored.offset)
  await shot(label+'-return')
},{live:true,width:1440,height:810,before,release,
  port:release?Number(process.env.PORT)||4192:5182,query:release?'?sample':'?inspect'})
