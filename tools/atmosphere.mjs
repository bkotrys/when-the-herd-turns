import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Sample the actual trilinear texture through the ungraded sky shader. Walk
// all 96 elevations, including the horizon and the first twilight samples.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(async()=>{
    const {pass}=await import('/src/render/fullscreen.ts')
    const {clearAir}=await import('/src/render/atmosphere.ts')
    const {airTable,elevation,molecularPhase,aerosolPhase}=await import('/src/render/scattering.ts')
    const g=window.game,r=g.renderer,t=g.terrain,sky=t.sky,w=g.world,c=g.lens.camera
    const {views:n,lights:m,azimuths:d}=airTable
    const target=t.frame.temporal.frame.clone()
    target.setSize(n,d)
    const capture=pass(clearAir+`
      void main(){
        float y=pow((gl_FragCoord.x-.5)/${n-1}.,2.);
        float a=(gl_FragCoord.y-.5)/${d-1}.*2.-1.;
        vec2 lateral=vec2(sqrt(max(.0,1.-a*a)),-a)*sqrt(1.-y*y);
        gl_FragColor=vec4(airRadiance(vec3(lateral.x,y,lateral.y)),1.);
      }
    `,sky.air.params)
    const data=new Float16Array(sky.air.params.skyVolume.value.image.data.buffer)
    const raw=new Uint16Array(n*d*4)
    const values=new Float16Array(raw.buffer)
    const bank=4*n*m*d
    let peak=0,sum=0,count=0,light=0
    r.setRenderTarget(target)
    for(let j=0;j<m;j++){
      const s=elevation(j)
      sky.air.update(0,s)
      const direct=sky.air.transmission.toArray(),fill=sky.air.diffuse.toArray()
      for(let k=0;k<3;k++){
        const i=(j*n+k)*4+3
        light=Math.max(light,Math.abs(direct[k]-data[i]),Math.abs(fill[k]-data[i+bank]))
      }
      r.render(capture,c)
      r.readRenderTargetPixels(target,0,0,n,d,raw)
      for(let z=0;z<d;z++)for(let v=0;v<n;v++){
        const y=(v/(n-1))**2
        const mu=y*s+(z*2/(d-1)-1)*Math.sqrt((1-y*y)*(1-s*s))
        for(let k=0;k<3;k++){
          const i=4*(z*m*n+j*n+v)+k
          const want=data[i]*molecularPhase(mu)+data[i+bank]*aerosolPhase(mu)
          const got=values[(z*n+v)*4+k]
          const error=Math.abs(want-got)
          peak=Math.max(peak,error)
          sum+=error
          count++
        }
      }
    }
    r.setRenderTarget(null)
    const direction=sky.params.sunDirection.value,power=sky.params.sunPower.value
    const positions=direction.clone(),before=power.clone()
    w.weather.override=0
    let turn=0,change=0,unit=0,crossing=0
    // Include the old discrete 180 degree flip, sunrise, sunset and
    // the cycle boundary. Measure per-frame motion on a 60 Hz clock.
    for(const start of [483,881]){
      for(let i=0;i<60*121;i++){
        w.time=start+i/60
        w.weather.update(w.time,1/60)
        sky.update(w,c)
        if(i>0){
          turn=Math.max(turn,positions.angleTo(direction))
          change=Math.max(change,Math.abs(power.r-before.r),Math.abs(power.g-before.g),Math.abs(power.b-before.b))
        }
        const altitude=sky.params.solarPath.value.y
        if(altitude<-.008&&altitude>-.087)crossing=Math.max(crossing,power.r,power.g,power.b)
        unit=Math.max(unit,Math.abs(direction.length()-1))
        positions.copy(direction)
        before.copy(power)
      }
    }
    target.dispose()
    capture.material.dispose()
    return {count,peak,mean:sum/count,light,turn,change,unit,crossing,gl:r.getContext().getError()}
  })
  console.log(result)
  assert.equal(result.gl,0)
  assert.ok(result.peak<.001&&result.mean<.000035)
  assert.ok(result.light<1e-8)
  assert.ok(result.turn<.005&&result.change<.01&&result.unit<1e-7)
  assert.equal(result.crossing,0)
},{width:960,height:540})
