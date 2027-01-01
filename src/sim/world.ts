import { angle, clamp, damp, distance, hash, mix, random, smooth, TAU, type XZ } from '../math.ts'
import { ground, riverZ, surface } from '../terrain.ts'
import { condition } from './condition.ts'
import { advanceAction, controls } from './actions.ts'
import { followBite, loadBite, readStrike, releaseBite } from './bite.ts'
import { Animal, neutral, type Aim, type Control, type Signal } from './animal.ts'
import { compatible, findBranch } from './feeding.ts'
import { brain } from './behavior.ts'
import { families } from './family.ts'
import { Habitat } from './habitat.ts'
import { move, finishMotion } from './motion.ts'
import { separate } from './separation.ts'
import type { Kind } from './species.ts'
import { Broods, grow } from './broods.ts'
import { Burrows } from './burrows.ts'
import { Trails } from './trails.ts'
import { listenOnBank, riverDanger } from './shore.ts'
import { Shoals } from './shoals.ts'
import { Seasons, protection } from './seasons.ts'
import { leaveTrace, sighting, spoor } from './tracking.ts'
import { Weather } from './weather.ts'

export const step=1/60
export const defaultSeed=22193

export class World {
  time=0
  ticks=0
  rng:()=>number
  outerRng:()=>number
  animals:Animal[]=[]
  population=new Map<Kind,number>()
  viewpoint?:XZ
  habitat:Habitat
  trails:Trails
  shoals:Shoals
  burrows:Burrows
  broods:Broods
  weather=new Weather()
  seasons=new Seasons()
  player=0
  observer=false
  peaceful=false
  survival=false
  lostAt=-1
  events:Signal[]=[]
  tracks:Signal[]=[]
  erosion=0
  storms=0
  lastSelection:Kind|null=null
  constructor(seed=defaultSeed){
    this.rng=random(seed)
    this.outerRng=random(seed+7109)
    this.habitat=new Habitat(seed)
    this.trails=new Trails(this.habitat)
    this.shoals=new Shoals(this.habitat,seed)
    this.burrows=new Burrows(this.habitat,seed)
    this.weather.update(0,0)
    this.add('rex',-1.6,18.3,Math.PI-.17)
    this.add('trike',0,2,-.18,1,1)
    this.add('trike',4,0,-2.16,.52,1)
    this.add('trike',7,-4,-1.7,1.08,1)
    this.add('trike',-4,-6,-2.7,.93,1)
    this.add('brachio',11.1,-19,1.48,1,4)
    this.add('raptor',-7,14,.82,1,2)
    const flyer=this.add('ptera',4,-9,1.207,1,3)
    flyer.home={x:1,z:4.2}
    flyer.air=true
    flyer.y=8.3
    flyer.speed=9
    this.add('raptor',-11,23,-.83,.88,2)
    this.add('raptor',-12,20,-.63,.65,2)
    this.add('trike',1,-11,2.4,.61,1)
    this.add('brachio',38,-31,2.7,.87,4)
    this.add('brachio',49,-37,-2.2,.56,4)
    // Other groups live in clearings upriver and at the edge of the lagoon.
    for(const [x,z,id] of [[-72,-63,5],[86,69,6],[150,-67,7]]){
      for(let j=0;j<4;j++)this.add('trike',x+(j%2)*6,z+Math.floor(j/2)*10,this.rng()*TAU,j===2?.55:.88+this.rng()*.18,id)
    }
    this.add('rex',112,68,-1.34,.9,8)
    this.add('rex',-114,-77,1.46,1.06,9)
    for (const [x,z] of [[-48,-26],[182,-12],[201,-5],[-170,24]]) {
      const bird=this.add('ptera',x,z,.52+this.rng(),.84+this.rng()*.14,3)
      bird.air=true
      bird.y=Math.max(ground(x,z)+13,7.23)
      bird.speed=8
    }
    for (const x of [-89,32,115]) {
      const z=riverZ(x)+19
      this.add('raptor',x,z,2.2,.94,2)
      this.add('raptor',x+2,z+2,2.26,.66,2)
    }
    // Clearings along the southern bank. Two stalkers approach resting
    // grazers. There is room for a sidestep or a counterattack.
    const club=this.add('anky',35.42,52.21,3.63,1,10)
    const plates=this.add('stego',-49.28,31.95,2.69,1,11)
    for(const grazer of [club,plates]){
      grazer.hunger=.327
      grazer.behavior='rest'
      grazer.decisionAt=7.8
      const rear=grazer.at(-15)
      const hunter=this.add('rex',rear.x,rear.z,grazer.yaw,.95,grazer.herd+2)
      hunter.caution=grazer===club?1.87:4.71
    }
    this.add('anky',-148,56,1.97,.944,14)
    this.add('stego',-94.2,51.76,2.56,.91,15)
    // A family split by the western channel. The adults recognise the
    // carrying call of a distant herd member even across the water.
    const lead=this.add('para',-62.54,-7.21,3.61,1,16)
    lead.hunger=.271
    lead.decisionAt=13
    lead.behavior='rest'
    for(const [x,z,yaw,size] of [
      [-68,-42,2.24,.836],[-77,-46,.68,1.08],[-81,-40.5,1.03,.557],
      [-87,-43,1.81,.94],[-102,-32,.63,.88]
    ])this.add('para',x,z,yaw,size,16)
    const shallows=this.add('spino',67.44,30.16,2.583,1,17)
    shallows.hunger=.423
    const tide=this.add('spino',188.71,-14.16,2.079,.91,18)
    tide.hunger=.588
    this.animals[5].hunger=.48
    families(this)
    this.broods=new Broods(this)
    for(const a of this.animals)this.population.set(a.kind,1+(this.population.get(a.kind)??0))
  }
  add(kind:Kind,x:number,z:number,yaw:number,size=1,herd=0,newborn=false) {
    const a=new Animal(this.animals.length,kind,x,z,yaw,size,herd)
    if(a.id>=11&&!newborn){
      for(let n=0;n<75;n++){
        const ok=!this.habitat.solid.near(a.x,a.z,a.radius+3.8,ob=>distance(ob,a)<ob.r+a.radius+.2)
        if(ok&&(kind==='ptera'||kind==='spino'||ground(a.x,a.z)>.1))break
        const phase=(herd>=10?this.outerRng():this.rng())*TAU
        a.x=x+Math.sin(phase)*(n+1)*.52
        a.z=z+Math.cos(phase)*(n+1)*.52
      }
      a.y=ground(a.x,a.z)
      a.prevX=a.x;a.prevY=a.y;a.prevZ=a.z
      a.home={x:a.x,z:a.z}
      a.hunger=.29+.21*hash(a.id,111)
      a.thirst=.2+.33*hash(a.id,271)
    }
    // The first rendered pose already stands in the river. Resolve its
    // waterline before the first tick, including for the herd at the ford.
    a.waterLine=surface(a.x,a.z,this.time,this.weather.flood)
    if(kind==='spino'){
      const draft=a.species.wade*a.size
      a.swim=clamp((a.waterLine-a.y-.84*draft)/(.17*draft))
      a.y=a.prevY=Math.max(a.y,a.waterLine-draft)
    }
    if(kind!=='ptera')a.wet=clamp((a.waterLine-a.y)/(a.species.chest*a.size))
    a.stride=hash(a.id,530)
    this.animals.push(a)
    return a
  }
  get playerAnimal(){ return this.animals[this.player] }
  emit(a:Animal,type:Signal['type'],strength:number,at:Aim=a){
    const event:Signal={time:this.time,source:a.id,type,strength,x:at.x,y:at.y,z:at.z}
    this.events.push(event)
    return event
  }
  consume(){
    const events=this.events
    this.events=[]
    return events
  }
  release(){
    const a=this.playerAnimal
    a.queued=false
    a.heldGuard=false
    a.counter=false
    a.stopTracking()
    releaseBite(a)
    if(a.alive){
      // Keep the dominant animal in front of a released hunting animal in
      // its sensory memory. A turn away or a hidden target breaks that link.
      if(a.species.diet==='meat'){
        let near=22
        for(const candidate of this.animals){
          if(!candidate.alive||candidate.kind===a.kind||candidate.mass>a.mass*1.41||candidate.air)continue
          const d=distance(candidate,a)
          if(d>near||Math.abs(angle(Math.atan2(candidate.x-a.x,candidate.z-a.z)-a.yaw))>.49)continue
          if(this.habitat.blocked(a,a.eye,candidate,candidate.eye))continue
          near=d
          a.interest=candidate.id
          a.memory={x:candidate.x,z:candidate.z}
          a.seenAt=this.time
        }
      }
      // A quiet predator studies its target before committing. A release
      // in a rush preserves the current pursuit, including its momentum.
      if(a.kind==='rex'&&!a.fighting&&a.motion<.28&&a.noise<.16&&a.exposed<=0){
        a.caution=Math.max(a.caution,this.time+4.42+1.271*a.hue)
      }
      a.lastControlled=this.time
      a.backing=-5
      a.nextTurn=0
      a.thinkAt=0
      a.decisionAt=0
      a.glance=a.yaw
      if(!a.air)a.home={x:a.x,z:a.z}
      if(a.air)a.intentHeight=a.y
    }
  }
  possess(id:number) {
    const to=this.animals[id]
    if(!to?.alive)return false
    if(!this.observer&&this.player!==id)this.release()
    this.player=id
    to.pack=undefined
    to.rescue=null
    to.stand=undefined
    to.repelled=undefined
    to.flanking=undefined
    to.retreat=undefined
    if(this.time-to.displayAt<.834){
      to.unplantAt=this.time
      to.displayAt=-1e4
    }
    this.observer=false
    this.lostAt=-1
    this.lastSelection=null
    return true
  }
  select(kind:Kind){
    const from=this.playerAnimal
    const available=this.animals.filter(a=>a.alive&&a.kind===kind)
    if(!available.length)return false
    let to:Animal
    if(from.kind===kind&&this.lastSelection===kind) {
      to=available[(available.indexOf(from)+1)%available.length]
    }else{
      const origin=this.observer&&this.viewpoint?this.viewpoint:from
      to=available.reduce((best,a)=>distance(a,origin)<distance(best,origin)?a:best)
    }
    this.possess(to.id)
    this.lastSelection=kind
    return true
  }
  observe(){
    if(!this.observer){
      this.release()
      this.lastSelection=null
      this.observer=true
    }else if(!this.possess(this.player)){
      const survivor=this.animals.find(b=>b.alive)
      if(survivor)this.possess(survivor.id)
    }
  }
  peace(){
    this.peaceful=!this.peaceful
    if(this.peaceful){
      for(const a of this.animals) {
        a.queued=false
        a.pack=undefined
        a.counter=false
        a.alert=0
        a.alarmAt=-100
        a.warning=null
        a.rescue=null
        a.stand=undefined
        a.ralliedAt=-1e4
        a.repelled=undefined
        a.flanking=undefined
        a.retreat=undefined
        a.stopTracking()
        a.heldOffUntil=-1e4
        a.displayAt=-1e4
        a.interest=-1
        a.seenAt=-1e4
        a.thinkAt=0
        if(a.action==='eat'&&this.habitat.food[a.foodId]?.type==='egg')a.do('none',0)
        if(a.action==='pounce')a.harmless=true
        else if(a.fighting||a.action==='brace'||a.action==='fish')a.do('none',0)
      }
    }
  }
  closestScent(a:Animal) {
    let choice:Aim|null=null
    let score=Infinity
    const consider=(p:Aim,bonus=1)=>{
      const d=distance(a,p)
      const intoWind=((a.x-p.x)*this.weather.windX+(a.z-p.z)*this.weather.windZ)/Math.max(d,.01)
      const s=d*bonus/(.82+.37*intoWind)
      if(s<score){choice=p;score=s}
    }
    if(a.thirst>.73)consider({x:a.x,z:riverZ(a.x),y:0},.2)
    this.habitat.forage.near(a.x,a.z,53,f=>{if(compatible(a,f)&&!(this.peaceful&&f.type==='egg'))consider(f,.57)})
    if(a.kind==='raptor'){
      const small=this.burrows.search(this,a,21)
      if(small)consider(small,.52)
    }else if(a.kind==='rex'){
      for(const b of this.animals){
        if(!b.alive||b.kind!=='trike')continue
        const d=distance(a,b)
        const wind=((a.x-b.x)*this.weather.windX+(a.z-b.z)*this.weather.windZ)/Math.max(d,.01)
        if(d>Math.max(4.5,12+wind*14)*(1-.61*this.weather.rain))continue
        consider({x:b.x,y:b.y,z:b.z})
      }
    }else if(a.kind==='para'){
      for(const b of this.animals)if(b.alive&&b.herd===a.herd&&b!==a)consider(b,.067)
    }else if(a.kind==='trike'){
      for(const b of this.animals)if(b.alive&&b.herd===a.herd&&b.calf&&b!==a)consider(b)
    }
    return choice
  }
  tick(c:Control=neutral(),dt=step){
    this.time+=dt
    this.ticks++
    this.weather.update(this.time,dt)
    if(this.weather.thunderAt>0&&this.time>=this.weather.thunderAt){
      this.weather.thunderAt=0
      this.storms++
      this.weather.thunder=1
      this.emit(this.playerAnimal,'thunder',1,{x:this.weather.boltX,y:68,z:this.weather.boltZ})
    }
    const before=this.events.length
    this.shoals.update(this,dt)
    this.burrows.update(this,dt)
    for(const a of this.animals) {
      a.age+=dt
      a.waterLine=surface(a.x,a.z,this.time,this.weather.flood)
      if(this.weather.rain>.01&&this.ticks%30===a.id%30)
        a.shelter=protection(this,{x:a.x,y:a.eye,z:a.z})
      else if(this.weather.rain<=.01)a.shelter=0
      a.rain=damp(a.rain,this.weather.wet*(1-.63*a.shelter),.436,dt)
      a.wet=damp(a.wet,clamp((a.waterLine-a.y)/(a.species.chest*a.size)),a.waterLine>a.y?3:.027,dt)
      a.cooldown=Math.max(0,a.cooldown-dt)
      if(a.action==='none'&&a.cooldown>.13)a.recovery=Math.max(a.recovery,a.cooldown)
      if(a.cooldown===0)a.recovery=0
      a.called=Math.max(0,a.called-dt)
      a.exposed=Math.max(0,a.exposed-dt)
      a.collision=Math.max(0,a.collision-dt)
      a.alert=Math.max(0,a.alert-dt*.17)
      a.pain=damp(a.pain,0,3.8,dt)
      if(!a.alive){
        a.elapsed+=dt
        a.scavenged=damp(a.scavenged,a.eaten,1.24,dt)
        const floor=ground(a.x,a.z)
        const dropping=a.y>Math.max(a.waterLine,floor)+.01
        if(a.y>floor){
          a.vertical-=9.81*dt
          a.y=Math.max(floor,a.y+a.vertical*dt)
          if(a.y===floor)a.vertical=0
          const rib=this.habitat.food[a.carcass]
          if(rib)rib.y=a.y+a.radius*.89
        }
        if(!a.landed)this.collapse(a,floor,dropping)
        if(a.elapsed>156&&distance(this.playerAnimal,a)>89&&(!this.viewpoint||distance(this.viewpoint,a)>89))a.retired=true
        continue
      }
      if(a.bornAt>=0)grow(a,this.time)
      const human=a.id===this.player&&!this.observer
      if(a.kind==='spino'&&!this.peaceful&&(this.ticks+a.id)%5===0)listenOnBank(this,a)
      const input=human?c:brain(this,a,dt)
      if(human)controls(this,a,c,dt)
      condition(this,a,human,dt)
      if(!a.alive)continue
      a.focus=damp(a.focus,input.focus?1:0,6.6,dt)
      const bank=riverDanger(this,a)
      if(bank){
        a.scentTarget=null
      }else if(human&&a.kind==='brachio'&&input.focus){
        if(!a.scentTarget||this.ticks%6===0||a.branch&&this.habitat.food[a.branch.id].amount<1){
          a.branch=findBranch(this,a)
          a.scentTarget=a.branch?.point??this.closestScent(a)
        }
      }else if(input.focus&&(!a.scentTarget||this.ticks%14===0)){
        const found=sighting(this,a)
        if(found&&a.followed)a.followed.at=this.time
        a.reading=found?undefined:spoor(this,a)
        if(a.reading?.stain&&a.kind==='rex')a.followed={id:a.reading.source,at:this.time}
        a.scentTarget=found?found.at(.24*found.species.skull,found.species.chest):
          a.reading?.stain??a.reading??this.closestScent(a)
      }
      if(!input.focus)a.stopTracking()
      advanceAction(this,a,dt)
      if(!a.alive)continue
      move(this,a,input,dt)
      const azimuth=bank?Math.atan2(a.memory.x-a.x,a.memory.z-a.z):a.scentTarget?Math.atan2(a.scentTarget.x-a.x,a.scentTarget.z-a.z):
        a.kind==='rex'&&a.behavior==='circle'?Math.atan2(a.memory.x-a.x,a.memory.z-a.z):
        a.id===1&&a.crossing&&a.behavior==='watch'&&this.animals[2]?.alive?Math.atan2(this.animals[2].x-a.x,this.animals[2].z-a.z):a.glance
      a.look=damp(a.look,human&&!input.focus&&!bank?0:clamp(angle(azimuth-a.yaw),-.74,.74),3.35,dt)
      if(a.kind==='rex'){
        // Track the crossing with eyes and neck only. The player's
        // movement and the eventual bite angle come from the controls.
        const watching=a.canAct&&a.stamina>=.045&&a.speed>.7&&!bank&&!input.orbit&&
          (human||a.behavior==='pursue')?readStrike(this,a):undefined
        const mark=watching?.weight??0
        a.watchPrey=damp(a.watchPrey,mark,mark>a.watchPrey?6.86:5.74,dt)
        a.watchPitch=damp(a.watchPitch,mark*(watching?.lower??0),5.87,dt)
        if(watching&&!input.focus)a.look=damp(a.look,watching.look*mark,9.81,dt)
      }
      a.posture=damp(a.posture,input.creep?1:0,4.65,dt)
      const quiet=!human&&!a.air&&a.action==='none'&&a.drive===0&&a.alert<.14
      const rest=quiet&&(a.behavior==='shelter'||a.behavior==='rest')
      const drowse=rest?(.581+.312*(1-this.weather.light)+.109*Math.sin(a.hue*9+this.time*.735)):0
      a.headDown=damp(a.headDown,drowse,rest?.79:3.74,dt)
    }
    for(const a of this.animals)if(a.grip)loadBite(this,a,dt)
    separate(this.animals,dt)
    for(const a of this.animals)if(a.alive)finishMotion(this,a,dt)
    for(const a of this.animals)if(a.biteContact)followBite(this,a)
    this.broods.update(this,dt)
    this.advanceLife(dt)
    this.erosion+=dt*(1+this.weather.rain*7.7)
    for(let i=before;i<this.events.length;i++){
      const e=this.events[i]
      if(e.type==='step'&&e.material!=='water'&&e.material!=='wood'){
        e.printedAt=this.erosion
        leaveTrace(this,e)
        this.tracks.push(e)
      }
    }
    if(this.tracks.length>7600)this.tracks.splice(0,this.tracks.length-7600)
    if(this.ticks%60===0)this.tracks=this.tracks.filter(t=>this.erosion-(t.printedAt??0)<108)
    if(this.events.length>520)this.events.splice(0,this.events.length-520)
    if(!this.playerAnimal.alive) {
      if(this.lostAt<0)this.lostAt=this.time
      if(this.time-this.lostAt>2.12){
        const closest=this.nearestSurvivor(this.playerAnimal)
        if(closest) {
          this.player=closest.id
          this.observer=true
          this.lostAt=-1
        }
      }
    }
  }
  // The rib cage has its highest downward velocity around 55% of the
  // authored clip. Water meets the hide earlier than exposed ground.
  private collapse(a:Animal,floor:number,dropping:boolean){
    const depth=a.waterLine-floor
    if(a.y>Math.max(a.waterLine,floor)+.01)return
    const contact=.603-.096*smooth(0,.611,depth/(a.species.chest*a.size))
    if(!dropping&&a.progress<contact)return
    a.landed=true
    const power=clamp(1.43*(a.mass/4200)**.346,.163,2.52)
    const p=a.at(a.species.radius*.35,0,-.168*a.species.radius)
    p.y=ground(p.x,p.z)
    const e=this.emit(a,'collapse',power,p)
    e.material=surface(p.x,p.z,this.time,this.weather.flood)>p.y+.01?'water':p.y<1.28?'mud':p.y>8?'stone':'leaf'
    e.length=2.13*a.radius
    e.yaw=a.yaw
  }
  nearestSurvivor(from:Aim) {
    let survivor:Animal|undefined,near=Infinity
    for(const b of this.animals)if(b.alive){
      const d=Math.hypot(b.x-from.x,b.z-from.z,b.y-from.y+.47*b.species.chest*b.size)
      if(d<near){near=d;survivor=b}
    }
    return survivor
  }
  advanceLife(dt:number){
    const every=this.ticks%20
    const foods=this.habitat.food
    for(let i=every;i<foods.length;i+=20){
      const f=foods[i]
      const age=this.time-f.lastBite
      if(f.type==='crown'&&f.y!==f.homeY&&!this.animals.some(a=>a.alive&&a.eating&&a.foodId===f.id)){
        f.x=f.homeX
        f.y=f.homeY
        f.z=f.homeZ
      }
      if(f.type==='fish'||f.type==='egg'){
        continue
      }else if(f.type==='carrion'){
        const source=this.animals[f.source]
        if(source&&this.time-source.deadSince>129){
          f.amount=0
          source.eaten=1
        }
      }else if(f.amount<f.initial&&age>45) f.amount=Math.min(f.initial,f.amount+.06*dt*20)
    }
    if(this.ticks%600===0){
      // Base carrying capacity on the founding population. A record of a
      // death remains addressable, but does not raise future demand.
      for(const [kind,founders] of this.population){
        const all=this.animals.filter(a=>a.kind===kind)
        if(!all.length)continue
        const n=all.reduce((count,b)=>count+Number(b.alive),0)
        if(n>=Math.ceil(founders*.62))continue
        const gone=all.find(a=>!a.alive&&!a.replaced&&this.time-a.deadSince>(n?156:11))
        if(!gone)continue
        const eye=this.viewpoint??this.playerAnimal
        const x=eye.x<0?174:-147
        const z=riverZ(x)+(this.rng()<.5?1:-1)*mix(24,56,this.rng())
        const arrival=this.add(kind,x,z,this.rng()*TAU,.883+.183*this.rng(),gone.herd)
        gone.replaced=true
        if(arrival.kind==='ptera'){
          arrival.air=true
          arrival.y+=12
          arrival.speed=9
        }
      }
    }
  }
}
