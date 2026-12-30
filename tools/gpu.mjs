import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Optional GPU timings. Never sum times from separate passes. Metal may
// report a whole command buffer for each individual query. Include a query
// with no draw calls as a control, then gate pass timings on this result.
const width=Number(process.env.WIDTH)||1920
const level=Number(process.env.LEVEL)||0
const steps=Number(process.env.FRAMES)||150
await desktop(async ({page:p})=>{
  const data=await p.evaluate(async ({steps,level})=>{
    const g=window.game,r=g.renderer,gl=r.getContext()
    const frame=g.terrain.frame,t=frame.temporal
    const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
    if(!ext)return
    const frameTime=()=>new Promise(requestAnimationFrame)
    g.quality(level)
    g.budget.level=level
    const stage=target=>{
      if(!target)return 'display'
      if(target===frame.dry)return 'scene'
      if(target===frame.water.reflection)return 'mirror'
      if(target===frame.wet)return 'river'
      if(target===frame.air)return 'air'
      if(target===t.a||target===t.b)return 'resolve'
      if(target===t.frame)return 'optics'
      return 'aux'
    }
    const original=r.render
    const inFlight=[]
    const totals={}
    let index=0,active=false,planned=''
    const modes=['whole','empty','whole','scene','mirror','air','river','resolve','optics','display']
    const record=(name,id,v)=>{
      const list=totals[name]??=[]
      list[id]=(list[id]||0)+v
    }
    r.render=function(s,c){
      if(active||planned!==stage(r.getRenderTarget()))return original.call(r,s,c)
      active=true
      const query=gl.createQuery()
      gl.beginQuery(ext.TIME_ELAPSED_EXT,query)
      const name=planned
      planned=''
      original.call(r,s,c)
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      inFlight.push({name,query,id:index})
      active=false
    }
    let lost=0
    const read=()=>{
      if(gl.getParameter(ext.GPU_DISJOINT_EXT)){
        lost++
        for(const entry of inFlight)gl.deleteQuery(entry.query)
        inFlight.length=0
      }
      while(inFlight.length&&gl.getQueryParameter(inFlight[0].query,gl.QUERY_RESULT_AVAILABLE)){
        const {id,query,name}=inFlight.shift()
        const ms=gl.getQueryParameter(query,gl.QUERY_RESULT)*.000001
        gl.deleteQuery(query)
        record(name,id,ms)
      }
    }
    const start=performance.now()
    const cpu=[]
    g.input.held.add('KeyW')
    for(;index<steps;index++){
      await frameTime()
      if(index===Math.floor(steps*.55))g.input.held.add('ShiftLeft')
      const before=performance.now()
      planned=modes[index%modes.length]
      const measure=planned==='whole'||planned==='empty'
      const query=measure?gl.createQuery():null
      if(query)gl.beginQuery(ext.TIME_ELAPSED_EXT,query)
      if(planned==='empty')gl.endQuery(ext.TIME_ELAPSED_EXT)
      g.frame(1/60)
      if(planned==='whole')gl.endQuery(ext.TIME_ELAPSED_EXT)
      if(query)inFlight.push({name:planned,query,id:index})
      cpu.push(performance.now()-before)
      read()
    }
    r.render=original
    const elapsed=performance.now()-start
    for(let i=0;i<80&&inFlight.length;i++){await frameTime();read()}
    totals.cpu=cpu
    const stats={}
    for(const [key,list] of Object.entries(totals)){
      const sample=list.slice(10).filter(Number.isFinite).sort((a,b)=>a-b)
      if(!sample.length)continue
      const percentile=q=>+sample[Math.floor(q*sample.length)].toFixed(3)
      stats[key]={n:sample.length,median:percentile(.5),p95:percentile(.95),p99:percentile(.99)}
    }
    return {stats,lost,elapsed:Math.round(elapsed),error:gl.getError(),width:gl.drawingBufferWidth,height:gl.drawingBufferHeight}
  },{steps,level})
  if(!data){console.log('Timer queries unavailable on this device.');return}
  const {stats,...meta}=data
  console.log(meta)
  const coarse=stats.empty?.median>stats.whole?.median*.16||
    modes.slice(3).reduce((sum,k)=>sum+(stats[k]?.median??0),0)>stats.whole?.median*1.15
  if(coarse)console.log('Coarse timer. Ignore individual passes on this device.')
  console.table(coarse?{cpu:stats.cpu,whole:stats.whole,empty:stats.empty}:stats)
  assert.equal(meta.error,0)
  assert.ok(stats.whole?.n>steps*.12)
},{width,height:Math.round(width*9/16)})
