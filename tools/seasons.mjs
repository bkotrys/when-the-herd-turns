import {desktop,beginCapture,step} from './browser.mjs'

// Fast-forward by ticking the seeded ecology without drawing the lead-in.
// From that point, exercise the actual observer controls at normal speed.
const label=process.argv[2]||'seasons'
const storm=process.argv.includes('--storm')
const live=process.argv.includes('--live')
const subject=Number(process.env.SUBJECT)||(storm?8:14)
const start=Number(process.env.START)||(storm?123:454)
const end=Number(process.env.END)||(storm?159:508)
const name=label+(storm?'-shelter':'-gravel')
const width=Number(process.env.WIDTH)||1440,height=Math.round(width*9/16)
await desktop(async ({page,shot})=>{
  const k=page.keyboard,m=page.mouse
  await page.evaluate(({start,subject})=>{
    const g=window.game,w=g.world
    for(let i=0;i<60*start;i++){
      w.tick()
      w.consume()
    }
    w.possess(subject)
    g.render(0)
  },{start,subject})
  await k.press('o')
  await step(page,1)
  await k.press('v')
  await m.move(width*.49,height*.49)
  await m.down({button:'right'})
  await m.move(width*.24,height*.51,{steps:10})
  await m.up({button:'right'})
  await m.wheel(0,storm?-112:110)
  await step(page,60)
  if(live)await page.evaluate(()=>{
    const g=window.game
    let last=performance.now()
    g.renderer.setAnimationLoop(time=>{
      g.frame(Math.max(0,Math.min(.1,(time-last)/1000)))
      last=time
    })
  })
  const finish=live?await beginCapture(page,name):null
  const to=async t=>{
    if(live)await page.waitForFunction(t=>window.game.world.time>=t,t)
    else await page.evaluate(t=>{
      const g=window.game,w=g.world
      while(w.ticks<60*t-18){w.tick();w.consume()}
      while(w.ticks<60*t)g.frame(1/60)
    },t)
    console.log(await page.evaluate(()=>{
      const g=window.game,w=g.world,a=w.playerAnimal,c=g.lens.camera
      return [w.time.toFixed(2),w.weather.rain.toFixed(2),w.weather.ash.toFixed(2),a.behavior,a.action,
        a.shelter.toFixed(2),a.headDown.toFixed(2),...c.position.toArray().map(v=>v.toFixed(1)),
        w.animals.filter(b=>b.herd===a.herd).map(b=>b.id+'@'+Math.round(b.z)).join(',')].join(' ')
    }))
    if(!live)await shot(name+'-'+t)
  }
  for(const t of storm?[124,126,133,141,151,154,157,166,181]:[455,460,465,470,475,480,486,493,503,512,525,555,577,622,651,696]){
    if(t>end||t<start)continue
    await to(t)
    if(t===465||t===133){
      await m.down({button:'right'})
      await m.move(width*.023,height*.593,{steps:52})
      await m.up({button:'right'})
    }
  }
  if(finish)await finish()
},{width,height})
