import {desktop} from './browser.mjs'

const label=process.argv[2]||'views'
const args=process.argv.slice(3)
const names=args.length?args:[...'123456789']
await desktop(async ({page,shot})=>{
  for(const key of names){
    await page.keyboard.press(key)
    await page.evaluate(()=>{
      const g=window.game
      const w=g.world
      g.lens.first=false
      g.render(.016)
      g.render(1)
      console.log(w.playerAnimal.kind)
    })
    await shot(label+'-'+key+'-back')
    await page.keyboard.press('v')
    console.log(key,await page.evaluate(()=>{
      const g=window.game
      g.render(.4)
      g.render(.2)
      const cam=g.lens.camera
      return cam.position.toArray().map(x=>Number(x.toFixed(2)))
    }))
    await shot(label+'-'+key+'-eye')
  }
},{width:960,height:540})
