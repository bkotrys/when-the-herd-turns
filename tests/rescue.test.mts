import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {World} from '../src/sim/world.ts'
import {neutral,type Signal} from '../src/sim/animal.ts'
import {distance} from '../src/math.ts'
import {ground} from '../src/terrain.ts'
import {challenger,distress,intervene} from '../src/sim/rescue.ts'
import {guidance,quickControls} from '../src/controls/hints.ts'
import {make} from '../tools/gait.mjs'

function ford(){
  const w=new World()
  const [rex,,,guard,victim]=w.animals
  const heading=rex.yaw+.00315*74
  const events:Signal[]=[]
  const advance=(until:number,shout=-1)=>{
    while(w.ticks<until){
      const i=w.ticks
      w.tick({...neutral(),thrust:i<237?1:i<352?-1:0,run:i<237,azimuth:i<237?heading:undefined,
        pressed:i===189,primary:i>=189&&i<370,release:i===370,call:i===shout})
      events.push(...w.consume())
    }
  }
  const cue=()=>quickControls(w,false).some(([key,label])=>key==='R'&&label==='Warn off')
  return {w,rex,guard,victim,events,advance,cue}
}

test('one adult hears the cry, turns, displays, stamps and then strikes only the hunter',()=>{
  const {w,rex,guard,victim,events,advance,cue}=ford()
  advance(235)
  assert.equal(w.animals.filter(a=>a.rescue).length,1)
  assert.equal(guard.rescue!.ally,victim.id)
  assert.ok(guard.rescue!.heardAt>w.time)
  assert.equal(challenger(w,rex),undefined)
  assert.equal(cue(),false)
  const injured=victim.vitality
  advance(273)
  assert.equal(challenger(w,rex),guard)
  assert.equal(cue(),true)
  assert.ok(quickControls(w,false).some(([key,label])=>key==='B'&&label==='Release'))
  assert.match(guidance(w,false),/before it charges/)
  assert.equal(rex.vitality,1)
  advance(328)
  assert.equal(guard.action,'charge')
  assert.equal(cue(),false)
  advance(485)
  const alarm=events.filter(e=>e.type==='alarm'&&e.attacker===rex.id)
  const stamp=events.filter(e=>e.type==='step'&&e.source===guard.id&&e.foot===2&&e.strength>1.16)
  const charge=events.filter(e=>e.type==='lunge'&&e.source===guard.id)
  const impact=events.filter(e=>e.type==='hit'&&e.attacker===guard.id)
  assert.deepEqual([alarm.length,charge.length,impact.length],[1,1,1])
  assert.equal(impact[0].source,rex.id)
  assert.equal(impact[0].injury,'horn')
  assert.ok(stamp.some(e=>e.time>alarm[0].time&&e.time<charge[0].time&&e.material==='water'))
  assert.ok(charge[0].time-alarm[0].time>=1)
  assert.ok(impact[0].time-charge[0].time>.48)
  assert.ok(rex.vitality<.85)
  assert.equal(victim.vitality,injured)
  assert.equal(guard.rescue,null)
})

test('an early roar costs the hold and breath, a late one cannot cancel the charge',()=>{
  for(const time of [259,285,311,325]){
    const {w,rex,guard,events,advance,cue}=ford()
    advance(time)
    const breath=rex.stamina,d=distance(rex,guard)
    assert.equal(cue(),time<319)
    advance(time+1,time)
    if(time<319){
      assert.equal(rex.grip,null)
      assert.ok(rex.stamina<breath-.1)
      assert.equal(rex.action,'call')
      assert.equal(cue(),false)
      assert.equal(challenger(w,rex),guard)
    }
    advance(475)
    if(time>319){
      assert.ok(rex.vitality<.85)
    }else{
      assert.equal(rex.vitality,1)
      assert.equal(guard.rescue,null)
      assert.ok(distance(rex,guard)>d+1.64)
      assert.equal(events.filter(e=>e.source===rex.id&&e.type==='call').length,1)
      assert.equal(events.filter(e=>e.source===guard.id&&e.type==='lunge').length,0)
    }
  }
})

test('the guard gives way to a human counter and clears old orders on takeover or peace',()=>{
  for(const mode of ['stand','take','peace']){
    const {w,rex,victim,guard,advance}=ford()
    advance(288)
    assert.equal(guard.rescue!.danger,rex.id)
    if(mode==='peace')w.peace()
    else if(mode==='take')w.possess(guard.id)
    else w.possess(victim.id)
    const log:Signal[]=[]
    for(let i=288;i<465;i++){
      const fight=mode==='stand'
      w.tick({...neutral(),steer:fight&&i<336?-1:0,pressed:fight&&i===294,
        primary:fight&&i>=294&&i<359,release:fight&&i===359})
      log.push(...w.consume())
    }
    assert.equal(guard.rescue,null)
    assert.equal(log.some(e=>e.type==='hit'&&e.attacker===guard.id),false)
    if(mode==='stand')assert.ok(log.some(e=>e.type==='hit'&&e.attacker===victim.id))
    else assert.equal(rex.vitality,1)
  }
})

test('the cry conveys a place, never sight through cover or an order to charge a hidden hunter',()=>{
  const {w,rex,victim,guard,advance}=ford()
  advance(236)
  const here={x:guard.rescue!.x,z:guard.rescue!.z}
  distress(w,victim,rex)
  assert.equal(w.animals.filter(a=>a.rescue).length,1)
  w.time=guard.rescue!.heardAt+.156
  assert.equal(intervene(w,guard,rex,false),'wait')
  assert.deepEqual(guard.intent,here)
  assert.equal(challenger(w,rex),undefined)
  w.time+=1.38
  intervene(w,guard,rex,false)
  assert.equal(guard.rescue,null)
  assert.equal(guard.action==='charge',false)
})

test('the displayed forefoot lands with the splash and a real horn reaches the rib on impact',async()=>{
  const {w,rex,guard,events,advance}=ford()
  const [hunter,shield]=await Promise.all([make('rex',rex),make('trike',guard)])
  const head=shield.meshes.get('Head_1')!
  const leg=shield.feet.legs[2]
  const point=new Vector3()
  let crest=0,base=0,lift=0,stamp=false,gap=Infinity
  const tip=(i:number)=>head.localToWorld(head.getVertexPosition(i,new Vector3()))
  advance(222)
  for(let i=223;i<=391;i++){
    events.length=0
    advance(i)
    hunter.update(w.time)
    shield.update(w.time)
    const horns=[tip(589),tip(5268)]
    const y=horns[0].y*.5+horns[1].y*.5
    if(i===247)base=y
    if(i<260)continue
    const pad=leg.foot.getWorldPosition(point)
    const rise=pad.y-leg.sole-ground(pad.x,pad.z)
    if(i<289){crest=Math.max(crest,y);lift=Math.max(lift,rise)}
    const step=events.find(e=>e.type==='step'&&e.foot===2&&e.source===guard.id&&e.strength>1.16&&i<310)
    if(step){
      assert.ok(Math.abs(rise)<.04&&distance(pad,step)<.29)
      stamp=true
    }
    if(!events.some(e=>e.type==='hit'&&e.attacker===guard.id))continue
    const torso=hunter.meshes.get('Body')!
    for(let j=0;j<torso.geometry.attributes.position.count;j++){
      torso.localToWorld(torso.getVertexPosition(j,point))
      for(const h of horns)gap=Math.min(gap,h.distanceTo(point))
    }
  }
  assert.ok(stamp&&lift>.25&&crest>base+.9)
  assert.ok(gap<.12)
  shield.dispose()
  hunter.dispose()
})

test('the wounded adult can yield the front and get back to its calf',()=>{
  const {w,rex,guard,victim,advance}=ford()
  advance(468)
  const calf=w.animals.find(b=>b.calf&&b.parent===victim.id)!
  const gap=distance(calf,victim)
  assert.ok(victim.retreat?.covered)
  assert.ok(guard.action==='brace'||guard.action==='charge')
  assert.ok(victim.speed<0&&gap>11)
  const injury=victim.vitality
  advance(872)
  assert.ok(distance(victim,rex)>21)
  assert.ok(distance(calf,victim)<gap*.46)
  assert.equal(victim.vitality,injury)
  assert.ok(w.tracks.filter(t=>t.source===victim.id&&t.time>8).length>5)
})

test('an uncovered adult backs out facing its attacker and can stop a renewed rush',()=>{
  const {w,rex,victim,advance}=ford()
  advance(617,285)
  assert.equal(victim.retreat?.covered,false)
  assert.ok(victim.speed<0&&distance(victim,rex)>7)
  const held=rex.vitality
  for(let i=0;i<101;i++)w.tick({...neutral(),thrust:1,run:true})
  assert.equal(victim.retreat,undefined)
  assert.ok(rex.vitality<held)
  assert.ok(w.events.some(e=>e.source===rex.id&&e.type==='hit'&&e.attacker===victim.id))
})

test('taking the retreating animal or entering peaceful mode cancels its escape order',()=>{
  for(const mode of ['peace','take']){
    const {w,victim,advance}=ford()
    advance(610)
    assert.ok(victim.retreat)
    if(mode==='peace')w.peace()
    else w.possess(victim.id)
    assert.equal(victim.retreat,undefined)
    advance(756)
    assert.equal(victim.retreat,undefined)
    if(mode==='take')assert.ok(Math.abs(victim.speed)<.04)
  }
})
