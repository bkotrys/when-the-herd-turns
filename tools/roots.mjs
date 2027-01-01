import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Probe a complete ring around each actual stem, with the production
// height field and instance transforms. Check both the fitted positions
// and how the normal tilts, before lighting, temporal filtering or DOF.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(async()=>{
    const {fitRoots}=await import('/src/render/root-bed.ts')
    const {pass}=await import('/src/render/fullscreen.ts')
    const {ground}=await import('/src/terrain.ts')
    const g=window.game,c=g.lens.camera,r=g.renderer,t=g.terrain
    const entries=t.forest.sets.flatMap(s=>s.group)
    const w=256,samples=16,h=Math.ceil(entries.length*samples/w)
    const block=t.frame.temporal.frame.clone()
    block.setSize(w,h)
    const words=new Uint16Array(w*h*4),info=new Float16Array(words.buffer)
    const data=new Float32Array(w*h*16)
    const rays=[]
    for(const {loc:o,base} of entries){
      const m=base.elements
      const a=Math.hypot(m[0],m[2]),b=Math.hypot(m[8],m[10])
      for(let j=0;j<samples;j++){
        const angle=(j+.37)*Math.PI*2/samples
        const reach=(1.34+.553*(j%5))*o.r
        const x=reach*Math.cos(angle)/a,z=reach*Math.sin(angle)/b
        const u=x*m[0]+z*m[8]+o.x,v=x*m[2]+z*m[10]+o.z
        const rise=ground(u,v)-o.y
        const cap=Math.min(1,.817*m[5])
        const disp=Math.min(cap,rise)
        const px=Math.floor(u*2)/2,py=Math.floor(v*2)/2
        const upper=u-px+v-py>.5
        const x0=upper?px+.5:px,z0=upper?py+.5:py
        const dx=(ground(px+.5,z0)-ground(px,z0))*2
        const dz=(ground(x0,py+.5)-ground(x0,py))*2
        const k=rays.length*16
        data.set([m[0],m[5],m[2],m[8],m[10],m[12],m[13],m[14],x,0,z,disp],k)
        rays.push({rise,disp,cap,dx,dz,border:Math.min(u-px,v-py,px+.5-u,py+.5-v,Math.abs(.5-(u-px)-(v-py)))})
      }
    }
    const atlas=t.frame.motion.atlas
    const raysTex=new atlas.constructor(data,w*4,h,atlas.format,atlas.type)
    raysTex.needsUpdate=true
    const sheet=pass(`
      #define USE_INSTANCING
      uniform highp sampler2D samples;
      uniform float enabled;
      mat4 instanceMatrix;
      vec4 treeBand;
    `+fitRoots+`
      void main(){
        ivec2 uv=ivec2(gl_FragCoord.xy)*ivec2(4,1);
        vec4 a=texelFetch(samples,uv,0);
        vec4 b=texelFetch(samples,uv+ivec2(1,0),0);
        vec4 point=texelFetch(samples,uv+ivec2(2,0),0);
        vec3 p=point.xyz;
        vec3 u=vec3(a.x,.0,a.z),v=vec3(.0,max(.01,a.y),.0),w=vec3(a.w,.0,b.x);
        instanceMatrix=mat4(vec4(u,.0),vec4(v,.0),vec4(w,.0),vec4(b.yzw,1.));
        treeBand=vec4(.0,.0,.0,-enabled);
        vec3 n=vec3(.0,1.,.0);
        rootJoint(p,n);
        vec3 dir=mat3(instanceMatrix)*(n/max(vec3(.00001),vec3(dot(u,u),dot(v,v),dot(w,w))));
        // Compare the local control exactly. For transformed probes, test
        // the composed result in world space including the nonuniform scale.
        // Subtract the CPU prediction before storing FP16. A raw drop
        // of several metres would lose millimetres in this buffer alone.
        gl_FragColor=vec4(p.y*a.y-point.w*enabled,enabled==0.?n:normalize(dir));
      }
    `,{rootBed:t.leaves.uniforms.rootBed,samples:{value:raysTex},enabled:{value:0}})
    let error=0,controls=0,before=0,after=0,uncapped=0,caps=0,normal=0,steep=0
    for(const enabled of [0,1]){
      sheet.material.uniforms.enabled.value=enabled
      r.setRenderTarget(block)
      r.render(sheet,c)
      r.readRenderTargetPixels(block,0,0,w,h,words)
      for(let j=0;j<rays.length;j++){
        const k=4*j
        if(!enabled){
          if(info[k]!==0||info[k+1]!==0||info[k+2]!==1||info[k+3]!==0)controls++
          continue
        }
        const {rise,disp,cap,dx,dz,border}=rays[j]
        const d=Math.abs(rise-disp-info[k])
        error=Math.max(error,Math.abs(info[k]))
        before+=Math.abs(rise)
        after+=d
        if(rise>=cap)caps++
        else uncapped=Math.max(uncapped,d)
        if(border>.0001&&rise<cap-.004){
          const cos=(-dx*info[k+1]+info[k+2]-dz*info[k+3])/Math.hypot(1,dx,dz)
          normal=Math.max(normal,1-cos)
          if(Math.hypot(dx,dz)>.3)steep++
        }
      }
    }
    r.setRenderTarget(null)
    block.dispose()
    sheet.material.dispose()
    raysTex.dispose()
    return {trees:entries.length,probes:rays.length,error,controls,caps,uncapped,normal,steep,
      before:before/rays.length,after:after/rays.length,gl:r.getContext().getError()}
  })
  console.log(result)
  assert.equal(result.gl,0)
  assert.equal(result.controls,0)
  assert.ok(result.probes>40000&&result.steep>3000)
  assert.ok(result.error<.0026&&result.normal<.001)
  assert.ok(result.after<result.before*.13)
},{width:960,height:540})
