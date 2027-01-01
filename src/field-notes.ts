import type { Game } from './game.ts'
import type { Signal } from './sim/animal.ts'

/** Opt-in read-only local snapshots for browser checks on the shipping
 * bundle. No test clock, mutation commands, storage or network traffic. */
export function fieldNotes(game:Game){
  const events:Signal[]=[]
  const {world:w,lens,renderer:r}=game
  // A local capture may request a copy of the game mix after a user
  // gesture. This does not open a microphone or record by itself.
  Object.defineProperty(window,'valleyMix',{get:()=>game.sound.output?.stream})
  Object.defineProperty(window,'valleyTick',{get:()=>w.ticks})
  Object.defineProperty(window,'valleySnapshot',{value:()=>{
    const p=w.playerAnimal
    const f=w.habitat.food[p.foodId]
    const mouth=p.at(p.species.feedReach)
    const nearby=w.habitat.food.filter(v=>Math.hypot(v.x-mouth.x,v.z-mouth.z)<2)
      .map(v=>({id:v.id,type:v.type,amount:v.amount}))
    const print=w.tracks.find(t=>t.source===0)
    const target=game.terrain.frame.dry
    const {triangles,calls}=r.info.render
    const {textures,geometries}=r.info.memory
    return {
      ticks:w.ticks,subject:p.id,control:w.observer||!p.alive?null:p.id,
      survival:w.survival,peace:w.peaceful,observer:w.observer,eyes:lens.first,follow:lens.follow,
      target:lens.target(w)?.id,transition:lens.transition,reduced:lens.reduced,
      paused:game.paused,muted:game.muted,locked:game.input.locked,
      held:[...game.input.held],pending:[...game.input.pending],yaw:lens.yaw,
      lockFailed:game.input.lockFailed,audio:game.sound.state,
      nearby,print:print?[print.time,print.x,print.z]:null,
      trace:p.reading?{source:p.reading.source,time:p.reading.time,stain:!!p.reading.stain}:null,
      camera:lens.camera.position.toArray(),forward:lens.camera.getWorldDirection(lens.camera.position.clone()).toArray(),
      food:f?{id:f.id,type:f.type,source:f.source,amount:f.amount}:null,
      animals:w.animals.map(a=>({
        id:a.id,kind:a.kind,parent:a.parent,herd:a.herd,alive:a.alive,behavior:a.behavior,
        x:a.x,y:a.y,z:a.z,yaw:a.yaw,speed:a.speed,air:a.air,swim:a.swim,action:a.action,
        hit:a.hit,interest:a.interest,alert:a.alert,health:a.vitality,wound:a.wound,scars:a.wounds.length,bank:a.bank,
        hunger:a.hunger,thirst:a.thirst,stamina:a.stamina,eaten:a.eaten,portions:a.portions.length,contacts:a.contacted,
        meal:a.catchId,attack:a.fighting,travel:a.travel,gripping:a.grip?a.biteTarget:null,
        pull:a.grip?.pull??0,torque:a.grip?.torque??0,stumbleAt:a.stumbleAt,landed:a.landed,
        cooldown:a.cooldown,queued:a.queued
      })),
      events:events.map(e=>({...e})),tracks:w.tracks.length,
      impressions:w.tracks.slice(-80).map(t=>[t.source,t.time,t.x,t.z]),
      rain:w.weather.rain,storm:w.weather.storm,thunder:w.storms,
      render:{width:target.width,height:target.height,level:game.budget.level,triangles,calls,textures,geometries}
    }
  }})
  return (batch:Signal[])=>{
    for(const e of batch)if(e.type!=='step'&&e.type!=='breath'&&e.type!=='rise')events.push(e)
    if(events.length>128)events.splice(0,events.length-128)
  }
}
