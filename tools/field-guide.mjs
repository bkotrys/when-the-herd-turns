import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// This route only reads the local production telemetry and uses real
// pointer / keyboard events. Verify each HUD value in the displayed frame.
const label=process.argv[2]||'field'
const port=Number(process.env.PORT)||4192
await desktop(async ({page:p,shot})=>{
  const k=p.keyboard
  const touch=action=>p.locator(action).click()
  const guide=p.locator('#guide')
  const visible=(item,on=true)=>p.locator(item).waitFor({state:on?'visible':'hidden',timeout:4500})
  const snap=()=>p.evaluate(()=>window.valleySnapshot())
  const levels=async()=>{
    const [labels,readings,expected]=await p.evaluate(()=>{
      const a=window.valleySnapshot()
      const s=a.animals[a.subject]
      const bars=Array.from(document.querySelectorAll('.vitals [role="meter"]'))
      return [bars.map(b=>b.getAttribute('aria-label')),bars.map(b=>Number(b.getAttribute('aria-valuenow'))),
        [s.health,s.stamina,1-s.hunger,1-s.thirst].map(n=>Math.round(100*n))]
    })
    assert.deepEqual(labels,['Health','Stamina','Food','Water'])
    assert.deepEqual(readings,expected)
    return readings
  }
  await p.waitForFunction(()=>window.valleyTick>=6)
  await visible('.vitals')
  console.log('start',await levels())
  await shot(label+'-wild')
  await p.mouse.click(840,485)
  await p.waitForFunction(()=>document.pointerLockElement)
  await k.down('Shift')
  await k.down('w')
  const start=(await snap()).ticks
  await p.waitForFunction(t=>window.valleyTick>t+161,start)
  await k.up('w')
  await k.up('Shift')
  assert.ok((await levels())[1]<100)
  await k.down('h')
  await visible('.guide')
  await p.waitForTimeout(330)
  await k.up('h')
  await visible('.guide',false)
  assert.ok((await snap()).locked)
  await k.press('h')
  await visible('.guide')
  await p.waitForFunction(()=>!document.pointerLockElement)
  assert.equal((await snap()).paused,false)
  await visible('.vitals',false)
  assert.equal(await guide.locator('h1').textContent(),'Tyrannosaurus rex')
  await guide.locator('.portrait').evaluate(el=>el.decode())
  await shot(label+'-controls')
  await k.press(']')
  await visible('.choices')
  await guide.locator('.choices img').evaluateAll(imgs=>Promise.all(imgs.map(el=>el.decode())))
  assert.equal(await guide.locator('.choices button').count(),9)
  await shot(label+'-animals')
  await touch('[data-command=Digit4]')
  await visible('.vitals')
  await levels()
  const w=await snap()
  assert.equal(w.animals[w.subject].kind,'brachio')
  await touch('.shortcuts button')
  await touch('[data-tab="2"]')
  await touch('[data-command=KeyM]')
  assert.equal((await snap()).survival,true)
  await visible('[data-command=KeyM][aria-pressed=true]')
  await shot(label+'-survival')
  await touch('[data-command=KeyP]')
  await visible('[data-command=KeyP][aria-pressed=true]')
  await touch('.guide-close')
  await visible('.guide',false)
  await k.press('Escape')
  await k.press('h')
  await visible('.guide')
  const bad=[]
  for(const [width,height] of [[320,568],[390,844],[608,400],[740,368],[812,464],[1024,556],[1152,648],[1280,720],[1440,900],[1920,1080]]){
    await p.setViewportSize({width,height})
    for(let i=0;i<3;i++){
      await touch('[data-tab="'+i+'"]')
      await visible('#field-page-'+i)
      if([320,390,740,1280].includes(width))await shot(label+'-'+width+'-'+i)
      const failures=await guide.evaluate(host=>{
        const area=host.querySelector('.field-pages')
        const overflow=[]
        for(const node of [host,area,...host.querySelectorAll('h1,.binding, button')]){
          if(!node.clientWidth)continue
          if(node.scrollHeight-node.clientHeight>1||node.scrollWidth-node.clientWidth>1)
            overflow.push([node.className||node.innerText.slice(0,20),node.scrollWidth-node.clientWidth,node.scrollHeight-node.clientHeight])
        }
        return overflow
      })
      if(failures.length)bad.push([width,i,failures])
    }
  }
  assert.ok((await snap()).paused)
  await k.press('Escape')
  await visible('.guide',false)
  await k.press('Escape')
  await visible('.vitals')
  await k.press('i')
  await visible('.vitals',false)
  await k.press('i')
  await visible('.vitals')
  await k.press('o')
  await visible('.vitals',false)
  await k.press('o')
  await visible('.vitals')
  console.log('overflow',JSON.stringify(bad))
  assert.deepEqual(bad,[])
  console.log('Live values, sprint, pointer lock, help, species, modes, pause, viewport and observer pass')
},{width:1536,height:864,release:true,query:'?sample',port})
