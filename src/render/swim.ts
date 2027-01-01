import type {Bone} from 'three'
import {clamp, mix, smooth, TAU} from '../math.ts'
import type {Animal} from '../sim/animal.ts'
import {tossHead} from '../sim/fishing.ts'

/** In deep water a relaxed hind leg trails the hips. Drive the recovery
 * with the knee rather than replaying a terrestrial stride in mid-water. */
export function paddle(a:Animal,bones:Map<string,Bone>){
  const k=a.swim
  if(k<.002)return
  const spino=a.kind==='spino'
  const effort=smooth(.088,2.1,a.motion)
  const wave=a.stride*TAU
  const flex=k*(spino?.42+.58*effort:.35+.65*effort)
  if(spino){
    bones.get('Spine1')!.rotateX(.132*k)
    bones.get('Chest')!.rotateY(.084*flex*Math.sin(wave+1.6))
    bones.get('Neck1')!.rotateX(.131*k)
    bones.get('Head')!.rotateX(-.172*k)
  }
  for(const s of [-1,1]){
    const side=s<0?'Right':'Left'
    const drive=s*Math.sin(wave)
    const drag=s*Math.cos(wave)
    const kick=spino?.34:.53
    bones.get(side+'Thigh')!.rotateX((spino?.716:.32)*k+kick*flex*drive)
    bones.get(side+'Shin')!.rotateX(-.184*k+flex*(.213*drive-.336*drag))
    bones.get(side+'Foot')!.rotateX(.422*k+.325*flex*drag)
    const arm=bones.get(side+'ArmUpper')
    if(arm){
      arm.rotateX(.27*k-kick*.816*flex*drive)
      bones.get(side+'ArmLower')!.rotateX(.331*flex*drag)
    }
    if(spino){
      bones.get(side+'Arm')!.rotateX(.34*k-.139*flex*drive)
      bones.get(side+'ForeArm')!.rotateX(.23*k-.146*flex*drag)
    }
  }
  // Travelling lateral wave from the tail base to the expanded paddle.
  const ample=1-.91*Math.abs(a.tailCurve)
  for(let i=1;i<=5;i++){
    const bone=bones.get('Tail'+i)
    if(!bone)continue
    const weight=spino?.099+i*.049:.048
    bone.rotateY(Math.sin(wave+.87-i*1.03)*weight*flex*ample)
    if(spino)bone.rotateX((-.145+.047*i)*k)
  }
}

export function snapWeight(a:Animal){
  if(a.kind!=='spino'||a.action!=='fish')return 0
  return smooth(.124,.346,a.progress)*(1-smooth(.463,.676,a.progress))
}

export function fishPose(a:Animal,bones:Map<string,Bone>){
  const catching=a.action==='fish'
  const t=a.progress
  const throwBack=tossHead(a)
  const jaw=bones.get('Jaw')!
  if(catching){
    const waiting=smooth(0,.097,t)*(1-smooth(.117,.226,t))
    const lower=smooth(.116,.347,t)*(1-smooth(.456,.677,t))
    const depth=clamp((a.waterLine-a.y)/a.size,0,2.37)
    bones.get('Spine1')!.rotateX(lower*(a.pitch-.051*depth+.048))
    bones.get('Neck1')!.rotateX(.186*waiting+.096*lower)
    bones.get('Neck2')!.rotateY(waiting*a.scoop*.109)
    bones.get('Head')!.rotateX(.212*waiting)
    const gape=smooth(.146,.282,t)*(1-smooth(.323,.385,t))
    jaw.rotation.x=mix(jaw.rotation.x,-.286+.479*gape,smooth(.092,.226,t)*(1-smooth(.573,.759,t)))
  }
  if(a.catchId>=0){
    const close=smooth(.003,.101,a.catchAge)
    bones.get('Neck1')!.rotateX(-throwBack*.201)
    bones.get('Head')!.rotateX(-throwBack*.36)
    jaw.rotation.x=mix(jaw.rotation.x,-.242+throwBack*.258,close)
  }
}
