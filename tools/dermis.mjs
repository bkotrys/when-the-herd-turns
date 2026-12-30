import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Sample the actual skin of all nine animated bodies. Replace only the
// perceptual roughness input with two constants. Increasing the green
// channel must broaden highlights, even if the body also has waxy scales.
await desktop(async ({page:p})=>{
  const result=await p.evaluate(()=>{
    const g=window.game,c=g.lens.camera,w=g.world,t=g.terrain.frame,r=g.renderer
    const width=t.dry.width,height=t.dry.height,n=width*height
    const light=new t.motion.atlas.constructor(new Uint8Array([255,0,0,255]),1,1)
    const surface=new Uint8Array(n*4),motion=new Uint16Array(n*4)
    const rows=[],seen=new Set()
    const meshes=[]
    g.scene.traverse(o=>{if(o.isMesh)meshes.push(o)})
    const render=()=>{
      t.temporal.invalidate()
      g.compose()
      r.readRenderTargetPixels(t.dry,0,0,width,height,surface,undefined,2)
      r.readRenderTargetPixels(t.dry,0,0,width,height,motion,undefined,1)
      let count=0,x=0,v=0
      for(let i=0;i<surface.length;i+=4){
        if(motion[i+3]!==0x3c00||surface[i+3]<145||surface[i+3]>180)continue
        const value=surface[i+2]/255
        count++
        x+=value
        v+=value*value
      }
      return {count,mean:x/count,sigma:Math.sqrt(Math.max(0,v/count-(x/count)**2))}
    }
    const rounded=x=>+x.toFixed(4)
    for(const a of w.animals){
      if(seen.has(a.kind))continue
      seen.add(a.kind)
      const rig=g.rigs[a.id]
      const mesh=rig.meshes.get('Body'),m=mesh.material
      const {chest,radius}=a.species
      const eye=a.at(radius*2.42,chest+radius*.61,radius*3.83)
      const at=a.at(.88*radius,chest)
      c.position.set(eye.x,eye.y,eye.z)
      c.lookAt(at.x,at.y,at.z)
      c.updateMatrixWorld(true)
      rig.silhouette.update(0,a.size)
      rig.update(0,true,0,w.weather.light)
      rig.root.visible=true
      g.terrain.sky.update(w,c)
      // No foliage or second animal to bias the body measurement.
      for(const q of meshes)q.visible=q===mesh
      const map=m.roughnessMap
      if(!map)throw Error('Missing body roughness '+a.kind)
      const uniform=rig.skin.surface
      uniform.set(0,-100,0,0)
      const dry=render()
      m.roughnessMap=light
      const level=v=>{
        light.image.data[1]=v
        light.needsUpdate=true
        return render()
      }
      const smooth=level(68),rough=level(205)
      m.roughnessMap=map
      uniform.x=1
      const rain=render()
      uniform.set(0,100,1,0)
      const swim=render()
      rows.push({kind:a.kind,pixels:dry.count,coverage:Math.max(...[smooth,rough,rain,swim].map(q=>Math.abs(q.count-dry.count))),
        smooth:rounded(smooth.mean),rough:rounded(rough.mean),gain:rounded(rough.mean-smooth.mean),
        dry:rounded(dry.mean),grain:rounded(dry.sigma),rain:rounded(rain.mean),swim:rounded(swim.mean)})
    }
    light.dispose()
    return {rows,gl:r.getContext().getError()}
  })
  console.table(result.rows)
  assert.equal(result.gl,0)
  assert.equal(result.rows.length,9)
  for(const a of result.rows){
    assert.ok(a.pixels>6000&&a.pixels<576*324&&a.coverage===0,a.kind+' body mask')
    assert.ok(a.gain>.123,a.kind+' mapped roughness')
    assert.ok(a.grain>.018,a.kind+' material variation')
    assert.ok(a.dry>a.rain+.068&&a.rain>a.swim+.036,a.kind+' water film')
  }
},{width:576,height:324})
