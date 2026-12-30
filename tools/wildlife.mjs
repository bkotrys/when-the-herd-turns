// A cold open, one full minute without input, then five minutes of
// unattended AI life while following the released player. Production server.
import {desktop,dir} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const label=process.argv[2]||'wildlife'
const width=Number(process.env.WIDTH)||1920
const resident=value=>+(value/1048576).toFixed(2)
const before=async page=>{
  await page.addInitScript(()=>{
    window.lost=false
    document.addEventListener('webglcontextlost',()=>{window.lost=true},true)
  })
}
await desktop(async ({page,shot,errors})=>{
  const cdp=await page.context().newCDPSession(page)
  const rejected=[]
  page.on('requestfailed',r=>rejected.push([r.url(),r.failure()?.errorText]))
  const wait=async seconds=>page.waitForFunction(t=>window.valleyTick>=t,seconds*60,{timeout:56000})
  const read=async()=>page.evaluate(()=>window.valleySnapshot())
  const samples=[]
  let started=0,allSpecies=new Set(),marks=0
  for(const time of [0,5,12,22,33,45,60,65,84,106,124,145,164,188,216,240,270,300,330,361]){
    await wait(time)
    const w=await read()
    const {usedSize,backingStorageSize,embedderHeapUsedSize}=await cdp.send('Runtime.getHeapUsage')
    const living=w.animals.filter(a=>a.alive)
    const kinds={}
    for(const a of living){
      assert.ok(Number.isFinite(a.x+a.y+a.z+a.yaw+a.health+a.speed))
      kinds[a.kind]=(kinds[a.kind]||0)+1
      allSpecies.add(a.kind)
    }
    const p=w.animals[w.subject]
    if(time<=60){
      assert.equal(w.control,0)
      assert.equal(p.health,1)
      assert.ok(Math.hypot(p.x+1.6,p.z-18.3)<.03)
      assert.equal(await page.locator('.guide:visible, .notice:visible, .pause:visible, .highlight:visible').count(),0)
    }else{
      assert.equal(w.control,null)
      assert.ok(w.observer)
    }
    const activity=Object.keys(kinds).length
    const sample={t:w.ticks/60,alive:living.length,total:w.animals.length,kinds,
      health:p.health,camera:w.camera,subject:p.id,observer:w.observer,follow:w.follow,
      target:[p.x,p.z],action:p.action,tracks:w.tracks,
      rain:w.rain,storm:w.storm,thunder:w.thunder,events:w.events,
      memory:[usedSize,backingStorageSize,embedderHeapUsedSize].map(resident),render:w.render}
    samples.push(sample)
    const {level,textures,geometries,width,height}=w.render
    assert.ok(w.camera.every(Number.isFinite)&&!w.paused)
    console.log(time,'s',living.length+'/'+w.animals.length,activity+' species',
      'rain',w.rain.toFixed(2),'thunder',w.thunder,'MB',sample.memory,
      'render',width,height,level,textures,geometries,'tracks',w.tracks)
    if([0,5,12,22,60,84,124,145,164,216,270,330,361].includes(time))await shot(label+'-'+time)
    if(time===60){
      await page.keyboard.press('o')
      await page.waitForFunction(()=>window.valleySnapshot().observer)
      await page.keyboard.press('v')
      started=(await read()).ticks
    }
    marks=Math.max(marks,w.tracks)
  }
  const last=await read()
  const seconds=(last.ticks-started)/60
  const report=await page.evaluate(()=>({
    local:performance.getEntriesByType('resource').every(e=>e.name.startsWith('data:')||new URL(e.name).origin===location.origin),
    exposed:!!window.game,lost:window.lost
  }))
  const results={seconds,samples,marks,rejected,errors,report}
  await writeFile(dir+'/'+label+'-watch.json',JSON.stringify(results))
  console.log('observed',seconds,'seconds, failed requests',rejected,'errors',errors,report)
  assert.ok(report.local&&!report.exposed&&!report.lost)
  assert.deepEqual(rejected,[])
  assert.equal(allSpecies.size,9)
  assert.ok(seconds>=300&&marks>0)
},{before,port:Number(process.env.PORT)||4192,release:true,query:'?sample',width,height:width*9/16})
