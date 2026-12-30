import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Fixed animated body and sun. Move the lens by a quarter pixel, recording
// spatial outliers and the variation of samples at the same world location.
// Read only the chosen shoulder patch to keep the horizon out of the result.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(()=>{
    const g=window.game,c=g.lens.camera,r=g.renderer,gl=r.getContext()
    const {width:w}=r.domElement,a=g.world.animals[1]
    if(a.kind!=='trike')throw Error('Missing adult')
    const {radius,chest}=a.species
    const eye=a.at(2.42*radius,chest+.61*radius,3.83*radius)
    const at=a.at(.88*radius,chest)
    c.position.set(eye.x,eye.y,eye.z)
    c.lookAt(at.x,at.y,at.z)
    c.fov=45
    c.updateProjectionMatrix()
    c.updateMatrixWorld(true)
    const rig=g.rigs[a.id]
    rig.silhouette.update(0,a.size)
    rig.update(0,true,0,g.world.weather.light)
    const t=g.terrain
    t.update(g.world,c)
    while(t.soil.pending.length)t.soil.update(c.position)
    const width=412,height=153,n=width*height
    const buf=new Uint8Array(n*4)
    const initial=c.projectionMatrix.clone()
    const rows=[]
    for(const wet of [0,.82])for(const taa of [false,true]){
      const history=Array.from({length:5},()=>new Float32Array(n))
      let total=0,luma=0,detail=0,fluctuation=0,spikes=0,peak=0,flutter=0
      rig.skin.surface.set(wet,-100,wet,0)
      for(let f=-10;f<22;f++){
        c.projectionMatrix.copy(initial)
        c.projectionMatrix.elements[8]+=.5*f/w
        c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
        if(!taa||f===-10)t.frame.temporal.invalidate()
        g.compose()
        if(f<0)continue
        gl.readPixels(708,810-height-263,width,height,gl.RGBA,gl.UNSIGNED_BYTE,buf)
        const now=history[f%5],one=history[(f+4)%5],two=history[(f+3)%5],four=history[(f+1)%5]
        for(let i=0;i<n;i++)now[i]=.2126*buf[i*4]+.7152*buf[i*4+1]+.0722*buf[i*4+2]
        if(f<4)continue
        for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
          const i=y*width+x,l=now[i]
          const delta=l-.25*(now[i-1]+now[i+1]+now[i-width]+now[i+width])
          luma+=l
          detail+=delta*delta
          if(Math.abs(delta)>23)spikes++
          peak=Math.max(peak,Math.abs(delta))
          fluctuation+=(l-four[i+1])**2
          flutter+=(l-2*one[i]+two[i])**2
          total++
        }
      }
      const rms=x=>+Math.sqrt(x/total).toFixed(3)
      rows.push({wet,taa,luma:+(luma/total).toFixed(2),spikes,peak:Math.ceil(peak),detail:rms(detail),
        matched:rms(fluctuation),flutter:rms(flutter),total})
    }
    return {rows,gl:gl.getError()}
  })
  console.table(result.rows)
  assert.equal(result.gl,0)
  for(const [i,row] of result.rows.entries()){
    assert.ok(row.luma>20&&row.detail>.4)
    if(row.taa)assert.ok(row.flutter<result.rows[i-1].flutter)
  }
},{width:1440,height:810})
