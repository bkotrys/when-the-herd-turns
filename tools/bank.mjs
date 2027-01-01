import {play} from './expedition.mjs'
import {rolling} from './movie.mjs'
import assert from 'node:assert/strict'

// This is the ordinary ecosystem after half a minute at the ford. Wait
// for the player's cue. No actor, input or clock is supplied by the page.
const name=process.argv[2],record=process.argv.includes('--record')
const retreat=process.argv.includes('--escape')
assert.match(name||'',/^[a-zA-Z0-9_-]+$/)
await play(async ({page,k,read,at,now,shot,look})=>{
  const keys=page.locator('.quick-keys')
  const see=async(label,screen=true)=>{
    const w=await read(),a=w.animals[49],b=w.animals[39]
    const show=x=>[x.kind,x.action,x.behavior,...[x.x,x.z,x.yaw,x.speed,x.health].map(q=>+q.toFixed(2))]
    console.log(w.ticks,label,w.control,show(a).join(' '),'vs',show(b).join(' '),(await keys.innerText()).replaceAll('\n',' '))
    if(screen&&!record)await shot(name+'-'+label)
    return w
  }
  await at(900)
  await at(1860)
  const finish=record?await rolling(page,name):null
  await at(1888)
  await k.press('9')
  await at(1969)
  const start=await see('pool')
  assert.equal(start.control,49)
  await k.down('f')
  await at(2072)
  await see('still')
  await page.waitForFunction(()=>document.querySelector('.quick-keys')?.innerText.includes('Hold to counter'),null,{timeout:10800})
  const warning=await now(),after=n=>at(warning+n)
  await see('warning',false)
  await after(17)
  if(retreat){
    await k.down('Shift')
    await k.down('w')
  }else await k.down('b')
  await after(41)
  await see('rush')
  await after(78)
  await see('close')
  await after(116)
  await see('strike')
  await after(136)
  await see('turn')
  await after(164)
  await k.up('f')
  await see('wind')
  await after(204)
  await see('swipe')
  await after(231)
  await see('rake')
  await after(258)
  await see('recoil')
  await after(304)
  if(retreat){
    await k.up('w')
    await k.up('Shift')
  }else await k.up('b')
  const encounter=await see('hold')
  const a=encounter.animals[49],b=encounter.animals[39]
  assert.equal(encounter.control,49)
  assert.ok(a.alive&&b.alive)
  const hits=encounter.events.filter(e=>e.type==='hit'&&(e.source===49||e.source===39)&&e.time>warning/60)
  console.log('warning',warning,'hits',hits.map(e=>[e.time,e.source,e.injury]))
  if(retreat){
    assert.equal(a.health,1)
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>10)
  }else{
    assert.ok(hits.some(e=>e.source===39&&e.injury==='rake'))
    assert.equal(b.behavior,'evade')
  }
  await after(365)
  await k.press('r')
  await after(414)
  await see('answer')
  await after(502)
  await see('stand')
  await after(563)
  await look(-524,-72,110)
  await after(715)
  await see('watch')
  await after(806)
  const end=await see('last')
  assert.equal(end.control,49)
  assert.ok(end.animals[49].alive)
  if(finish)await finish()
})
