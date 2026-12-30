import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Zoom a fixed lens into each specimen while the camera used for
// culling moves 0.125 m per frame. Include the skipped culling frames.
// This measures geometry discontinuity independently of the AA history.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(async()=>{
    const {beds}=await import('/src/render/groundcover.ts')
    const g=window.game,r=g.renderer,t=g.terrain,plants=t.understorey
    const lens=g.lens.camera,eye=lens.clone()
    const frame=t.frame.dry,w=frame.width,h=frame.height
    const a=new Uint8Array(w*h*4),b=new Uint8Array(w*h*4)
    for(const obj of g.scene.children)if(obj!==plants.patch&&!obj.isLight)obj.visible=false
    r.shadowMap.autoUpdate=false
    g.scene.background=null
    r.setClearColor(0,0)
    t.sky.params.sampleCount.value=frame.samples
    t.sky.params.windFlux.value.z=0
    plants.patches=[]
    plants.beds=[]
    plants.colonies.floor=plants.colonies.duff=()=>({visit(){}})
    const rows=[]
    for(const [plant,distances] of Object.entries(beds)){
      const o={x:30,y:4,z:57,plant,height:1,hue:.46,rot:1.482,shape:.09/.193,ledge:true,
        food:{initial:1,amount:1,lastBite:-1}}
      const micro=distances[2]<30
      plants.colonies.grazing=[o]
      const extent=micro?.588:plant==='hanging'?2.19:1.79
      const center=plant==='hanging'?-.87:micro?.045:.521
      for(const mid of [false,true]){
        const edge=distances[Number(mid)]
        lens.position.set(o.x,o.y+center+edge*(micro?.897:.285),o.z+edge)
        lens.fov=360/Math.PI*Math.atan(extent/edge)
        lens.lookAt(o.x,o.y+center,o.z)
        lens.updateProjectionMatrix()
        lens.updateMatrixWorld(true)
        let prev=a,now=b,peak=0,total=0,steps=0,first=0,last=0,stepAt=0
        const reach=micro?1.69:plant==='weed'?2.65:mid?4:3
        for(let i=0;i<=Math.floor(16*reach);i++){
          const d=edge-reach+i*.125
          eye.position.set(o.x,o.y,o.z+d)
          eye.lookAt(o.x,o.y,o.z)
          eye.updateMatrixWorld(true)
          t.leaves.update(g.world,eye,false)
          t.views.update(eye,t.sky.sun,t.frame.water.uniforms)
          plants.update(eye,g.world.time,t.views)
          r.setRenderTarget(frame)
          r.render(g.scene,lens)
          r.readRenderTargetPixels(frame,0,0,w,h,now,undefined,2)
          r.setRenderTarget(null)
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
        rows.push({plant,mid,edge,peak:fmt(peak),steps,stepAt:fmt(stepAt),total:fmt(total),first,last,ratio:fmt(last/first)})
      }
    }
    return {rows,gl:r.getContext().getError()}
  })
  console.table(result.rows)
  const {rows}=result
  console.log({peak:Math.max(...rows.map(q=>q.peak)),gl:result.gl})
  assert.equal(result.gl,0)
  assert.ok(rows.length===26&&rows.every(q=>q.first>8&&q.last>8))
  assert.ok(rows.every(q=>q.steps>=10&&q.peak<.093&&q.ratio>.55&&q.ratio<1.17))
},{width:304,height:246})
