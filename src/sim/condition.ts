import type {World} from './world.ts'
import type {Animal} from './animal.ts'
import {clamp,damp,smooth,TAU} from '../math.ts'
import {fatal} from './actions.ts'
import {gaitTracks,support} from './gait.ts'

/** In free exploration a released animal still looks for its next meal.
 * Changing bodies never refills reserves. */
export function condition(w:World,a:Animal,human:boolean,dt:number){
  const needs=w.survival&&!w.peaceful
  if(!w.peaceful&&(needs||!human)){
    const rate=human?1:.6
    a.hunger=clamp(a.hunger+dt*rate*(.0017+a.exertion*.003))
    a.thirst=clamp(a.thirst+dt*rate*(.0026+a.exertion*.004))
    if(needs&&(a.hunger>=1||a.thirst>=1)){
      a.vitality-=.023*dt*rate
      if(a.vitality<=0){fatal(w,a);return}
    }
  }
  if(w.peaceful)a.wound=Math.max(0,a.wound-dt*.025)
  const fed=human&&!needs||a.hunger<.65&&a.thirst<.69
  if(a.woundAt<w.time-12&&fed) {
    a.vitality=clamp(a.vitality+.003*dt)
    a.wound=Math.max(0,a.wound-dt*.008)
  }
  if(a.wound===0&&a.wounds.length)a.wounds.length=0
  if(a.residue>0)a.residue=Math.max(0,a.residue-dt*(.014+.085*w.weather.rain*(1-.73*a.shelter)+.73*a.swim+(w.peaceful?.17:0)))
  const stress=needs?smooth(.727,1,Math.max(a.hunger,a.thirst)):0
  a.weakness=damp(a.weakness,stress,1.56,dt)
  if(a.stamina<.041)a.exhausted=true
  else if(a.stamina>.206)a.exhausted=false

  // Keep the respiratory phase continuous, even if a sprint ends abruptly
  // or the animal changes hands hours into a session.
  const effort=clamp(Math.max(a.weakness*.82,a.wound*.7,.842*a.exertion+.411*(1-a.stamina)))
  a.pant=damp(a.pant,effort,effort>a.pant?2.16:.34,dt)
  const previous=a.respiration
  const rate=clamp((a.species.voice/59)**.336,.81,1.711)/Math.sqrt(Math.max(.47,a.size))
  a.respiration+=dt*rate*(1.834+a.hue*.17+2.027*a.pant)*(1-.32*a.headDown)
  if(previous<1.261&&a.respiration>=1.261&&!a.air&&!a.fighting&&a.action!=='call'&&!a.eating)
    w.emit(a,'breath',.116+.214*a.pant,a.at(a.species.skull,a.species.eye*.86))
  if(a.respiration>=TAU)a.respiration-=TAU
}

/** The weight leaves the sore side earlier. The contact phase is the same
 * one used in the foot solver and for the sound of the next footfall. */
export function favor(a:Animal){
  if(a.wound<.081||a.air||a.falling)return 0
  const {start,end}=support(gaitTracks(a.kind)[0],a.gait,a.woundSide)
  const t=(a.stride-start+2)%1
  const portion=t<0?(1+t)/(end-start):t/(end-start)
  const load=smooth(.054,.39,portion)*(1-smooth(.598,1,portion))
  return smooth(.081,.612,a.wound)*a.walk*(1-a.swim)*load
}
