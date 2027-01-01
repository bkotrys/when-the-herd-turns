import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Sample the actual uploaded field and the production light functions, before
// tone mapping. Turn the light round the valley while retaining the same ridges.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(async()=>{
    const {pass}=await import('/src/render/fullscreen.ts')
    const {hillLight}=await import('/src/render/hill-light.ts')
    const {catchment}=await import('/src/render/watershed.ts')
    const {skyParams,veil}=await import('/src/render/sky.ts')
    const g=window.game,r=g.renderer,t=g.terrain,c=g.lens.camera
    const {width:w,height:h,x,z}=catchment
    const target=t.frame.temporal.frame.clone()
    target.setSize(w,h)
    const mountainMap=t.soil.mountainMap,data=mountainMap.value.image.data
    const sunDirection={value:t.sky.params.sunDirection.value.clone()}
    // Centre the 512 m encoding on zero for the diagnostic half-float
    // target. The positive half now contains summits above 256 m. This
    // keeps the entire diagnostic within the original precision bound.
    const datum=32768/128-40
    const sample=pass(hillLight+`
      void main(){
        float height=mountainHeight(screen);
        vec2 point=screen/fieldScale+vec2(${x}.,${z}.);
        gl_FragColor=vec4(height-${datum}.,hillLight(vec3(point.x,height,point.y)));
      }`,{mountainMap,sunDirection})
    const pixels=new Uint16Array(w*h*4),values=new Float16Array(pixels.buffer)
    const capture=mesh=>{
      r.setRenderTarget(target)
      r.render(mesh,c)
      r.readRenderTargetPixels(target,0,0,target.width,target.height,pixels)
    }
    const before=new Float32Array(w*h)
    let peak=0,fieldError=0,shade=0,lit=0,moved=0
    for(const dir of [1,-1]){
      sunDirection.value.set(dir,.19,-.36*dir).normalize()
      capture(sample)
      for(let i=0;i<w*h;i++){
        const k=4*i
        const height=(data[k]*256+data[k+1])/128-40
        peak=Math.max(peak,Math.abs(height-datum-values[k]))
        const row=Math.floor(i/w),col=i-w*row
        if(height<45||col<.055*w||col>.945*w||row<.055*h||row>.945*h)continue
        fieldError=Math.max(fieldError,Math.abs(data[k+2]/255-values[k+2]),Math.abs(data[k+3]/255-values[k+3]))
        const level=values[k+1]
        if(level<.13)shade++
        if(level>.87)lit++
        if(dir>0)before[i]=level
        else if(Math.abs(level-before[i])>.72)moved++
      }
    }

    // Subtract two background radiances to isolate actual transmittance.
    // The first fifty metres are reserved for the existing river fog.
    const fog=pass(skyParams+veil+`
      void main(){
        float travel=gl_FragCoord.x-.5;
        float angle=screen.y*31.416;
        vec3 eye=vec3(-7.,9.+36.*screen.y,26.);
        vec3 ray=normalize(vec3(sin(angle),.207*sin(angle*2.227),-cos(angle)));
        vec3 a=foothillMist(vec3(1.),eye,ray,travel);
        vec3 b=foothillMist(vec3(0.),eye,ray,travel);
        gl_FragColor=vec4(vec3(1.)-a+b,1.);
      }`,t.sky.params)
    target.setSize(w,128)
    capture(fog)
    let nearby=0,opacity=0,reversal=0,step=0
    for(let row=0;row<128;row++){
      let last=0
      for(let i=0;i<w;i++){
        const q=values[(row*w+i)*4]
        if(i<=51)nearby=Math.max(nearby,Math.abs(q))
        opacity=Math.max(opacity,q)
        reversal=Math.max(reversal,last-q)
        step=Math.max(step,Math.abs(last-q))
        last=q
      }
    }
    r.setRenderTarget(null)
    target.dispose()
    return {texels:w*h,peak,fieldError,shade,lit,moved,nearby,opacity,reversal,step,gl:r.getContext().getError()}
  })
  console.log(result)
  assert.equal(result.gl,0)
  assert.ok(result.peak<.153&&result.fieldError<.003)
  assert.ok(result.shade>5000&&result.lit>5000&&result.moved>5000)
  assert.equal(result.nearby,0)
  assert.ok(result.opacity>.04&&result.opacity<.67&&result.step<.01&&result.reversal<.001)
},{width:960,height:540})
