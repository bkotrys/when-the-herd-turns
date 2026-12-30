import {desktop} from './browser.mjs'

const width=Number(process.env.WIDTH)||1920
const rounds=Number(process.argv[2]||180)
const modes=process.argv[3]||'full'
await desktop(async ({page})=>{
  const result=await page.evaluate(async({rounds,modes})=>{
    const g=window.game
    const render=g.renderer
    const stats={}
    const context=render.getContext()
    const debug=context.getExtension('WEBGL_debug_renderer_info')
    stats.gpu=debug&&context.getParameter(debug.UNMASKED_RENDERER_WEBGL)
    stats.firstDraw=Math.round(g.firstDraw)
    const w=g.world
    const step=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    const quantile=(list,p)=>+list[Math.floor(list.length*p)].toFixed(2)
    for(const mode of modes.split(',')){
      const horizon=g.terrain.frame.water.reflect.bind(g.terrain.frame.water)
      const visibility=g.rigs.map(r=>r.root.visible)
      const old=g.compose.bind(g)
      const previous=g.terrain.frame.dry.samples
      const times=[],cpu=[]
      if(mode==='dry')g.compose=()=>{render.info.reset();render.render(g.scene,g.lens.camera)}
      if(mode==='none')g.compose=()=>{}
      if(mode==='noreflect'){
        g.terrain.frame.water.reflect=()=>{g.terrain.frame.water.uniforms.mirrorWeight.value=0}
      }
      if(mode==='noaa'){
        g.terrain.frame.dry.samples=0
        g.terrain.frame.dry.dispose()
      }
      if(mode==='noanimals'){
        g.compose=()=>{
          g.rigs.forEach(r=>r.root.visible=false)
          old()
        }
      }
      if(mode==='noshadow')render.shadowMap.autoUpdate=false
      let mark=await step()
      for(let i=0;i<rounds+28;i++){
        const start=performance.now()
        g.frame(1/60)
        const elapsed=performance.now()-start
        const current=await step()
        if(i>=28){times.push(current-mark);cpu.push(elapsed)}
        mark=current
      }
      times.sort((a,b)=>a-b)
      cpu.sort((a,b)=>a-b)
      stats[mode]={
        avgFps:+(1000*times.length/times.reduce((a,b)=>a+b,0)).toFixed(1),ms:[.05,.5,.95,.999].map(p=>quantile(times,p)),
        cpu:[.5,.95,.999].map(p=>quantile(cpu,p)),
        tris:render.info.render.triangles,calls:render.info.render.calls,
        textures:render.info.memory.textures,geometries:render.info.memory.geometries,time:w.time.toFixed(1)
      }
      g.compose=old
      if(mode==='noaa'){
        g.terrain.frame.dry.samples=previous
        g.terrain.frame.dry.dispose()
      }
      g.rigs.forEach((r,i)=>r.root.visible=visibility[i])
      g.terrain.frame.water.reflect=horizon
      render.shadowMap.autoUpdate=true
    }
    return stats
  },{rounds,modes})
  console.log(result)
},{width,height:Math.round(width*.5625)})
