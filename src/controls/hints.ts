import type {World} from '../sim/world.ts'
import {mealInReach} from '../sim/feeding.ts'
import {shoalBelow} from '../sim/shore.ts'

export type Binding=readonly [string,string]

/** A small set of useful actions in the current body. Never offer an
 * attack in peaceful mode, or food just because it is close to the camera. */
export function actionHint(w:World):Binding {
  const a=w.playerAnimal
  if(a.kind==='para')return a.called>0?['F','Listen']:['B','Rally herd']
  if(a.kind==='ptera'&&!a.air)return ['Space','Take off']
  if(w.peaceful)return ['R','Call']
  if(a.catchId>=0)return ['F','Watch']
  if(a.action==='brace'&&a.heldGuard)return ['B',a.kind==='trike'?'Release to charge':'Release to strike']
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
  const offer=a.action==='drink'?'Drinking':a.action==='eat'?'Eating':a.action==='tend'?'Tending':useHint(w)
  const pace:Binding=offer?['E',offer]:['Shift','Sprint']
  return [move,camera,pace,actionHint(w),select]
}

const advice={
  rex:'Hold X to stalk the herd. Sprint with Shift and bite just before your jaws reach the flank.',
  trike:'Hold B to brace, then release to charge. Press R to call your calf across the river.',
  raptor:'Hold F to listen under the ferns. Face the rustle and press B to pounce. Use E to feed.',
  brachio:'Face a low branch. When you see E, hold it to strip the leaves.',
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
  return advice[w.playerAnimal.kind]
}
