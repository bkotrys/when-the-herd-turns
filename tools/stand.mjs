import {play} from './expedition.mjs'
import {rolling} from './movie.mjs'
import assert from 'node:assert/strict'

// One uninterrupted encounter on the release build. Drive it with the
// same keys as the player. Keep timing assertions outside the frame loop.
const name=process.argv[2],record=process.argv.includes('--record')
assert.match(name||'',/^[a-zA-Z0-9_-]+$/)
await play(async({page,k,at,read,shot})=>{
  const finish=record?await rolling(page,name):null
  async function see(label){
    const w=await read()
    const out=w.animals.slice(0,5).map(b=>[b.id,b.behavior,b.action,...[b.x,b.z,b.health].map(x=>+x.toFixed(2))])
    console.log(w.ticks,label,w.control,w.target,JSON.stringify(out))
    if(!record)await shot(name+'-'+label)
    return w
  }
  await at(60)
  await k.down('Shift')
  await k.down('w')
  await at(110)
  await see('run')
  await at(147)
  await k.up('w')
  await k.up('Shift')
  await k.down('q')
  await at(153)
  await k.up('q')
  await at(164)
  await k.down('b')
  await at(179)
  await k.press('r')
  const plates=[[198,'call'],[224,'face'],[247,'bite'],[289,'check'],[362,'support'],
    [435,'cover'],[531,'turn'],[623,'line'],[730,'ward'],[814,'flanks'],[906,'clear']]
  for(const [tick,label] of plates){
    await at(tick)
    await see(label)
  }
  await at(971)
  await k.down('s')
  await at(985)
  await k.up('b')
  await at(1031)
  await k.up('s')
  await at(1085)
  const end=await see('last')
  if(finish)await finish()
  assert.equal(end.control,1)
  assert.ok(end.animals[1].health>.87)
  assert.equal(end.animals[1].action,'none')
  console.log('calls',end.events.filter(e=>e.replyTo===1).map(e=>[e.source,e.time]))
})
