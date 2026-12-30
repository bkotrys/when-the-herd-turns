import * as T from 'three'
import {ground} from '../terrain.ts'
import {hash, smooth} from '../math.ts'
import type {World} from '../sim/world.ts'
import {Branches, pigment, V} from './botany.ts'
import type {Leaves} from './leaves.ts'
import type {Rig} from './pose.ts'
import {Cuttings} from './stands.ts'

function cutting(crown:boolean){
  const g=new Branches()
  for(let i=0;i<10;i++){
    const side=i%2===0?-1:1
    const base=V(.019*side,0,.026)
    const tip=V(side*(.382+.316*hash(15,i)),.126-.306*hash(16,i),-.254+.645*hash(17,i))
    if(i===6)tip.set(-.083,.054,.517)
    if(i===7)tip.set(.136,-.113,.542)
    const tone=pigment(1.036+.475*hash(194,i),1.139,1.034,.857)
    g.frond(crown?2:i===4||i===7?6:4,base,tip,crown?.367:.307,.014+.072*hash(34,i),
      side*(.49+i*.227),tone,6,.22,side*.574,0,.022,i%2===1)
  }
  return g.build()
}

const up=V(0,1,0),root=V(),axis=V()
const anchor=V(),tip=V(),position=V(),size=V(),angle=new T.Euler(0,0,0,'YXZ')
const rotation=new T.Quaternion(),matrix=new T.Matrix4()

/** Keep a fresh cutting at the moving part of the plant. Transfer it
 * to the animated jaws only when that animal actually consumed a unit. */
export class Crops {
  grazers:Rig[]=[]
  stalks:Cuttings
  shoots:Cuttings
  fronds:Cuttings
  constructor(scene:T.Scene,leaves:Leaves){
    const stalk=new Branches()
    for(const a of [-1.1,.38,1.97]){
      stalk.frond(4,V(),up,.424,.032,a,pigment(1.476,1.09,1,.71),6,.178,.43,0,.009)
    }
    this.stalks=new Cuttings(scene,stalk.build(),leaves.cuttings,48,true,leaves.shadow)
    this.shoots=new Cuttings(scene,cutting(true),leaves.cuttings,16,true,leaves.shadow)
    this.fronds=new Cuttings(scene,cutting(false),leaves.cuttings,48,true,leaves.shadow)
  }
  update(w:World,camera:T.PerspectiveCamera){
    this.stalks.begin()
    this.shoots.begin()
    this.fronds.begin()
    for(const rig of this.grazers){
      const a=rig.animal
      if(a.action!=='eat'||!a.goal||a.progress>.961||!rig.root.visible)continue
      const food=w.habitat.food[a.foodId]
      if(!food||(!a.hit&&food.amount===0))continue
      const crown=food.type==='crown', t=a.progress
      position.copy(a.goal)
      if(camera.position.distanceToSquared(position)>52*52)continue
      const grab=a.hit?smooth(.419,.498,t):0
      const fold=a.hit?.29*smooth(.56,.653,t)+.27*smooth(.71,.767,t)+.44*smooth(.827,.948,t):0
      const visible=smooth(.087,.326,t)*(1-fold)
      if(visible<.003)continue
      const scale=(crown?1.338:a.kind==='trike'?1.113:.913)*a.size
      if(grab>0){
        anchor.setFromMatrixPosition(rig.bones.get('Jaw_End')!.matrixWorld)
        tip.setFromMatrixPosition(rig.bones.get('Head_End')!.matrixWorld)
        anchor.lerp(tip,.396)
        position.lerp(anchor,grab)
      }else if(!crown)position.y-=(1-visible)*.19*scale
      // The tensioned stem grows out of the selected root, even if the
      // animal reaches the outer edge. It recoils into the browsed patch.
      if(!crown&&t<.594){
        root.set(food.x,ground(food.x,food.z),food.z)
        axis.subVectors(position,root)
        const height=axis.length()*(1-smooth(.424,.594,t))*visible
        if(height>.018){
          size.set(.84*scale,height,.84*scale)
          matrix.compose(root,rotation.setFromUnitVectors(up,axis.normalize()),size)
          this.stalks.place(rig,matrix)
        }
      }
      angle.set(.428*(1-grab)+.38*grab*(.47+Math.sin(39*t)),
        a.yaw+.37*hash(a.id,a.foodId)-.157,
        .119+.24*Math.cos(23.8*t)*grab,'YXZ')
      size.set(visible,Math.sqrt(visible),visible).multiplyScalar(scale)
      matrix.compose(position,rotation.setFromEuler(angle),size)
      const batch=crown?this.shoots:this.fronds
      batch.place(rig,matrix)
    }
    this.stalks.end()
    this.shoots.end()
    this.fronds.end()
  }
}
