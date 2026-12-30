import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Fixed view, no jitter, matched depth. Measure the actual display pixels
// touched by each local lighting term in isolation, then repeat the control.
const poses={
  ford:[-8,3.8,6,2,1.1,-3,53],
  marsh:[-1.6,1.03,11,.2,.4,7,48],
  sand:[1.28,1.3,12,1.7,.39,9.7,48],
  ground:[.17,1.81,12.41,.2,.43,10.81,43],
  stone:[6.5,1.69,12.5,9,.9,10,57],
  gravels:[-12,.75,12,-13,.17,6,57],
  eyes:[.14,6.105,14.536,-.88,6.133,14.501,40],
  rapids:[-198,1.32,16,-212,11,8,83]
}
const tag=process.argv[2]
await desktop(async ({page:p,shot})=>{
  const results=[]
  for(const [name,pose] of Object.entries(poses)){
    const info=await p.evaluate(pose=>{
      const g=window.game,c=g.lens.camera,frame=g.terrain.frame,gl=g.renderer.getContext()
      const {width:w,height:h}=g.renderer.domElement
      c.position.fromArray(pose)
      c.lookAt(...pose.slice(3,6))
      c.fov=pose[6]
      c.updateProjectionMatrix()
      c.updateMatrixWorld(true)
      for(let i=0;i<31;i++)g.terrain.update(g.world,c)
      const capture=(x,y)=>{
        frame.temporal.index=0
        frame.rayQuality.set(x,y)
        g.compose()
        const buf=new Uint8Array(w*h*4)
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,buf)
        return buf
      }
      const off=capture(0,0)
      function delta(data){
        let changed=0,large=0,total=0,max=0
        for(let i=0;i<off.length;i+=4){
          const d=Math.max(Math.abs(off[i]-data[i]),Math.abs(off[i+1]-data[i+1]),Math.abs(off[i+2]-data[i+2]))
          total+=d
          if(d>=2)changed++
          if(d>16)large++
          max=Math.max(max,d)
        }
        return [changed,large,+((total/(w*h)).toFixed(4)),max]
      }
      const [bounce,lit,mean,peak]=delta(capture(1,0))
      const [occluded,shade,darkness]=delta(capture(0,1))
      const [control]=delta(capture(0,0))
      frame.rayQuality.set(1,1)
      frame.temporal.index=0
      g.compose()
      return {bounce,lit,mean,peak,occluded,shade,darkness,control,gl:gl.getError()}
    },pose)
    results.push({name,...info})
    if(tag)await shot(tag+'-'+name)
  }
  console.table(results)
  assert.ok(results.every(row=>!row.gl&&row.control===0))
  assert.ok(results.some(row=>row.bounce>500)&&results.some(row=>row.occluded>500))
},{width:1280,height:720})
