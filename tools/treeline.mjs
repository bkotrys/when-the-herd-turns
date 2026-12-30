import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Hold the lens, light and weather still, and walk the real detail selector
// through the same tree. Measure how much of its projected silhouette can
// change at once. No global TAA or motion blur can hide a one-frame switch.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(()=>{
    const g=window.game,r=g.renderer,t=g.terrain,forest=t.forest
    const lens=g.lens.camera,eye=lens.clone()
    const frame=t.frame.dry,w=frame.width,h=frame.height
    const a=new Uint8Array(w*h*4),b=new Uint8Array(w*h*4)
    for(const obj of g.scene.children)if(obj!==forest.group&&!obj.isLight)obj.visible=false
    r.shadowMap.autoUpdate=false
    g.scene.background=null
    r.setClearColor(0,0)
    t.sky.params.sampleCount.value=frame.samples
    forest.food=[]
    forest.reach=1
    const specimens=[]
    for(const set of forest.sets){
      const entry=set.group.reduce((top,x)=>x.loc.height>top.loc.height?x:top)
      const o=entry.loc
      const form=o.fork?'fork':o.type==='conifer'?o.seed%5>=3?'umbrella':'spire':
        o.type==='cypress'?o.seed%2===0?'swamp':'drape':o.type
      set.group=[]
      if(!specimens.some(q=>q.form===form))specimens.push({form,set,entry})
    }
    function render(entry,dest,distance){
      const o=entry.loc
      eye.position.set(o.x,o.y+o.height*.61,o.z+distance)
      eye.lookAt(o.x,o.y+o.height*.61,o.z)
      eye.updateMatrixWorld(true)
      t.leaves.update(g.world,eye,false)
      t.views.update(eye,t.sky.sun,t.frame.water.uniforms)
      forest.update(g.world,eye,t.views)
      r.setRenderTarget(frame)
      r.render(g.scene,lens)
      r.readRenderTargetPixels(frame,0,0,w,h,dest,undefined,2)
      r.setRenderTarget(null)
    }
    const rows=[]
    for(const {form,set,entry} of specimens){
      set.group=[entry]
      const o=entry.loc
      for(const mid of [false,true]){
        const edge=mid?58+o.height*2.813:o.fork?66:21+o.height*.91
        const reach=mid?17:10
        lens.position.set(o.x,o.y+o.height*.531,o.z+edge)
        lens.fov=360/Math.PI*Math.atan(.691*o.height/edge)
        lens.lookAt(o.x,o.y+o.height*.531,o.z)
        lens.updateProjectionMatrix()
        lens.updateMatrixWorld(true)
        let prev=a,now=b,peak=0,total=0,steps=0,first=0,last=0,stepAt=0
        for(let i=0;i<=reach*4;i++){
          const d=edge-reach+i*.5
          render(entry,now,d)
          let count=0,delta=0
          for(let j=2;j<now.length;j+=4){
            if(now[j]>=50)count++
            if((now[j]>=50)!==(prev[j]>=50))delta++
          }
          if(!i)first=count
          else{
            const impact=delta/Math.max(1,count,last)
            if(impact>peak){peak=impact;stepAt=d}
            if(impact>.0001)steps++
            total+=impact
          }
          last=count
          const hold=prev;prev=now;now=hold
        }
        const fmt=f=>+f.toFixed(4)
        rows.push({form,mid,edge:fmt(edge),peak:fmt(peak),steps,stepAt:fmt(stepAt),total:fmt(total),first,last,ratio:fmt(last/first)})
      }
      set.group=[]
    }
    return {corner:[...a.slice(0,4)],center:[...a.slice(a.length/2+2*w,a.length/2+2*w+4)],rows,gl:r.getContext().getError()}
  })
  console.table(result.rows)
  const {rows}=result
  console.log({corner:result.corner,center:result.center,peak:Math.max(...rows.map(q=>q.peak)),maxCoverageRatio:Math.max(...rows.map(q=>q.ratio)),gl:result.gl})
  assert.equal(result.gl,0)
  assert.equal(result.corner[2],0)
  assert.ok(rows.length===14&&rows.every(q=>q.first>200&&q.last>200&&q.first<84000&&q.last<84000))
  assert.ok(rows.every(q=>q.steps>=12&&q.peak<.035&&q.ratio>.75&&q.ratio<1.225))
},{width:352,height:288})
