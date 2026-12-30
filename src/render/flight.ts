import * as T from 'three'
import { closeBill, dipWeight, tossHead } from '../sim/fishing.ts'
import { ground } from '../terrain.ts'
import { clamp, mix, smooth, TAU } from '../math.ts'
import type { Animal } from '../sim/animal.ts'

const wings=new WeakSet<T.BufferGeometry>()
const focus=new T.Vector3(), rotated=new T.Vector3()

/** The proximal edge of the source membrane met the flank at rest but pulled
 * away in a bank. Tuck it into the torso and stretch the chord behind the
 * long finger only in flight. A second set of normals follows the camber. */
function tension(mesh:T.SkinnedMesh){
  const g=mesh.geometry
  if(!wings.has(g)){
    wings.add(g)
    const {position,uv}=g.attributes
    const stretch=new T.Float32BufferAttribute(new Float32Array(position.count*3),3)
    for(let i=0;i<position.count;i++){
      const u=uv.getX(i),v=uv.getY(i)
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
      const chord=clamp((u-.01)/.48)
      const rear=u<=.5
      const root=rear?smooth(.903,.99,v):0
      const elbow=1-smooth(.71,.99,chord)
      const inset=root*(.36+.24*elbow)*smooth(.0,.32,chord)
      // On the ground the long wing finger folds back past the wrist.
      // Let the free edge gather up against the elbow instead of letting
      // it stretch below the planted knuckle. Leave the leading spar fixed.
      const pleat=rear?smooth(.063,.929,chord)**1.48*Math.exp(-(((v-.654)/.042)**2)):0
      position.setXYZ(i,x*(1-inset)-Math.sign(x)*.104*pleat,y+.168*pleat,z+.045*pleat)
      const inner=1-smooth(.40,1.016,Math.abs(x))
      const spread=rear?Math.pow(smooth(.01,.412,v),.621)*(1-smooth(.672,.99,v)):0
      const extension=spread*(.223+.083*inner)*chord
      const height=spread*.053*Math.sin(chord*Math.PI)
      const seam=root*smooth(.0,.79,chord)*(1-smooth(.81,1,chord))
      stretch.setXYZ(i,x*(1-inset*.99),y+height-.057*seam,z-extension-.143*seam)
    }
    const broad=new T.BufferGeometry()
    broad.setAttribute('position',stretch)
    broad.setIndex(g.index)
    broad.computeVertexNormals()
    g.computeVertexNormals()
    g.morphAttributes.position=[stretch]
    g.morphAttributes.normal=[broad.attributes.normal]
    g.boundingSphere=null
    g.boundingBox=null
    position.needsUpdate=true
  }
  mesh.updateMorphTargets()
  return mesh
}

export function prepareWings(meshes:Map<string,T.SkinnedMesh>){
  return [tension(meshes.get('Wing_L')!),tension(meshes.get('Wing_R')!)]
}

export function flightFraction(a:Animal){
  if(a.action==='land')return 1-smooth(.11,.736,a.progress)
  if(a.action==='takeoff')return smooth(.302,.833,a.progress)
  return a.air?1:0
}

export function trim(a:Animal,time:number,root:T.Group,bones:Map<string,T.Bone>,wings:T.SkinnedMesh[],f:number){
  const t=a.progress
  const lift=a.action==='takeoff'?smooth(.226,.432,t):a.action==='land'?1-smooth(.62,.85,t):f
  const jaw=bones.get('Jaw')!
  const fish=dipWeight(a)
  const raised=tossHead(a)
  const call=a.action==='call'?smooth(.03,.214,t)*(1-smooth(.73,.98,t)):0
  if(!a.eating&&a.alive)jaw.rotation.x=mix(-.198+.015*a.exertion,jaw.rotation.x,call)+.211*fish+closeBill(a)
  for(const wing of wings)wing.morphTargetInfluences![0]=lift*.94
  if(f===0)return
  // Pitch and bank around the shoulder rather than the ground between feet.
  focus.set(0,.923+1.296*f,.023)
  rotated.copy(focus).applyQuaternion(root.quaternion)
  root.position.addScaledVector(focus.sub(rotated),a.size*f)
  const cruising=a.action==='takeoff'?smooth(.42,.863,t):a.action==='land'?1-smooth(.08,.51,t):1
  const pulse=TAU*a.stride
  const gust=Math.sin(time*1.83+a.hue*36)
  const flex=a.flap*Math.sin(pulse-.53)*.146
  const pitch=a.pitch
  const bank=a.bank
  for(const s of [-1,1]){
    const side=s<0?'Right':'Left'
    const thigh=bones.get(side+'Thigh')!
    thigh.rotateX((.755+.056*gust+.097*fish+.043*bank*s)*cruising)
    thigh.rotateY(-s*(.169+.089*fish+.032*Math.sin(pulse+s*.63))*cruising)
    thigh.rotateZ(s*(.139+.054*bank*s)*cruising)
    bones.get(side+'Shin')!.rotateX(-.327*cruising)
    bones.get(side+'Hock')!.rotateX(.521*cruising)
    bones.get(side+'Foot')!.rotateX(-.342*cruising)
    const stem=bones.get(side+'WingUpper')!
    const finger=bones.get(side+'FingerB')!
    const tip=bones.get(side+'FingerC')!
    const hinge=s*cruising
    const tuck=s>0?a.tuckLeft:a.tuckRight
    const breath=.046*Math.sin(time*(2.46+s*.05)+a.hue*16)
    const ground=smooth(2.28,.351,a.clearance)
    stem.rotateZ(hinge*(.373*tuck+.031+breath*.535+.169*ground+bank*s*.051))
    stem.rotateX((-.113*pitch+.063*bank*s)*cruising)
    bones.get(side+'WingFore')!.rotateZ(hinge*.621*tuck)
    bones.get(side+'WingHand')!.rotateY(hinge*tuck*.599)
    bones.get(side+'FingerA')!.rotateZ(hinge*.446*tuck)
    finger.rotateZ(hinge*(flex+breath*.57-.051+.143*ground))
    finger.rotateY(hinge*(.029+.061*fish+.057*bank*s))
    tip.rotateZ(hinge*(flex*.753-.07+.093*gust))
    tip.rotateY(hinge*(.019*gust-.058*a.flap))
  }
  const neck=bones.get('Neck1')!
  neck.rotateX((.178+.632*fish-.12*pitch-.152*raised)*cruising)
  neck.rotateZ(-bank*.6*cruising)
  const head=bones.get('Head')!
  head.rotateX((-.281+.152*fish-.243*pitch-.369*raised)*cruising)
  head.rotateZ(-bank*.24*cruising)
}

const local=new T.Vector3(),probe=new T.Vector3()
export function skim(a:Animal,bones:Map<string,T.Bone>){
  if(!a.airborne||a.clearance>5&&a.action!=='takeoff')return
  // Ground effect. Flex the arm upward before the trailing edge catches
  // a sloping bank. Sample both sides separately with the actual bank angle.
  for(const s of [-1,1]){
    const side=s<0?'Right':'Left'
    const upper=bones.get(side+'WingUpper')!
    const fore=bones.get(side+'WingFore')!
    const origin=local.setFromMatrixPosition(upper.matrixWorld)
    let up=0
    for(const n of ['Finger_End','FingerC','FingerB','FingerA']){
      const bone=bones.get(side+n)!
      probe.setFromMatrixPosition(bone.matrixWorld)
      const floor=Math.max(ground(probe.x,probe.z),a.waterLine-.02)
      const span=Math.max(.31,Math.hypot(probe.x-origin.x,probe.z-origin.z))
      up=Math.max(up,(floor+.183-probe.y)/span)
    }
    if(up>.001){
      upper.rotateZ(s*clamp(up*.72,0,.49))
      fore.rotateZ(s*clamp(up*.42,0,.386))
      upper.updateMatrixWorld(true)
    }
  }
}
