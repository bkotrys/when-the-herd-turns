import {Vector3} from 'three'
import {make} from './gait.mjs'

/** Compute the centres of the two lobes, or the foremost 7 cm of the four
 * spikes, from the skinned mesh. The contact solver must work without Three. */
export async function tailSamples(kind) {
  const rig=await make(kind),a=rig.animal
  const mesh=rig.meshes.get('Body'),p=mesh.geometry.attributes.position
  const all=Array.from({length:p.count},(_,i)=>i)
  const packs=kind==='anky'?
    [1,-1].map(s=>all.filter(i=>p.getZ(i)<-3.719&&s*p.getX(i)>0)):
    [1,-1].flatMap(s=>[true,false].map(end=>all.filter(i=>p.getZ(i)<-4.72&&s*p.getX(i)>.932&&(p.getZ(i)<-5)===end)))
  a.do('sweep',kind==='anky'?1.89:1.635)
  const scratch=new Vector3()
  function pose(t) {
    a.elapsed=t*a.duration
    rig.update(a.elapsed)
    return packs.map(ids=>{
      const v=new Vector3()
      for(const i of ids)v.add(mesh.getVertexPosition(i,scratch).applyMatrix4(mesh.matrixWorld))
      return v.multiplyScalar(1/ids.length)
    })
  }
  return {a,rig,pose}
}

if(process.argv[1]?.endsWith('/tails.mjs')){
  for(const [kind,name,start,end] of [['anky','out',40,60],['anky','back',74,94],['stego','spikes',41,63]]){
    const {pose}=await tailSamples(kind)
    console.log('const '+name+'=[')
    for(let i=start;i<=end;i++){
      const row=pose(i/(kind==='anky'?132:135)).flatMap(v=>v.toArray().map(x=>Number(x.toFixed(3))))
      console.log('  ['+row.join(',')+'],')
    }
    console.log(']')
  }
}
