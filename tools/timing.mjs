import assert from 'node:assert/strict'
import {play} from './expedition.mjs'

// Wait for the same key highlight a player sees. The clocks and animal
// poses come from the normal production game. No forced hit or target.
const name=process.argv[2]||'timing'
const delays=process.argv.slice(3).map(Number)
for(const ticks of delays.length?delays:[7])for(const adult of [false,true]){
  const title=name+'-'+ticks+'-'+(adult?'adult':'calf')
  await play(async({k,page,look,at,now,read,shot})=>{
    await look(adult?-74:46)
    await k.down('Shift')
    await k.down('w')
    const start=await now()
    const lead=await page.waitForFunction(()=>{
      const keys=document.querySelector('.quick-keys')
      const progress=Number(keys.style.getPropertyValue('--readiness'))
      if(progress>.12&&!keys.classList.contains('strike-ready'))return window.valleyTick
    },null,{timeout:6000})
    const first=await lead.jsonValue()
    assert.ok(first>start+74)
    const result=await page.waitForFunction(()=>{
      const keys=document.querySelector('.quick-keys.strike-ready')
      if(!keys)return
      const {top,bottom,left,right}=keys.getBoundingClientRect()
      return {tick:window.valleyTick,text:keys.innerText,
        compact:top>innerHeight*.8&&bottom<=innerHeight&&left>=0&&right<=innerWidth}
    },null,{timeout:2500})
    const cue=await result.jsonValue()
    assert.ok(cue.compact,'the key hint covered the world')
    assert.match(cue.text,adult?/Hold to grip/:/Bite now/)
    assert.ok(cue.tick-first>6)
    const image=shot(title+'-ready')
    await at(cue.tick+ticks)
    await k.down('b')
    await image
    const lunge=await now()
    await at(lunge+44)
    const w=await read()
    const pressed=w.events.find(e=>e.source===0&&e.type==='lunge')
    assert.ok(pressed)
    const hits=w.events.filter(e=>e.type==='hit'&&[2,3,4].includes(e.source))
    const offset=Math.round(pressed.time*60)-cue.tick
    console.log(title,{start,first,ready:cue.tick,offset,hits:hits.map(e=>e.source),grip:w.animals[0].gripping})
    assert.equal(hits.length,1)
    // Crossing calves can swap places while the jaws are closing.
    // The later one may take only a grazing hit and keep running.
    const victim=w.animals[hits[0].source]
    assert.equal(victim.scars,1)
    assert.ok(victim.health<1)
    console.log('wound',victim.id,victim.health,victim.alive)
    if(adult){
      assert.equal(hits[0].source,4)
      assert.equal(w.animals[0].gripping,4)
    }else{
      assert.ok(hits[0].source===2||hits[0].source===3)
    }
    await k.up('w')
    await k.up('Shift')
    await k.up('b')
    await shot(title+'-contact')
  })
}
