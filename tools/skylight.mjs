import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Sample real world positions in the shader. Encode back into the worker's
// original convention to catch swapped axes, wrong strides and a flipped
// vertical origin. Also check the fade out of the volume above a high flyer.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(async()=>{
    const {region}=await import('/src/render/clear-sky.ts')
    const {skyField}=await import('/src/render/skylight.ts')
    const {pass}=await import('/src/render/fullscreen.ts')
    const g=window.game,c=g.lens.camera,s=g.terrain.sky,r=g.renderer
    const {nx,nz,ny,base,rise,cell}=region
    const grid=s.skylight.params.skyGrid.value.image.data
    const target=s.insolation.field.clone()
    target.setSize(nx,nz)
    const slice={value:0}
    const sheet=pass(skyField+`
      uniform float altitude;
      void main(){
        vec2 p=(screen-.5)*vec2(${nx},${nz})*${cell};
        vec4 a=valleyLight(vec3(p.x,altitude,p.y));
        gl_FragColor=vec4(a.r,a.gb*(511./255.)+128./255.,a.a);
      }
    `,{...s.skylight.params,altitude:slice})
    const frame=new Uint8Array(nx*nz*4)
    function read(k){
      slice.value=base+(k+.5)*rise
      r.setRenderTarget(target)
      r.render(sheet,c)
      r.readRenderTargetPixels(target,0,0,nx,nz,frame)
      r.setRenderTarget(null)
    }
    let peak=0,cells=0,green=0,dark=0
    for(const k of [3,4,8,11,15,23,26]){
      read(k)
      for(let j=8;j<nz-8;j++)for(let i=8;i<nx-8;i++){
        const a=4*(i+nx*j)
        const b=a+4*k*nx*nz
        for(let l=0;l<4;l++)peak=Math.max(peak,Math.abs(grid[b+l]-frame[a+l]))
        if(frame[a]<55)dark++
        if(frame[a+3]>64)green++
        cells++
      }
    }
    const empty=()=>frame.every((v,i)=>v===[255,128,128,0][i%4])
    read(ny+8)
    const above=empty()
    s.skylight.params.skyInfluence.value=0
    read(3)
    const disabled=empty()
    s.skylight.params.skyInfluence.value=1
    target.dispose()
    sheet.material.dispose()
    const gl=r.getContext()
    const names=r.info.programs.map(t=>{
      const program=t.program
      const count=gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS)
      const list=[]
      for(let i=0;i<count;i++){
        const info=gl.getActiveUniform(program,i)
        if([gl.SAMPLER_2D,gl.SAMPLER_3D,gl.SAMPLER_2D_ARRAY,gl.SAMPLER_CUBE,gl.SAMPLER_2D_SHADOW].includes(info.type))
          for(let k=0;k<info.size;k++)list.push(info.name)
      }
      return list
    })
    return {peak,cells,green,dark,above,disabled,gl:gl.getError(),programs:names.filter(a=>a.includes('skyGrid')).length,
      river:names.some(a=>a.includes('mirrorMotion')&&a.includes('skyGrid')),units:Math.max(...names.map(a=>a.length))}
  })
  console.log(result)
  assert.equal(result.gl,0)
  assert.ok(result.peak<=1)
  assert.ok(result.green>2000&&result.dark>1500)
  assert.ok(result.above&&result.disabled)
  assert.ok(result.river&&result.programs>=9)
  assert.ok(result.units<=16)
},{width:960,height:540})
