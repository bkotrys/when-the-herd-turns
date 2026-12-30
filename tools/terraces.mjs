import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Place a stationary lens at each handover, make the terrain allocator
// approach from either side, and read the HDR target before temporal AA.
// A measurement of the heights alone misses specular and shadow changes.
const views=[
  ['falls',-240,0,-211,24,7,0],
  ['fault',-240,-48,-214,31,-12,0],
  ['shoal',192,0,205,1,25,0],
  ['shore',192,144,210,7,169,0],
  ['ford',0,0,13,1,9,1],
  ['vent',-48,-192,-31,20,-173,1]
]

await desktop(async ({page:p})=>{
  const result=await p.evaluate(async poses=>{
    const {levels,size}=await import('/src/render/landform.ts')
    const g=window.game,c=g.lens.camera,w=g.world,t=g.terrain,soil=t.soil,r=g.renderer
    const f=t.frame,rows=[]
    const pixels=(target,precision=Uint16Array)=>{
      const {width,height}=target,data=new precision(width*height*4)
      r.readRenderTargetPixels(target,0,0,width,height,data)
      return data
    }
    const count=(a,b)=>{
      let n=0
      for(let j=0;j<a.length;j+=4){
        if(a[j]!==b[j]||a[j+1]!==b[j+1]||a[j+2]!==b[j+2]||a[j+3]!==b[j+3])n++
      }
      return n
    }
    w.time=371
    w.weather.update(w.time,1/60)
    for(const [name,x,z,u,y,v,dir] of poses)for(const {far,steps} of levels){
      const d=far+6+size*.5
      const tile=soil.tiles.find(q=>q.x===x&&q.z===z)
      const place=range=>c.position.clone().set(x+size*.5+(dir?0:range),y+18+d*.147,z+size*.5+(dir?range:0))
      c.position.copy(place(d))
      c.lookAt(u,y,v)
      c.fov=38
      c.updateProjectionMatrix()
      c.updateMatrixWorld(true)
      t.update(w,c)
      t.update(w,c)
      const capture=range=>{
        const eye=place(range)
        do{soil.update(eye)}while(soil.pending.length)
        f.temporal.invalidate()
        g.compose()
        const main=pixels(f.dry)
        const mirror=f.water.uniforms.mirrorWeight.value>.004?pixels(f.water.reflection):new Uint16Array()
        const sun=steps===96?pixels(t.sky.sun.shadow.map,Uint8Array):new Uint8Array()
        return {detail:tile.steps,main,mirror,sun}
      }
      const a=capture(d+6.5),b=capture(d-.5)
      rows.push({name,steps,from:a.detail,to:b.detail,main:count(a.main,b.main),
        reflected:!!b.mirror.length,mirror:count(a.mirror,b.mirror),shadow:count(a.sun,b.sun)})
    }
    return {rows,gl:r.getContext().getError()}
  },views)
  console.table(result.rows)
  const changes=result.rows.filter(q=>q.from!==q.to)
  console.log({switches:changes.length,gl:result.gl})
  assert.equal(result.gl,0)
  assert.ok(changes.length>=9&&changes.some(q=>q.reflected))
  assert.ok(result.rows.every(q=>q.main+q.mirror+q.shadow===0))
},{width:1440,height:810})
