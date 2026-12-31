import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Measure the transmission of an extra unit of light through the visible
// clouds. Compare against the actual shadow field at each texel before
// filtering over the angular extent of the sun. Move the origin along the
// ray to check that two cameras looking past each other agree.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(async()=>{
    const {pass}=await import('/src/render/fullscreen.ts')
    const {clouds}=await import('/src/render/clouds.ts')
    const {skyParams,heavens}=await import('/src/render/sky.ts')
    const g=window.game,c=g.lens.camera,w=g.world,r=g.renderer,t=g.terrain,sky=t.sky
    const light=sky.insolation
    const {width,height}=light.field
    const rt=t.frame.temporal.a.clone()
    rt.setSize(width,height)
    const bits=new Uint16Array(width*height*4),value=new Float16Array(bits.buffer)
    const sample=pass(skyParams+clouds+`
      void main(){
        vec3 surface=((screen.x-.5)*beamEast+(screen.y-.5)*beamUp)*824.;
        vec3 eye=surface+sunDirection*(76.-148.*screen.x);
        vec3 dark=cloudsAbove(eye,sunDirection,vec3(.0));
        vec3 bright=cloudsAbove(eye,sunDirection,vec3(1.));
        float visible=texelFetch(beamMap,ivec2(gl_FragCoord.xy),0).x;
        vec3 delta=abs(bright-dark-visible);
        gl_FragColor=vec4(max(delta.r,max(delta.g,delta.b)),visible,dark.g,eye.y);
      }
    `,sky.params)
    // At low elevations, marching through a fixed set of heights draws
    // stripes along the horizon. Measure vertical and horizontal curvature
    // separately on the actual sky, including its filtered turbulence.
    const dome=pass(skyParams+heavens+`
      void main(){
        float y=.02+screen.y*.68;
        float heading=screen.x*2.04-.62;
        vec3 dir=vec3(sqrt(1.-y*y)*sin(heading),y,-sqrt(1.-y*y)*cos(heading));
        gl_FragColor=vec4(skyView(dir),1.);
      }
    `,sky.params)
    function curvature(){
      const w=1152,h=384
      rt.setSize(w,h)
      const read=new Uint16Array(w*h*4),linear=new Float16Array(read.buffer)
      r.setRenderTarget(rt)
      r.render(dome,c)
      r.readRenderTargetPixels(rt,0,0,w,h,read)
      const green=i=>{
        const x=linear[i*4+1]
        return 255*Math.sqrt(x/(1+x))
      }
      let n=0,large=0,sx=0,sy=0
      for(let y=109;y<186;y++)for(let x=1;x<w-1;x++){
        const i=x+y*w,v=green(i)
        if(v>211)continue
        const horizontal=2*v-green(i-1)-green(i+1)
        const vertical=2*v-green(i-w)-green(i+w)
        large+=Number(Math.abs(vertical)>8)
        sx+=horizontal*horizontal
        sy+=vertical*vertical
        n++
      }
      r.setRenderTarget(null)
      rt.setSize(width,height)
      return {x:Math.sqrt(sx/n),y:Math.sqrt(sy/n),spikes:large/n}
    }
    c.position.set(-16,43,73)
    c.updateMatrixWorld(true)
    const rows=[]
    for(const time of [0,19,64,90,153,305,453,503,528,726,929,960]){
      w.time=time
      const state=new w.weather.constructor()
      for(let f=0;f<=Math.floor(time*24);f++)state.update(f/24,1/24)
      Object.assign(w.weather,state)
      sky.update(w,c)
      const dir=sky.params.sunDirection.value
      light.update(r,c,dir,sky.params.airClock.value)
      r.setRenderTarget(rt)
      r.render(sample,c)
      r.readRenderTargetPixels(rt,0,0,width,height,bits)
      let n=0,error=0,peak=0,through=0,scatter=0
      for(let i=0;i<value.length;i+=4){
        if(Math.abs(value[i+3])>194)continue
        n++
        error+=value[i]
        peak=Math.max(peak,value[i])
        through+=value[i+1]
        scatter+=value[i+2]
      }
      const mean=x=>+(x/n).toFixed(6)
      const bands=time===0||time===305?curvature():{}
      rows.push({time,n,elevation:+dir.y.toFixed(3),through:mean(through),scatter:mean(scatter),error:mean(error),peak,...bands})
    }
    r.setRenderTarget(null)
    sample.material.dispose()
    dome.material.dispose()
    rt.dispose()
    return {rows,gl:r.getContext().getError()}
  })
  console.table(result.rows)
  assert.equal(result.gl,0)
  assert.ok(result.rows.every(q=>q.n>18000&&Number.isFinite(q.scatter)))
  assert.ok(result.rows.every(q=>q.peak<.0044&&q.error<.0017))
  assert.ok(result.rows[0].through>result.rows[4].through+.35)
  for(const sample of result.rows.filter(q=>'x' in q)){
    assert.ok(sample.x>.4&&sample.y<2.8*sample.x)
    assert.ok(sample.spikes<.012)
  }
},{width:960,height:540})
