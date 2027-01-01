import type {World} from '../sim/world.ts'
import {canQueue} from '../sim/actions.ts'
import {canWarnOff,challenger} from '../sim/rescue.ts'
import {canRally,exposedSide} from '../sim/stand.ts'
import {kin} from '../sim/family.ts'
import {mealInReach} from '../sim/feeding.ts'
import {riverDanger,shoalBelow} from '../sim/shore.ts'
import {woundedTrail} from '../sim/tracking.ts'
import {angle,bearing,distance} from '../math.ts'

export type Binding=readonly [string,string]

// Give the hunter a timing cue through the control labels. Check the
// animal's view rather than revealing prey behind trees or off to the side.
function approach(w:World){
  const a=w.playerAnimal
  if(a.kind!=='rex'||w.peaceful||a.grip||a.eating)return
  const s=Math.sin(a.yaw),c=Math.cos(a.yaw)
  let best=13
  let advice:'horns'|'grip'|'bite'|'again'|undefined
  for(const b of w.animals){
    if(b===a||!b.alive||b.air)continue
    const d=distance(a,b)
    if(d>best)continue
    const x=b.x-a.x,z=b.z-a.z
    const ahead=s*x+c*z
    const side=Math.abs(c*x-s*z)
    if(ahead<1||side>b.radius+1.18||w.habitat.blocked(a,a.eye,b,b.eye))continue
    const facing=Math.abs(angle(bearing(b,a)-b.yaw))
    if(b.kind==='trike'&&(b.action==='brace'||b.action==='charge')&&facing<.97){
      advice='horns'
    }else{
      const closing=Math.max(0,a.speed-b.vector.x*s-b.vector.z*c)
      const reach=a.size*5.14+b.radius
      if(ahead>reach+closing*.69||ahead+b.radius<3.65*a.size)continue
      const flank=b.kind!=='anky'&&b.kind!=='stego'&&b.mass>a.mass*.27&&b.mass<a.mass*1.52&&facing>1.04
      const exposed=b.stumbleAt===a.twistedAt&&w.time-a.twistedAt<1.57
      advice=exposed?'again':flank?'grip':'bite'
    }
    best=d
  }
  return advice
}

/** A small set of useful actions in the current body. Never offer an
 * attack in peaceful mode, or food just because it is close to the camera. */
export function actionHint(w:World):Binding {
  const a=w.playerAnimal
  if(a.kind==='para')return a.called>0?['F','Listen']:['B','Rally herd']
  if(a.kind==='ptera'&&!a.air)return ['Space','Take off']
  if(w.peaceful)return ['R','Call']
  if(riverDanger(w,a)){
    if(a.counter)return ['B','Keep holding']
    if(a.queued)return ['B','Queued']
    if(a.action==='slash')return ['B',a.hit?'Hit':'Slashing']
    if(a.cooldown>0&&!canQueue(a))return ['B','Recovering']
    if(a.stamina<.045)return ['X','Slow down']
    return ['B','Hold to counter']
  }
  if(a.catchId>=0)return ['F','Watch']
  if(a.action==='brace'&&a.heldGuard)return ['B',a.kind==='trike'?'Release to charge':'Release to strike']
  if(a.grip)return ['B','Release']
  if(a.queued)return ['B','Queued']
  if(a.recovery>0)return ['B','Recovering']
  if(a.action==='bite'&&a.hit&&a.goal&&a.cooldown<=0)return ['B','Recovering']
  if(a.action==='bite'&&a.hit&&a.cooldown>0)return ['B',a.goal?'Blocked':'Interrupted']
  if(a.action==='bite'&&!a.hit&&a.heldBite)return ['B','Hold to grip']
  if(a.stamina<.045||a.exhausted)return ['X','Slow down']
  switch(a.kind){
    case 'rex':return ['B','Bite']
    case 'trike':return ['B',a.action==='brace'?'Hold to brace':'Brace']
    case 'raptor':return a.swim>.51?['F','Listen']:['B','Pounce']
    case 'brachio':return ['B','Tail swing']
    case 'anky':return ['B','Guard']
    case 'stego':return ['B','Tail strike']
    case 'spino':return ['B',shoalBelow(w,a)?'Catch fish':'Slash']
    case 'ptera':return ['B','Catch fish']
  }
}

export function useHint(w:World):string|undefined {
  const a=w.playerAnimal
  if(!a.canAct||a.air||w.observer)return
  if(w.broods.eggInReach(w,a))return 'Tend nest'
  const meal=mealInReach(w,a)
  if(meal?.kind==='drink')return 'Drink'
  if(meal)return meal.food.type==='crown'?'Strip leaves':'Eat'
}

export function quickControls(w:World,follow:boolean):Binding[] {
  const a=w.playerAnimal
  if(!a.alive)return [['1–9','Choose animal']]
  const move=['WASD','Move'] as const
  const camera=['Mouse','Look'] as const
  const select=['Q','Switch'] as const
  if(w.observer){
    const choices:Binding[]=[['V',follow?'Free flight':'Follow'],select,['O','Return']]
    return follow?[camera,...choices]:[move,['Space','Climb'],['C','Descend'],...choices]
  }
  if(a.kind==='ptera'&&a.air){
    return [move,['Space','Climb'],['C','Descend'],actionHint(w),select]
  }
  if(riverDanger(w,a))return [move,['Shift','Flee'],['F','Watch rex'],actionHint(w),select]
  if(a.kind==='spino'&&!w.peaceful&&a.catchId<0&&shoalBelow(w,a)){
    const offer=a.action==='drink'?'Drinking':useHint(w)
    return [move,['F','Find fish'],offer?['E',offer]:camera,actionHint(w),select]
  }
  const guard=challenger(w,a)
  const bluff:Binding|undefined=guard&&canWarnOff(w,a,guard)?['R','Warn off']:undefined
  if(a.grip){
    const turn=a.grip.turn
    const twist:Binding=turn?[turn>0?'A':'D','Twist']:['AD','Turn']
    const pulling:Binding[]=[['S','Pull back'],twist,['B','Release']]
    if(bluff)pulling.push(bluff)
    return [...pulling,select]
  }
  if(a.action==='brace'&&a.heldGuard&&!a.hit){
    const side=exposedSide(w,a)
    const aim:Binding=side>.27?['A','Face left']:side<-.27?['D','Face right']:['AD',a.kind==='trike'?'Aim horns':'Turn']
    const brace:Binding[]=[aim,['S','Stand down']]
    if(canRally(w,a))brace.push(['R','Rally herd'])
    return [...brace,actionHint(w),select]
  }
  const offer=a.action==='drink'?'Drinking':a.action==='eat'?'Eating':a.action==='tend'?'Tending':useHint(w)
  const hunt=approach(w)
  let action=actionHint(w)
  const trail=!hunt&&!bluff&&a.canAct&&(!offer||offer==='Drink')&&woundedTrail(w,a)
  if(trail&&a.reading?.stain)return [['FW','Follow trail'],['AD','Steer'],camera,action,select]
  if(a.branch&&!offer&&a.canAct){
    const side=angle(bearing(a,a.branch.point)-a.yaw)
    const hint:Binding=Math.abs(side)>.18?[side>0?'A':'D',side>0?'Turn left':'Turn right']:
      a.branch.step<-.01?['S','Step back']:['W','Approach']
    return [hint,['F','Find leaves'],camera,action,select]
  }
  const family=a.kind==='trike'&&!w.peaceful&&a.called<=0&&(a.canAct||a.action==='brace'&&!a.hit)&&
    w.animals.some(b=>kin(a,b)&&(a.calf?b.id===a.parent:b.calf)&&distance(a,b)<35)
  const pace:Binding=trail?['F','Track scent']:
    offer?['E',offer]:a.kind==='brachio'?['F','Find leaves']:family?['R',a.calf?'Call parent':'Call calves']:
      hunt==='horns'?['AD','Circle horns']:['Shift','Sprint']
  if(hunt==='again'&&(a.canAct||canQueue(a))&&!a.queued&&a.stamina>=.045)action=['B','Bite again']
  else if(a.canAct&&action[0]==='B'){
    if(hunt==='grip')action=['B','Hold to grip']
    if(hunt==='bite')action=['B','Bite now']
  }
  return [move,camera,bluff??pace,action,select]
}

const advice={
  rex:'Hold X to stalk. Circle the horns and bite from the side. Hold B through contact, then press S to pull.',
  trike:'Hold B to brace, then release to charge. Press R to call your calf across the river.',
  raptor:'Hold F to listen under the ferns. Face the rustle and press B to pounce. Use E to feed.',
  brachio:'Hold F to find a low branch. Turn toward it and follow the step cue. Hold E to strip the leaves.',
  ptera:'Climb with Space and descend with C. Skim the water and press B as you approach a shoal.',
  anky:'Hold B to tuck under your armor. Release as the attacker passes your tail.',
  para:'Press B to gather the herd. Listen for family members answering from across the valley.',
  stego:'Hold F to look back. Press B when the attacker comes within reach of your tail.',
  spino:'Wade into the shallows. Hold F to search for fish, then press B to dip your snout.'
}

export function guidance(w:World,follow:boolean){
  if(!w.playerAnimal.alive)return 'Choose another animal with 1–9 or wait for the camera to find a survivor.'
  if(w.observer)return follow?'Press O to take control of this animal or V to return to free flight.':
    'Hold Q, center an animal in your view and release to take control.'
  if(w.peaceful)return 'Attacks are off. Press P to restore hunting and defensive strikes.'
  const a=w.playerAnimal
  if(riverDanger(w,a))return 'A rex is close. Hold B to turn and slash as it comes within reach. Run with Shift and W to escape.'
  const side=exposedSide(w,a)
  if(Math.abs(side)>.27)return 'The rex is circling. Hold B and turn '+(side>0?'left with A':'right with D')+' to keep your horns facing it. Release B to charge.'
  if(canRally(w,a))return 'Keep holding B and press R to call for help. Aim with A and D. Release B to charge or step back with S to stand down.'
  if(a.kind==='trike'&&a.calf)return 'Press R to call your parent. Keep the adults between you and the hunter.'
  if(a.kind==='trike'&&a.heldGuard&&a.action==='brace')return 'Turn with A and D. Release B to charge. Step back with S to stand down before you tire.'
  if(a.kind==='anky'&&a.heldGuard&&a.action==='brace')return 'Turn your tail toward the attacker. Release B to strike or step back with S to stand down.'
  const guard=challenger(w,a)
  if(guard&&canWarnOff(w,a,guard))return 'Another adult is lowering its horns. Press R to let go and roar before it charges, or risk a hit and keep attacking.'
  const grip=a.grip
  if(grip?.turn)return 'Hold B and pull back with S. Hold '+(grip.turn>0?'A':'D')+' as you pull to make the shoulder buckle. Turning the other way can break your grip.'
  if(grip)return 'Keep holding B. Back up with S to pull. Release B to let go before you tire.'
  const opportunity=approach(w)
  if(opportunity==='again')return 'The shoulder is exposed. Release B and press it again before the animal regains its footing.'
  if(opportunity==='horns')return 'The lowered horns can stop your bite. Back up with S and circle with A or D to reach the flank.'
  if(woundedTrail(w,a))return 'Hold F and walk with W to follow the drops. Steer to break away. Rain washes the trail out.'
  return advice[w.playerAnimal.kind]
}
