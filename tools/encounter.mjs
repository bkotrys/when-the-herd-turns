import {desktop,step,beginCapture} from './browser.mjs'

const live=process.argv.includes('--live')
const route=process.argv.includes('--flank')?'flank':'defend'
const name=(process.argv.find(s=>!s.startsWith('-')&&s===process.argv[2])||'ford')+'-'+route
const big=process.argv.includes('--large')
await desktop(async ({page,shot})=>{
  const k=page.keyboard,m=page.mouse
  await page.evaluate(()=>{
    const w=window.game.world
    const consume=w.consume.bind(w)
    window.events=[]
    w.consume=()=>{
      const e=consume()
      for(const s of e)if(s.source>=0&&s.source<4&&s.type!=='step')window.events.push([Number(s.time.toFixed(3)),s.source,s.type])
      return e
    }
  })
  await k.press('Shift')
  const complete=live?await beginCapture(page,name):null
  const t0=await page.evaluate(()=>window.game.world.ticks)
  let t=t0
  async function wait(n,label){
    const target=t+n
    if(live)await page.waitForFunction(t=>window.game.world.ticks>=t,t+ n,{timeout:10000})
    else await step(page,n)
    t=target
    if(label){
      console.log(label,...await page.evaluate(()=>{
        const g=window.game,a=g.world.playerAnimal
        return [g.world.ticks,a.kind,a.id,a.action,Math.round(a.vitality*100),a.yaw.toFixed(3),a.x.toFixed(2),a.z.toFixed(2),g.lens.target(g.world)?.id??'-']
      }))
      if(!live)await shot(name+'-'+label)
    }
  }
  if(route==='defend'){
    await wait(60,'start')
    await k.down('w')
    await k.down('Shift')
    await wait(87,'rush')
    await k.up('w')
    await k.up('Shift')
    await k.down('q')
    await wait(6,'target')
    await k.up('q')
    await wait(21,'pass')
    await k.down('b')
    await wait(37,'face')
    await k.up('b')
    await wait(29,'strike')
    await wait(22,'recoil')
    await wait(39,'watch')
    await k.press('5')
    await wait(70,'fly')
    await k.press('1')
    await wait(76,'return')
    await k.press('v')
    await wait(37,'eye')
  }else{
    await m.move(320,320)
    await m.down({button:'right'})
    await m.move(366,320,{steps:2})
    await m.up({button:'right'})
    await wait(1,'framed')
    await k.down('w')
    await k.down('Shift')
    t=await page.evaluate(()=>window.game.world.ticks)
    await wait(113,'run')
    await wait(49,'windup')
    await k.up('Shift')
    await k.press('b')
    await wait(25,'jaw')
    await k.up('w')
    await wait(5,'contact')
    await wait(31,'fall')
    await wait(54,'stop')
    await k.down('e')
    await wait(44,'lower')
    await wait(44,'eat')
    await k.up('e')
    await wait(149,'sated')
  }
  if(complete)await complete()
  console.log(await page.evaluate(()=>[window.events,window.game.world.animals.slice(0,3).map(a=>[a.id,a.hunger.toFixed(2),a.vitality.toFixed(2),a.action,a.eaten])]))
},{live,width:big?1920:1280,height:big?1080:720})
