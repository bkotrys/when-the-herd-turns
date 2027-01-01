import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Drive the production page with actual mouse and keyboard events.
// Check the portrait against the living animal rather than the last key.
const label=process.argv[2]||'roster'
const kinds=['rex','trike','raptor','brachio','ptera','anky','para','stego','spino']
const sizes=[[1920,1080],[1440,900],[1024,768],[812,375],[740,390],[700,600],[640,480],[550,690],[549,735],[390,844],[375,667],[320,568]]
await desktop(async({page:p,shot})=>{
  const k=p.keyboard
  const row=p.getByRole('group',{name:'Switch animal'})
  const buttons=row.locator('button')
  const active=row.locator('button[aria-pressed=true]')
  const visible=(show=true)=>p.locator('.roster').waitFor({state:show?'visible':'hidden',timeout:3300})
  const read=()=>p.evaluate(()=>window.valleySnapshot())
  const check=async i=>{
    await p.waitForFunction(kind=>{
      const w=window.valleySnapshot()
      const chosen=document.querySelector('.roster:not([hidden]) button[aria-pressed=true]')
      return chosen?.dataset.kind===kind&&w.animals[w.control]?.kind===kind
    },kinds[i],{timeout:3200})
    assert.equal(await active.count(),1)
    assert.equal(await active.getAttribute('aria-keyshortcuts'),String(i+1))
    assert.equal(await active.locator('kbd').textContent(),String(i+1))
    const name=await active.getAttribute('aria-label')
    assert.ok(name&&(await row.locator('.active-animal').textContent()).startsWith(name))
    return read()
  }
  await p.waitForFunction(()=>window.valleyTick>46)
  await check(0)
  assert.equal(await buttons.count(),9)
  const faces=await row.locator('.likeness').evaluateAll(nodes=>nodes.map(el=>getComputedStyle(el,'::before').backgroundPosition))
  assert.equal(new Set(faces).size,9)
  await shot(label+'-desktop')
  await buttons.nth(1).click()
  const adult=await check(1)
  assert.equal(adult.locked,false)
  assert.equal(adult.audio,'running')
  assert.ok(!adult.animals[adult.control].attack)
  await k.press('2')
  await p.waitForFunction(id=>window.valleySnapshot().control!==id,adult.control)
  const second=await check(1)
  assert.notEqual(adult.control,second.control)
  await p.waitForFunction(()=>!window.valleySnapshot().transition)
  await shot(label+'-cycle')
  for(let i=0;i<9;i++){
    await k.press(String(i+1))
    await check(i)
  }
  for(const i of [0,4,8]){
    await k.press('Numpad'+(i+1))
    await check(i)
  }
  await p.mouse.click(960,540)
  await p.waitForFunction(()=>document.pointerLockElement)
  await k.press('Numpad2')
  await check(1)
  await k.press('9')
  assert.ok((await check(8)).locked)
  await k.press('h')
  await p.waitForFunction(()=>!document.pointerLockElement)
  await p.locator('#guide .guide-close').click()
  await check(8)
  await k.press('i')
  await visible(false)
  assert.ok(await p.locator('.vitals').isHidden())
  await k.press('i')
  await check(8)
  await k.press('o')
  await p.waitForFunction(()=>window.valleySnapshot().observer&&!document.querySelector('.roster [aria-pressed=true]'))
  assert.match(await row.locator('.active-animal').textContent(),/^(Observer|Following )/)
  await buttons.nth(3).click()
  await check(3)
  await k.down('h')
  await visible(false)
  await p.waitForTimeout(335)
  await k.up('h')
  await check(3)
  await k.press('Escape')
  await visible(false)
  await k.press('Escape')
  await check(3)
  console.log('Nine species, click, cycle, number row, keypad, HUD, observer, help and pause pass')
  await k.press('7')
  await check(6)
  for(const [width,height] of sizes){
    await p.setViewportSize({width,height})
    await p.waitForTimeout(90)
    const issues=await row.evaluate(host=>{
      const a=document.querySelector('.vitals').getBoundingClientRect()
      const problems=[]
      const buttons=host.querySelectorAll('button')
      for(const node of [...buttons,...host.querySelectorAll('kbd,.active-animal')]){
        const b=node.getBoundingClientRect()
        if(b.left<0||b.top<0||b.right>innerWidth+.1||b.bottom>innerHeight||
           b.left<a.right&&b.top<a.bottom&&b.right>a.left&&b.bottom>a.top||
           node.matches('button')&&(b.width<27||b.height<27))
          problems.push([node.outerHTML.slice(0,40),b.toJSON()])
      }
      return problems
    })
    assert.deepEqual(issues,[],width+' × '+height)
    if([390,550,320].includes(width))await shot(label+'-'+width)
  }
  console.log('Portrait, key, caption and meter bounds pass at',sizes.length,'sizes')
},{port:Number(process.env.PORT)||4192,release:true,query:'?sample',width:1920,height:1080})
