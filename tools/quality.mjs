import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

const label=process.argv[2]||'quality'
const cap=process.argv.includes('--no-msaa')?0:process.argv.includes('--two-samples')?2:undefined
const before=async page=>{
  if(cap===undefined)return
  await page.addInitScript(limit=>{
    const gl=WebGL2RenderingContext.prototype
    const probe=gl.getInternalformatParameter
    gl.getInternalformatParameter=function(target,format,query){
      const modes=probe.call(this,target,format,query)
      return format===this.RGBA16F&&query===this.SAMPLES?modes.filter(v=>v<=limit):modes
    }
  },cap)
}
await desktop(async ({page,shot})=>{
  let full,warm
  // First visits can populate cached skeleton textures of distant LODs.
  // Once warm, each round trip must return to the same texture count.
  for(const tier of [0,1,2,3,4,0,1,2,3,4,0,4,0]){
    const stats=await page.evaluate(level=>{
      const g=window.game
      const {renderer:r}=g
      const gl=r.getContext(),pixel=new Uint8Array(4)
      // Include the first completed GPU draw of each layout. JS time
      // alone hides initial specialisation on some graphics drivers.
      const drain=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
      drain()
      const start=performance.now()
      g.budget.level=level
      g.quality(level)
      const frames=[],textures=[]
      let first=0
      for(let i=0;i<6;i++){
        g.frame(0)
        if(i===0){
          drain()
          first=Math.round((performance.now()-start)*10)/10
        }
        frames.push(r.info.render.triangles)
        textures.push(r.info.memory.textures)
      }
      const c=r.domElement
      const animal=g.rigs[g.world.player]
      const {dry,exchange,water}=g.terrain.frame
      const layout=target=>[target.samples,...target.textures.map(t=>[t.type,t.format])]
      return {level,first,layout:layout(dry),mirror:layout(water.reflection),output:[c.width,c.height],internal:[dry.width,dry.height],msaa:dry.samples,shadow:g.terrain.sky.sun.shadow.map.width,
        targets:dry.textures.length,exchange:exchange.value,
        frames,textures,hero:animal.silhouette.tier,detail:g.rigs.filter(r=>r.root.visible&&r.silhouette.tier===0).length,
        error:r.getContext().getError()}
    },tier)
    if(!warm)console.log(stats)
    else console.log('repeat',tier,stats.textures.at(-1),stats.internal,stats.first)
    assert.equal(stats.error,0)
    assert.deepEqual(stats.output,[1920,1080])
    const scale=[1,1,.881,.763,.623][tier]
    assert.deepEqual(stats.internal,stats.output.map(n=>Math.floor(n*scale)))
    assert.equal(stats.targets,tier<2?4:3)
    assert.equal(stats.exchange,tier<2?1:0)
    if(cap!==undefined)assert.ok(stats.msaa<=cap)
    assert.equal(stats.hero,0)
    if(tier)assert.ok(Math.min(...stats.frames)<Math.max(...stats.frames))
    if(full)assert.deepEqual(stats.layout,tier<2?full.layout:full.mirror,'a new attachment layout was introduced')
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
},{width:1920,height:1080,before})
