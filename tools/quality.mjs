import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

const label=process.argv[2]||'quality'
await desktop(async ({page,shot})=>{
  let full,warm
  // First visits can populate cached skeleton textures of distant LODs.
  // Once warm, each round trip must return to the same texture count.
  for(const tier of [0,1,2,3,4,0,1,2,3,4,0,4,0]){
    const stats=await page.evaluate(level=>{
      const g=window.game
      const {renderer:r}=g
      g.budget.level=level
      g.quality(level)
      const frames=[],textures=[]
      for(let i=0;i<6;i++){
        g.frame(0)
        frames.push(r.info.render.triangles)
        textures.push(r.info.memory.textures)
      }
      const c=r.domElement
      const animal=g.rigs[g.world.player]
      return {level,internal:[c.width,c.height],msaa:g.terrain.frame.dry.samples,shadow:g.terrain.sky.sun.shadow.map.width,
        frames,textures,hero:animal.silhouette.tier,detail:g.rigs.filter(r=>r.root.visible&&r.silhouette.tier===0).length,
        error:r.getContext().getError()}
    },tier)
    if(!warm)console.log(stats)
    else console.log('repeat',tier,stats.textures.at(-1),stats.internal)
    assert.equal(stats.error,0)
    assert.equal(stats.hero,0)
    if(tier)assert.ok(Math.min(...stats.frames)<Math.max(...stats.frames))
    if(tier===0&&full){
      assert.deepEqual(stats.internal,full.internal)
      assert.equal(stats.msaa,full.msaa)
      assert.equal(stats.shadow,full.shadow)
      if(!warm){
        warm=stats
        await shot(label+'-restored')
      }else assert.equal(stats.textures.at(-1),warm.textures.at(-1),'render targets leaked')
    }else{
      if(tier===0)full=stats
      if(!warm)await shot(label+'-'+tier)
    }
  }
},{width:1920,height:1080})
