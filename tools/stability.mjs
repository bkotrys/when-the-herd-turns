import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Fixed lighting, pose, wind and water. Translate the projection exactly one
// pixel every four frames, then compare matched samples four frames apart.
// The second temporal difference measures flutter in the fine silhouettes.
const tag=process.argv[2]||'stability'
await desktop(async ({page,shot})=>{
  const result=await page.evaluate(level=>{
    const g=window.game,c=g.lens.camera,r=g.renderer,gl=r.getContext()
    if(level>0){
      g.budget.level=level
      g.quality(level)
      g.render(0)
    }
    const {width:w,height:h}=r.domElement
    const base=c.projectionMatrix.clone()
    const regions=[
      ['pine',.05,.029,.447,.256],['leaf',.792,.323,.973,.829],
      ['skin',.123,.632,.322,.817],['river',.46,.476,.778,.654]
    ]
    const tests=[]
    const buf=new Uint8Array(w*h*4)
    for(const velocity of [0,.25,1.25]){
      const group=regions.map(([name,x,y,x1,y1])=>({name,rect:[Math.floor(w*x),Math.floor(h*y),Math.floor(w*x1),Math.floor(h*y1)],n:0,energy:0,still:0,flutter:0,peak:0}))
      const history=Array.from({length:5},()=>new Float32Array(w*h))
      for(let f=-10;f<28;f++){
        c.projectionMatrix.copy(base)
        c.projectionMatrix.elements[8]+=2*f*velocity/w
        c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
        const initial=c.projectionMatrix.clone()
        g.compose()
        if(!initial.equals(c.projectionMatrix))throw Error('Projection leaked past render')
        if(f<0)continue
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,buf)
        const now=history[f%5],one=history[(f+4)%5],two=history[(f+3)%5],four=history[(f+1)%5]
        for(let i=0;i<now.length;i++)now[i]=.2126*buf[i*4]+.7152*buf[i*4+1]+.0722*buf[i*4+2]
        if(f<4)continue
        for(const z of group){
          const [x0,y0,x1,y1]=z.rect
          for(let y=y0;y<y1;y+=2)for(let x=x0;x<x1;x+=2){
            const i=x+(h-y-1)*w
            const l=now[i]
            const detail=l-.25*(now[i-1]+now[i+1]+now[i-w]+now[i+w])
            const next=l-2*one[i]+two[i]
            const mismatch=l-four[i+4*velocity]
            z.n++
            z.energy+=detail*detail
            z.flutter+=next*next
            z.still+=mismatch*mismatch
            z.peak=Math.max(z.peak,Math.abs(mismatch))
          }
        }
      }
      for(const q of group){
        const rms=a=>+Math.sqrt(a/q.n).toFixed(3)
        tests.push({velocity,region:q.name,detail:rms(q.energy),flutter:rms(q.flutter),mismatch:rms(q.still),peak:Math.ceil(q.peak)})
      }
    }
    c.projectionMatrix.copy(base)
    c.projectionMatrixInverse.copy(base).invert()
    for(let i=0;i<18;i++)g.compose()
    return tests
  },Number(process.env.LEVEL)||0)
  console.table(result)
  assert.ok(result.every(v=>Number.isFinite(v.detail)&&v.detail>.02))
  await shot(tag+'-settled')
},{width:1536,height:864})
