import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Stand directly under the actual flyer. The reference is the scene
// before reconstruction, compared with the history before motion blur.
// Count pixels that were on the wing and have just cleared it entirely.
const label=process.argv[2]||'flyby'
await desktop(async ({page:p,shot})=>{
  await p.keyboard.press('i')
  await p.keyboard.press('5')
  await p.evaluate(()=>{
    const g=window.game,c=g.lens.camera,w=g.world,f=g.terrain.frame,r=g.renderer,t=f.temporal
    const compose=g.compose.bind(g)
    g.compose=()=>{}
    for(let i=0;i<60;i++)g.frame(1/60)
    const rig=g.rigs[w.playerAnimal.id]
    const center=rig.bones.get('Chest').getWorldPosition(c.position.clone())
    const fixed=c.clone(),follow=c.clone()
    fixed.position.copy(center)
    fixed.position.y-=7.2
    fixed.position.x+=1.2
    fixed.lookAt(center)
    fixed.fov=61
    fixed.updateProjectionMatrix()
    fixed.updateMatrixWorld(true)
    const {width:W,height:H}=r.domElement,N=W*H
    const image=()=>new Uint16Array(N*4)
    const current=image(),motion=image(),history=image()
    const one=new Float16Array(current.buffer),flow=new Float16Array(motion.buffer),two=new Float16Array(history.buffer)
    const last=new Uint8Array(N),before=new Float32Array(N)
    const end=t.end.bind(t)
    t.end=(r,c)=>{
      r.readRenderTargetPixels(t.frame,0,0,W,H,current)
      end(r,c)
    }
    t.invalidate()
    let tick=60
    window.advance=count=>{
      let n=0,error=0,large=0
      for(let step=0;step<count;step++,tick++){
        if(tick!==60)g.frame(1/60)
        follow.copy(c)
        c.copy(fixed)
        for(let j=0;j<(tick===60?23:1);j++)g.terrain.update(w,c)
        compose()
        c.copy(follow)
        r.readRenderTargetPixels(f.dry,0,0,W,H,motion,undefined,1)
        r.readRenderTargetPixels(t.a,0,0,W,H,history)
        for(let j=0;j<N;j++){
          const i=4*j
          const y=two[i+1]
          if(last[j]&&flow[i+3]<.001&&two[i+3]>218){
            const l=one[i+1]
            const green=Math.sqrt(l/(1+l))
            const contrast=Math.abs(green-before[j])
            if(contrast>.065){
              const d=Math.abs(y-green)
              if(d>.45*contrast)large++
              error+=d
              n++
            }
          }
          last[j]=flow[i+3]>.999&&two[i+3]<11
          before[j]=y
        }
      }
      return {tick:tick-1,n,large,error,gl:r.getContext().getError()}
    }
  })
  let n=0,large=0,error=0
  for(const steps of [1,8,8,8,12]){
    const row=await p.evaluate(count=>window.advance(count),steps)
    assert.equal(row.gl,0)
    n+=row.n
    large+=row.large
    error+=row.error
    await shot(label+'-wing-'+row.tick)
  }
  console.log({n,large,meanAbsoluteError:255*error/n})
  assert.ok(n>30000&&large<.01*n&&255*error/n<1.6)
},{width:960,height:540})
