import {desktop} from './browser.mjs'

// A frozen pose with a sub-pixel pan of the projection. This is a local
// image stability probe, deliberately independent of the frame time test.
const label=process.argv[2]||'pan'
const width=Number(process.env.WIDTH)||1920
await desktop(async ({page,shot})=>{
  if(process.argv.includes('--two'))await page.evaluate(()=>{
    const target=window.game.terrain.frame.dry
    target.dispose()
    target.samples=2
  })
  for(const amount of [0,.5,1.25]){
    const data=await page.evaluate(amount=>{
      const g=window.game, r=g.renderer, c=g.lens.camera
      const {width:w,height:h}=r.domElement
      const x=Math.floor(w*.12),y=Math.floor(h*.55),row=Math.floor(w*.778),n=row*Math.floor(h*.42)
      const gl=r.getContext()
      const pixels=new Uint8Array(4*n),luma=new Float32Array(n)
      let past=new Float32Array(n),still=new Float32Array(n)
      let shimmer=0,artifacts=0,detail=0,count=0,first=0
      const p=c.projectionMatrix
      const dx=p.elements[8]
      const shift=Math.floor(amount)
      const f=amount-shift
      for(let i=0;i<38;i++){
        p.elements[8]=dx+amount*i*2/w
        c.projectionMatrixInverse.copy(p).invert()
        g.compose()
        gl.readPixels(x,y,row,n/row,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
        for(let j=0;j<n;j++){
          luma[j]=pixels[4*j]*.21+pixels[4*j+1]*.72+pixels[4*j+2]*.07
        }
        if(i>=12){
          if(i===12)still.set(luma)
          for(let j=row;j<n-row-3;j++){
            if(j%row<3||j%row>row-4)continue
            const d=luma[j]-((1-f)*past[j+shift]+f*past[j+shift+1])
            const gradient=luma[j]-.25*(luma[j+1]+luma[j-1]+luma[j+row]+luma[j-row])
            detail+=gradient*gradient
            shimmer+=d*d
            first+=Math.abs(still[j]-luma[j])
            if(Math.abs(d)>15)artifacts++
            count++
          }
        }
        past.set(luma)
      }
      p.elements[8]=dx
      c.projectionMatrixInverse.copy(p).invert()
      return {amount,change:Math.sqrt(shimmer/count),outliers:artifacts*100/count,detail:Math.sqrt(detail/count),drift:first/count}
    },amount)
    console.log(Object.fromEntries(Object.entries(data).map(([k,v])=>[k,+v.toFixed(3)])))
    await shot(label+'-'+Math.round(100*amount))
  }
},{width,height:width*9/16})
