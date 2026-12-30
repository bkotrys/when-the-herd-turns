import * as T from 'three'
import { clamp, hash, mix, smooth, sq, TAU } from '../math.ts'
import type { Burrower } from '../sim/burrows.ts'
import type { World } from '../sim/world.ts'
import { ground } from '../terrain.ts'
import { fur, joints } from './pelt.ts'

const inverse=new T.Quaternion(),point=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),end=new T.Vector3()

/** Pose the two bends of one leg in the sagittal plane. The paw moves
 * backward exactly as far as the body moves forward in stance. */
function leg(bones:T.Bone[],front:boolean,side:number,amount:number,sprint:number,cycle:number,rear:number){
  const first=(front?13:7)+(side>0?3:0)
  const [hip,knee,ankle]=[bones[first],bones[first+1],bones[first+2]]
  const slide=mix(.5,.086,sprint)
  const offset=(side>0?slide:0)+(front?.49:0)
  const t=(cycle+offset)%1
  const stance=mix(.563,.204,sprint)
  const stride=mix(.309,.81,sprint)
  const u=clamp((t-stance)/(1-stance))
  const span=stride*stance
  const reach=amount*span*(t<stance?.5-t/stance:smooth(0,1,u)-.5)
  const lift=amount*Math.sin(Math.PI*u)*(.042+.041*sprint)
  const [,x,y,z]=joints[first+2]
  point.set(x,y+lift+(front?.069*rear:0),z+reach)
  // Work in the upper joint's parent space. No inverse of the world scale.
  const pelvis=bones[0],chest=bones[1]
  point.sub(pelvis.position).applyQuaternion(inverse.copy(pelvis.quaternion).invert())
  if(front)point.sub(chest.position).applyQuaternion(inverse.copy(chest.quaternion).invert())
  const target=end.copy(point).sub(hip.position)
  const left=a.copy(knee.position),right=b.copy(ankle.position)
  const len=Math.hypot(left.z,left.y),leg=Math.hypot(right.z,right.y)
  const d=clamp(Math.hypot(target.y,target.z),.018,len+leg-.00002)
  const base=Math.atan2(-target.z,-target.y)
  const alpha=Math.acos(clamp((sq(len)+sq(d)-sq(leg))/(2*len*d),-1,1))
  const beta=Math.acos(clamp((sq(leg)+sq(d)-sq(len))/(2*leg*d),-1,1))
  const firstAngle=Math.atan2(-left.z,-left.y)
  const secondAngle=Math.atan2(-right.z,-right.y)
  const sign=front?1:-1
  hip.rotation.x=base+sign*alpha-firstAngle
  knee.rotation.x=base-sign*beta-secondAngle-hip.rotation.x
  const world=pelvis.rotation.x+(front?chest.rotation.x:0)+hip.rotation.x+knee.rotation.x
  ankle.rotation.x=-world+amount*.637*Math.sin(TAU*u)
}

type Fur=ReturnType<typeof fur>
class Runner {
  mesh:T.SkinnedMesh
  joints:T.Bone[]=[]
  constructor(coat:Fur,scene:T.Scene){
    // The geometry and shader program can be shared. The previous bone
    // palette row is a per-animal uniform.
    const material=coat.material.clone()
    material.customProgramCacheKey=coat.material.customProgramCacheKey
    material.onBeforeCompile=coat.material.onBeforeCompile
    const skin=this.mesh=new T.SkinnedMesh(coat.geometry,material)
    skin.name='Burrower'
    skin.castShadow=skin.receiveShadow=true
    skin.frustumCulled=false
    for(const [parent,x,y,z] of joints){
      const bone=new T.Bone()
      bone.position.set(x,y,z)
      if(parent<0)skin.add(bone)
      else{
        const from=joints[parent]
        bone.position.sub(point.set(from[1],from[2],from[3]))
        this.joints[parent].add(bone)
      }
      this.joints.push(bone)
    }
    skin.bind(new T.Skeleton(this.joints))
    scene.add(skin)
  }
  pose(m:Burrower,time:number){
    const mesh=this.mesh,bones=this.joints
    const dead=m.lost>=0
    const fall=dead?smooth(0,.27,time-m.lost):0
    const scraps=dead&&m.meal?.amount===0?smooth(0,.43,time-m.meal.lastBite):0
    const size=m.size*(1-.98*scraps)
    const s=Math.sin(m.yaw)*size*.146,c=Math.cos(m.yaw)*size*.146
    const incline=Math.atan2(ground(m.x+s,m.z+c)-ground(m.x-s,m.z-c),.292*size)
    const phase=TAU*m.stride
    const gait=smooth(.032,.472,m.speed)
    const sprint=smooth(.28,3.8,m.speed)
    const t=(dead?m.lost:time)*(1+hash(m.id,929)*.27)+m.id*4.76
    const sniff=Math.cos(3.62*t+Math.cos(2.07*t)*1.3)
    const lift=m.lift*(1-fall)
    const air=Math.sin(phase-.83)*sprint
    const pulse=.0022*Math.sin(6.91*t)*(1-fall)
    const bob=(.005*Math.sin(phase*2)+air*.017)*gait
    mesh.visible=true
    mesh.scale.setScalar(size)
    mesh.position.set(m.x,m.y+size*(.069*fall-.288*smooth(0,1,m.burrow)),m.z)
    mesh.rotation.set(-incline,m.yaw,fall*1.442,'YXZ')
    const pelvis=bones[0],chest=bones[1],head=bones[2]
    pelvis.position.y=.125+bob+pulse
    pelvis.rotation.x=air*.127-.239*lift+.076*fall
    chest.rotation.x=.021*(1-gait)*sniff-.126*lift-.211*air
    chest.rotation.y=.048*gait*Math.sin(phase)-m.turn*.093
    head.rotation.set(.123+.119*sniff-.221*lift+.036*Math.sin(t*21.)+.231*fall,
      (.36*Math.sin(2.73*t)+.126*Math.cos(8.1*t))*(1-gait)+.19*m.turn,
      Math.sin(2.71*t)*.102*(1-gait),'YXZ')
    for(let i=3;i<7;i++){
      const bone=bones[i]
      bone.rotation.x=.048*Math.cos(3.34*t-i)+.054*sprint+.069*air
      bone.rotation.y=.147*Math.sin(t*2.7-i*.72+gait*phase*.43)-.224*m.turn
    }
    for(const side of [-1,1]){
      const twitch=Math.max(0,Math.sin(t*3.47+side))**19
      const ear=bones[side<0?19:20]
      ear.rotation.y=side*(.21*sniff+.628*twitch)
      ear.rotation.x=-.771*gait-.27*twitch
      leg(bones,false,side,gait,sprint,m.stride,lift)
      leg(bones,true,side,gait,sprint,m.stride,lift)
    }
  }
}

export class SmallGame {
  coat=fur()
  scene:T.Scene
  private active=new Map<Burrower,Runner>()
  private free:Runner[]=[]
  constructor(scene:T.Scene){
    this.scene=scene
    // Include a representative pelt when preparing the scene programs.
    const first=new Runner(this.coat,scene)
    first.mesh.visible=false
    this.free.push(first)
  }
  update(w:World,camera:T.PerspectiveCamera){
    for(const runner of this.active.values())runner.mesh.visible=false
    const p=camera.position
    for(const m of w.burrows.animals){
      if(m.burrow>.99||m.lost>=0&&m.meal?.amount===0&&w.time-m.meal.lastBite>.43)continue
      if(sq(p.x-m.x)+sq(p.z-m.z)+sq(p.y-m.y)>32*32)continue
      let actor=this.active.get(m)
      if(!actor){
        actor=this.free.pop()??new Runner(this.coat,this.scene)
        this.active.set(m,actor)
      }
      actor.pose(m,w.time)
    }
    // Recycle only after posing this view. A reused skeleton must have
    // a gap in its visibility history before it can represent a new body.
    for(const [m,runner] of this.active){
      if(runner.mesh.visible)continue
      this.active.delete(m)
      this.free.push(runner)
    }
  }
}
