import type {World} from '../sim/world.ts'
import {mealInReach} from '../sim/feeding.ts'
import {shoalBelow} from '../sim/shore.ts'

export type Binding=readonly [string,string]

/** A small set of useful actions in the current body. Never offer an
 * attack in peaceful mode, or food just because it is close to the camera. */
export function actionHint(w:World):Binding {
  const a=w.playerAnimal
  if(a.kind==='para')return a.called>0?['F','Nasłuchuj']:['B','Zwołaj stado']
  if(a.kind==='ptera'&&!a.air)return ['Space','Wystartuj']
  if(w.peaceful)return ['R','Zawołaj']
  if(a.catchId>=0)return ['F','Obserwuj']
  if(a.action==='brace'&&a.heldGuard)return ['B',a.kind==='trike'?'Puść, by szarżować':'Puść, by uderzyć']
  if(a.stamina<.045||a.exhausted)return ['X','Zwolnij']
  switch(a.kind){
    case 'rex':return ['B','Ugryź']
    case 'trike':return ['B',a.action==='brace'?'Przytrzymaj':'Opuść rogi']
    case 'raptor':return a.swim>.51?['F','Nasłuchuj']:['B','Skocz na ofiarę']
    case 'brachio':return ['B','Machnij ogonem']
    case 'anky':return ['B','Osłoń się']
    case 'stego':return ['B','Uderz kolcami']
    case 'spino':return ['B',shoalBelow(w,a)?'Złap rybę':'Uderz łapą']
    case 'ptera':return ['B','Złap rybę']
  }
}

export function useHint(w:World):string|undefined {
  const a=w.playerAnimal
  if(!a.canAct||a.air||w.observer)return
  if(w.broods.eggInReach(w,a))return 'Doglądaj gniazda'
  const meal=mealInReach(w,a)
  if(meal?.kind==='drink')return 'Napij się'
  if(meal)return meal.food.type==='crown'?'Zerwij liście':'Jedz'
}

export function quickControls(w:World,follow:boolean):Binding[] {
  const a=w.playerAnimal
  if(!a.alive)return [['1–9','Wybierz zwierzę']]
  const move=['WASD','Ruch'] as const
  const camera=['Mouse','Kamera'] as const
  const select=['Q','Przejmij'] as const
  if(w.observer){
    const choices:Binding[]=[['V',follow?'Swobodny lot':'Śledź'],select,['O','Wróć']]
    return follow?[camera,...choices]:[move,['Space','W górę'],['C','W dół'],...choices]
  }
  if(a.kind==='ptera'&&a.air){
    return [move,['Space','W górę'],['C','W dół'],actionHint(w),select]
  }
  const offer=a.action==='drink'?'Picie':a.action==='eat'?'Jedzenie':a.action==='tend'?'Opieka':useHint(w)
  const pace:Binding=offer?['E',offer]:['Shift','Bieg']
  return [move,camera,pace,actionHint(w),select]
}

const advice={
  rex:'Podejdź z X. Przyspiesz z Shift i zacznij ugryzienie tuż przed kontaktem.',
  trike:'Przytrzymaj B, by osłonić młode. Puść, by szarżować. Przywołaj młode klawiszem R.',
  raptor:'Nasłuchuj z F i skocz na drobną zdobycz. Podejdź do niej i naciśnij E.',
  brachio:'Ustaw głowę przy gałęzi. Kiedy zobaczysz E, możesz zerwać liście.',
  ptera:'Wznoś się spacją. Zniż lot klawiszem C i naciśnij B tuż przed ławicą ryb.',
  anky:'Przytrzymaj B, aby osłonić się pancerzem. Puść, żeby uderzyć maczugą.',
  para:'Użyj B, aby zebrać stado. Nasłuchuj odpowiedzi krewnych.',
  stego:'Spójrz za siebie z F. Zaczekaj, aż napastnik znajdzie się w zasięgu ogona.',
  spino:'Wejdź na płyciznę. Wypatruj ryb z F i zanurz pysk klawiszem B.'
}

export function guidance(w:World,follow:boolean){
  if(!w.playerAnimal.alive)return 'Wybierz żywe zwierzę cyfrą 1–9 albo poczekaj na najbliższego ocalałego.'
  if(w.observer)return follow?'Kamera śledzi zwierzę. Naciśnij O, aby je przejąć, lub V, aby znów latać swobodnie.':
    'Leć nad doliną. Przytrzymaj Q, wskaż zwierzę w środku kadru i puść, aby je przejąć.'
  if(w.peaceful)return 'Zwierzęta nie atakują. Naciśnij P, by przywrócić polowania i walkę.'
  return advice[w.playerAnimal.kind]
}
