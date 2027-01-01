import {desktop,step} from './browser.mjs'
import assert from 'node:assert/strict'

// Use the same articulated wing with its measured path lengths and with
// three thicker sheets. Compare linear HDR samples before the lens effects.
await desktop(async ({page:p})=>{
  await p.keyboard.press('5')
  await step(p,55)
  const result=await p.evaluate(()=>{
    const g=window.game,c=g.lens.camera,r=g.renderer,t=g.terrain.frame,w=g.world
    const a=w.playerAnimal,rig=g.rigs[a.id]
    const width=t.dry.width,height=t.dry.height,n=width*height
    const sheets=['Wing_L','Wing_R'].map(key=>rig.meshes.get(key))
    const all=[]
    g.scene.traverse(o=>{if(o.isMesh)all.push(o)})
    const held=sheets.map(m=>m.geometry.attributes.tissue.array.slice())
    const sun=g.terrain.sky.params.sunDirection.value
    const mid=rig.bones.get('Chest').getWorldPosition(c.position.clone())
    const camera=sign=>{
      c.position.copy(mid).addScaledVector(sun,sign*5.31)
      c.lookAt(mid)
      c.fov=38
      c.updateProjectionMatrix()
      c.updateMatrixWorld(true)
      g.terrain.sky.update(w,c)
      for(const m of all)m.visible=sheets.includes(m)
    }
    const hdr=new Uint16Array(n*4),surface=new Uint8Array(n*4)
    function sample(distance){
      for(const [j,m] of sheets.entries()){
        const field=m.geometry.attributes.tissue
        for(let i=0;i<field.count;i++)field.array[2*i]=distance<0?held[j][2*i]:Math.round(255*Math.sqrt(2*distance))
        field.needsUpdate=true
      }
      t.temporal.invalidate()
      g.compose()
      r.readRenderTargetPixels(t.dry,0,0,width,height,hdr,undefined,0)
      r.readRenderTargetPixels(t.dry,0,0,width,height,surface,undefined,2)
      const pixel=new Float16Array(hdr.buffer)
      let count=0,x=0,y=0,z=0
      for(let i=0;i<hdr.length;i+=4){
        // Only full coverage of the dielectric material. With no sky
        // drawn the cleared background has alpha one in every attachment.
        if(surface[i+3]<151||surface[i+3]>155)continue
        count++
        x+=pixel[i]
        y+=pixel[i+1]
        z+=pixel[i+2]
      }
      const round=v=>+(v/count).toFixed(6)
      return {distance,count,red:round(x),green:round(y),blue:round(z)}
    }
    function readAt(time){
      const weather=new w.weather.constructor()
      for(let i=0;i<time*24;i++)weather.update(i/24,1/24)
      w.weather=weather
      w.time=time
      g.terrain.sky.update(w,c)
      camera(-1)
      const range=[-1,.018,.062,.5,-1].map(sample)
      camera(1)
      const front=[-1,.5,-1].map(sample)
      return {time,range,front}
    }
    // A dense moving bank crosses the wing at 319 seconds. Keep that
    // case and compare against a gap in the clouds, holding the pose.
    const shade=readAt(319),lit=readAt(352)
    return {shade,lit,gl:r.getContext().getError()}
  })
  assert.equal(result.gl,0)
  function check({time,range,front}){
    console.table([...range,...front].map(s=>({time,...s})))
    for(const s of [...range,...front])assert.ok(s.count>5500&&s.count<672*378*.6)
    assert.deepEqual(range[4],range[0])
    assert.deepEqual(front[2],front[0])
    for(const [i,s] of range.slice(0,3).entries()){
      assert.equal(s.count,range[i+1].count)
      assert.ok(s.red>range[i+1].red+.00001)
    }
    const r=range[0].red-range[3].red,g=range[0].green-range[3].green,b=range[0].blue-range[3].blue
    assert.ok(r>g&&g>b&&b>0)
    assert.ok(r>2*(front[0].red-front[1].red))
    return r
  }
  const shade=check(result.shade),sun=check(result.lit)
  assert.ok(sun>.03&&sun>4*shade)
},{width:672,height:378})
