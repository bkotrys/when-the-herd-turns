import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Use the same read-only observer as the release routes. No game state is set.
// The loading gate only delays a response so even the cached build can be seen.
const tag=process.argv[2]||'keys'
let allow
const gate=new Promise(done=>{allow=done})
const before=async page=>{
  await page.route(/(\/src\/game\.ts|\/assets\/game-[^/]+\.js)(\?.+)?$/,async route=>{
    await gate
    await route.continue()
  })
}
await desktop(async ({page:p,shot})=>{
  const k=p.keyboard
  const strip=p.locator('.shortcuts')
  const guide=p.locator('.guide')
  const button=strip.locator('button')
  const check=(test,argument)=>p.waitForFunction(test,argument,{timeout:3500})
  const get=()=>p.evaluate(()=>window.valleySnapshot())
  const live=()=>p.waitForFunction(()=>window.valleyTick>15,null,{timeout:25000})
  const hide=el=>el.waitFor({state:'hidden',timeout:2900})
  const show=el=>el.waitFor({state:'visible',timeout:2900})
  const hint=text=>check(label=>document.querySelector('.quick-keys')?.innerText.includes(label),text)
  const screen=async(label)=>shot(tag+'-'+label)
  const resize=async(width,height)=>p.setViewportSize({width,height})
  const fits=async()=>{
    const overflow=await p.evaluate(()=>{
      const bar=document.querySelector('.shortcuts')
      const body=document.querySelector('.guide')
      const check=el=>{
        const bounds=el.getBoundingClientRect()
        return bounds.left<-.6||bounds.right>innerWidth+.6||bounds.bottom>innerHeight+.6||bounds.top<-.6||
          el.clientHeight<el.scrollHeight||el.clientWidth<el.scrollWidth
      }
      const failures=[bar,body].filter(el=>!el.hidden&&check(el)).map(el=>[innerWidth,innerHeight,el.className,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight])
      if(!bar.hidden&&!body.hidden){
        const close=bar.querySelector('button').getBoundingClientRect()
        const guide=body.getBoundingClientRect()
        if(close.left<guide.right&&close.right>guide.left&&close.top<guide.bottom)failures.push([innerWidth,innerHeight,'guide covers close button'])
      }
      return failures
    })
    assert.deepEqual(overflow,[])
  }
  await check(()=>document.querySelector('#opening img')?.naturalWidth>0)
  await screen('loading')
  await k.down('w')
  allow()
  await live()
  await k.up('w')
  await hide(p.locator('#opening'))
  assert.ok((await get()).animals[0].travel>0,'W during the import moves the animal')
  await hint('Ugryź')
  await screen('awake')
  await k.down('a')
  await show(strip.locator('[data-key=A].pressed'))
  await k.up('a')
  await hide(strip.locator('[data-key=A].pressed'))
  await k.press('2')
  await hint('Napij się')
  await k.down('b')
  await hint('Puść, by szarżować')
  await check(()=>parseFloat(document.querySelector('.quick-keys').style.getPropertyValue('--charge'))>.56)
  await screen('brace')
  for(const w of [390,320,498,641,821,1440]){
    await resize(w,810)
    await fits()
  }
  await k.up('b')
  await check(()=>window.valleySnapshot().animals[window.valleySnapshot().subject].action==='charge')
  await check(()=>!document.querySelector('.quick-keys').style.getPropertyValue('--charge'))
  await k.down('q')
  await show(p.locator('.highlight'))
  await check(()=>document.querySelectorAll('.quick-key').length===1)
  await screen('choose')
  await k.up('q')
  await k.press('5')
  await hint('W górę')
  await hint('Złap rybę')
  await k.press('h')
  await show(guide)
  await check(()=>document.querySelector('.guide h1').textContent==='Pteranodon')
  for(const [w,h] of [[320,568],[390,844],[608,400],[740,368],[812,464],[1024,556],[1152,648],[1280,720],[1440,900]]){
    await resize(w,h)
    await fits()
    if(w===390||w===740||w===1440)await screen('guide-'+w)
  }
  await k.press('h')
  await hide(guide)
  await button.click()
  await show(guide)
  assert.equal(await button.getAttribute('aria-expanded'),'true')
  await button.click()
  await hide(guide)
  assert.equal((await get()).locked,false)
  await k.press('Escape')
  const paused=(await get()).ticks
  await show(p.locator('.pause'))
  await k.down('h')
  await show(guide)
  await p.waitForTimeout(330)
  await k.up('h')
  await hide(guide)
  assert.equal((await get()).ticks,paused)
  await k.press('h')
  await show(guide)
  await k.press('Escape')
  await show(p.locator('.pause'))
  assert.ok((await get()).paused)
  await k.press('Escape')
  await k.press('p')
  await hint('Zawołaj')
  await k.press('o')
  await hint('Śledź')
  await screen('observe')
  await k.press('v')
  await hint('Swobodny lot')
  await k.press('i')
  await hide(strip)
  await p.reload()
  await live()
  await hide(strip)
  await k.press('h')
  await show(guide)
  assert.match(await guide.innerText(),/Pokaż podpowiedzi/)
  await k.press('h')
  await hide(guide)
  await k.press('i')
  await show(strip)
  await hint('Ugryź')
  console.log('Loading input, charge, selection, flight, hold/tap, pause, click, layout, observer and preferences verified')
},{release:true,query:'?sample',port:Number(process.env.PORT)||4192,width:1440,height:900,before})
