import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Build a 4 x 4 subpixel reference from the actual game before the lens
// and display transform. A translated projection leaves every material,
// the lighting and all poses unchanged. Only the test reads pixels back.
const label=process.argv[2]||'resolve'
const level=Number(process.env.LEVEL)||0
await desktop(async ({page:p,shot})=>{
  const result=await p.evaluate(level=>{
    const g=window.game,c=g.lens.camera,r=g.renderer,t=g.terrain,taa=t.frame.temporal
    g.budget.level=level
    g.quality(level)
    g.render(0)
    // The presentation surface stays fixed when quality changes. Both
    // the subpixel reference and readback use the HDR history size.
    const {width:w,height:h}=taa.a
    const base=c.projectionMatrix.clone()
    const bytes=new Uint16Array(w*h*4),value=new Float16Array(bytes.buffer)
    const present=new Float32Array(w*h)
    const ideal=new Float32Array(w*h),prior=new Float32Array(w*h)
    function frame(dx,dy,read=true){
      c.projectionMatrix.copy(base)
      c.projectionMatrix.elements[8]+=2*dx/w
      c.projectionMatrix.elements[9]+=2*dy/h
      c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
      g.compose()
      if(!read)return
      r.readRenderTargetPixels(taa.a,0,0,w,h,bytes)
      for(let i=0;i<w*h;i++)present[i]=255*(.236*value[i*4]+.686*value[i*4+1]+.078*value[i*4+2])
    }
    const grid=4
    for(let i=0;i<grid;i++)for(let j=0;j<grid;j++){
      taa.invalidate()
      frame((i+.5)/grid-.5,(j+.5)/grid-.5)
      for(let k=0;k<w*h;k++)ideal[k]+=present[k]/(grid*grid)
    }
    const regions=[
      ['pine',.05,.029,.447,.256],['leaf',.792,.323,.973,.829],
      ['skin',.123,.632,.322,.817],['river',.46,.476,.778,.654]
    ]
    const rows=[]
    for(const velocity of [0,.25,1.25]){
      const group=regions.map(([name,x,y,x1,y1])=>({name,rect:[Math.floor(w*x),Math.floor(h*y),Math.floor(w*x1),Math.floor(h*y1)],n:0,error:0,drift:0,peak:0,large:0,detail:0,reference:0}))
      taa.invalidate()
      for(let f=-24;f<=24;f++){
        const compare=f>=0&&f%4===0
        frame(f*velocity,0,compare)
        if(!compare)continue
        if(f>0)for(const z of group){
          const [x0,y0,x1,y1]=z.rect
          for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
            const j=x+(h-y-1)*w,i=j-f*velocity
            const d=present[i]-ideal[j],step=present[i]-prior[i+4*velocity]
            const detail=present[i]-.25*(present[i-1]+present[i+1]+present[i-w]+present[i+w])
            const target=ideal[j]-.25*(ideal[j-1]+ideal[j+1]+ideal[j-w]+ideal[j+w])
            z.n++
            z.error+=d*d
            z.drift+=step*step
            z.peak=Math.max(z.peak,Math.abs(d))
            z.large+=Number(Math.abs(d)>20)
            z.detail+=detail*detail
            z.reference+=target*target
          }
        }
        prior.set(present)
      }
      for(const z of group){
        const rms=a=>+Math.sqrt(a/z.n).toFixed(3)
        rows.push({velocity,name:z.name,error:rms(z.error),drift:rms(z.drift),detail:rms(z.detail),
          reference:rms(z.reference),peak:+z.peak.toFixed(2),outliers:Math.round(z.large*1e6/z.n)})
      }
    }
    return {level,w,h,msaa:t.frame.dry.samples,rows,gl:r.getContext().getError()}
  },level)
  const {rows,...settings}=result
  console.log(settings)
  console.table(rows)
  console.log(JSON.stringify(rows))
  assert.equal(settings.gl,0)
  assert.ok(rows.every(v=>Number.isFinite(v.error)&&v.detail>.02))
  for(const v of rows.filter(v=>v.velocity===0)){
    assert.ok(v.error<3.6&&v.outliers<9000&&v.reference>.02,JSON.stringify(v))
    assert.ok(v.detail/v.reference>.64&&v.detail/v.reference<1.33,JSON.stringify(v))
  }
  for(const v of rows.filter(v=>v.velocity>0)){
    assert.ok(v.error<6&&v.drift<2.8,JSON.stringify(v))
  }
  await shot(label+'-pan')
},{width:1280,height:720})
