import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Fixed-clock Web Audio stress test. Fill the local source pool just before
// impact to reproduce the loss of the animal calls under overlapping steps.
await desktop(async({page})=>{
  await page.keyboard.press('Shift')
  await page.waitForFunction(()=>['pressure','jaws','herd'].every(key=>window.game.sound.sounds.has(key)))
  const result=await page.evaluate(()=>{
    const g=window.game,s=g.sound,w=g.world
    const bank=s.sounds.get('pressure')
    const herd=s.sounds.get('herd')
    const warnings=[[.229,1.10],[1.527,2.51],[2.93,3.94],[4,4.42],[4.5,5.69],
      [5.75,6.78],[6.875,8.21],[8.25,10.422]].map(([from,to])=>
      herd.getChannelData(0).subarray(from*herd.sampleRate,to*herd.sampleRate)
        .reduce((a,b)=>Math.max(a,Math.abs(b)),0))
    const contact=s.sounds.get('jaws')
    const transients=[[0,.38],[.5,.9],[1,3.55],[3.75,4.22],[4.5,5.08],[5.25,5.96],[6.25,6.91]].map(
      ([a,b])=>contact.getChannelData(0).subarray(a*contact.sampleRate,b*contact.sampleRate)
        .reduce((a,b)=>Math.max(a,Math.abs(b)),0))
    const peaks=Array.from([[.24,1.3],[2.34,4.36],[5.17,6.37],[7.41,9.13],[9.98,11.08],[12.42,15.3]],
      ([from,to])=>bank.getChannelData(0).subarray(from*bank.sampleRate,to*bank.sampleRate)
        .reduce((a,b)=>Math.max(a,Math.abs(b)),0))
    const [hunter,,,,victim]=w.animals
    const at=victim.at(0,victim.species.chest)
    s.ear.set(at.x,at.y+2,at.z+5)
    for(let i=0;i<72;i++)s.play(w,'water',at,.049+i*.0006,1,16)
    const full=s.voices.length
    const when=s.ctx.currentTime
    hunter.grip={pull:1,torque:0}
    s.event(w,{...at,time:w.time,type:'hit',source:victim.id,attacker:hunter.id,strength:1.28,injury:'bite'})
    const keep=s.voices.filter(v=>v.node.source.buffer===bank)
    const active=s.voices.length
    const carried=keep.map(v=>v.carrier.id).sort()
    const time=keep.map(v=>v.when-when)
    const held=keep.find(v=>v.held)
    const teeth=s.voices.filter(v=>v.node.source.buffer===contact)
    const stretch=teeth.find(v=>v.tension)
    const listen=()=>{
      s.lastUpdate=-1
      s.update(w,g.lens.camera,[])
    }
    hunter.grip.pull=0
    listen()
    const quiet=stretch?.audible
    hunter.grip.pull=hunter.grip.torque=1
    listen()
    const pulling=stretch?.audible
    hunter.grip=null
    listen()
    const released=held?.level===0&&stretch?.level===0
    hunter.do('eat',3.35)
    s.event(w,{...at,time:w.time,type:'eat',source:hunter.id,strength:.81})
    const meal=s.voices.filter(v=>v.chewing===hunter)
    const times=meal.map(v=>v.when-meal[0].when)
    hunter.do('none',0)
    listen()
    s.event(w,{...at,time:w.time,type:'alarm',source:3,attacker:hunter.id,strength:.964})
    s.event(w,{...at,time:w.time,type:'alarm',source:2,replyTo:3,strength:.33})
    const hear=s.voices.filter(v=>v.node.source.buffer===herd).map(v=>v.carrier.id)
    return {duration:bank.duration,peaks,full,active,carried,time,released,warnings,hear,
      transients,quiet,pulling,times,silent:meal.every(v=>v.level===0)}
  })
  console.log(result)
  assert.ok(Math.abs(result.duration-16)<.02)
  assert.ok(result.peaks.every(p=>p>.5&&p<1.04))
  assert.equal(result.full,52)
  assert.ok(result.warnings.every(p=>p>.5&&p<1.04))
  assert.deepEqual(result.hear,[3,2])
  assert.equal(result.active,52)
  assert.deepEqual(result.carried,[0,4])
  assert.ok(result.time.every(n=>n>.035&&n<.37))
  assert.ok(result.released)
  assert.ok(result.transients.every(p=>p>.48&&p<1.04))
  assert.ok(result.pulling>result.quiet*5)
  assert.equal(result.times.length,3)
  assert.ok(Math.abs(result.times[1]-.305)<.023&&Math.abs(result.times[2]-.663)<.023)
  assert.ok(result.silent)
})
