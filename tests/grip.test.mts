import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {World} from '../src/sim/world.ts'
import {neutral} from '../src/sim/animal.ts'
import {distance} from '../src/math.ts'
import {actionHint,guidance,quickControls} from '../src/controls/hints.ts'
import {make} from '../tools/gait.mjs'

// A real approach to the upstream adult, with no repositioning or state edits.
function route(start=190,turn=-74){
  const w=new World()
  const rex=w.playerAnimal,b=w.animals[4]
  const azimuth=rex.yaw-turn*.00315
  const advance=(i:number,hold=true,back=true)=>{
    const pull=i>=start+48&&back
    w.tick({...neutral(),thrust:pull?-1:1,azimuth:pull?undefined:azimuth,run:!pull,
      pressed:i===start,primary:hold&&i>=start})
  }
  return {w,rex,b,advance}
}

test('holding a flank bite and backing up moves the prey, costs stamina and deals damage once',()=>{
  const {w,rex,b,advance}=route()
  for(let i=0;i<238;i++)advance(i)
  assert.ok(rex.grip)
  assert.equal(rex.biteTarget,b.id)
  assert.equal(rex.biteContact,b.wounds[0])
  const transfer=rex.residue
  assert.ok(transfer>.46&&transfer<=1)
  assert.match(guidance(w,false),/pull/)
  assert.ok(quickControls(w,false).some(([k])=>k==='S'))
  const from=b.at(0),health=b.vitality,stamina=rex.stamina
  for(let i=238;i<293;i++)advance(i)
  assert.ok(rex.grip&&rex.grip.pull>.95)
  assert.ok(distance(from,b)>.36)
  assert.ok(rex.stamina<stamina-.16)
  assert.ok(rex.speed<-.95)
  assert.ok(Math.hypot(b.strainX,b.strainZ)>.32)
  w.tick({...neutral(),release:true})
  assert.equal(rex.grip,null)
  for(let i=0;i<95;i++)w.tick()
  assert.equal(w.events.filter(e=>e.source===b.id&&e.type==='hit').length,1)
  assert.equal(b.vitality,health)
  assert.ok(rex.residue>0&&rex.residue<transfer)
  assert.ok(rex.canAct)
})

test('guarded horns, a missed approach and a quick tap cannot turn into a grip',()=>{
  for(const [start,turn] of [[108,0],[179,-74],[190,-74]]){
    const {w,rex,b,advance}=route(start,turn)
    for(let i=0;i<start+90;i++){
      advance(i,start!==190,false)
      assert.equal(rex.grip,null)
    }
    if(!turn)assert.ok(w.animals[1].vitality>.9)
    else if(start===179){
      assert.equal(b.wounds.length,0)
      assert.equal(rex.residue,0)
    }
    else assert.equal(b.wounds.length,1)
  }
})

test('losing purchase releases the bodies on handoff, exhaustion, a twist or a change to peaceful mode',()=>{
  for(const mode of ['switch','empty','twist','peace','timeout']){
    const {w,rex,b,advance}=route()
    for(let i=0;i<238;i++)advance(i)
    assert.ok(rex.grip)
    if(mode==='switch')w.possess(b.id)
    if(mode==='empty')rex.stamina=.012
    if(mode==='twist')b.yaw+=Math.PI
    if(mode==='peace')w.peace()
    for(let i=238;i<(mode==='timeout'?354:239);i++)advance(i)
    assert.equal(rex.grip,null,mode)
    assert.equal(b.wounds.length,1)
  }
})

test('the strike and pull stay on the near side of the moving triangle',async()=>{
  for(const start of [187,195,198]){
    const {w,rex,b,advance}=route(start)
    const [hunter,prey]=await Promise.all([make('rex',rex),make('trike',b)])
    const mark=new Vector3(),jaw=new Vector3(),prev=new Vector3(),maxilla=new Vector3(),other=new Vector3()
    const head=hunter.meshes.get('Head_1')!
    const load=prey.skin.impacts.pressure
    let count=0,peak=0,total=0
    let press=0,lift=0,upper=0
    for(let i=0;i<start+134;i++){
      advance(i)
      hunter.update(w.time)
      prey.update(w.time)
      hunter.pinBite(prey,w.time)
      hunter.bones.get('Jaw_End').getWorldPosition(jaw)
      if(i>start)peak=Math.max(peak,jaw.distanceTo(prev))
      prev.copy(jaw)
      if(!rex.grip)continue
      assert.ok(prey.skin.impacts.posedPoint(rex.biteContact!,mark))
      const deflection=load.displacement.dot(prey.skin.impacts.normal[0])
      press=Math.min(press,deflection)
      lift=Math.max(lift,deflection)
      head.localToWorld(head.getVertexPosition(5291,maxilla))
      head.localToWorld(head.getVertexPosition(2383,other))
      upper+=maxilla.lerp(other,.5).distanceTo(mark)
      if(load.pivot.w){
        const {x,y,z}=load.pivot
        assert.equal(load.weight(x,y,z),1)
        assert.equal(load.weight(x+1.5,y,z),0)
        assert.ok(load.displacement.length()*Math.sqrt(load.pivot.w)<.21)
      }
      if(!count){
        const side=(mark.x-b.x)*(rex.x-b.x)+(mark.z-b.z)*(rex.z-b.z)
        assert.ok(side>0)
        assert.ok(jaw.distanceTo(mark)<.18)
      }
      total+=jaw.distanceTo(mark)
      count++
    }
    assert.ok(count>=60,'frames with purchase '+count)
    assert.ok(press<-.02&&lift>.04,'response '+press+' to '+lift)
    assert.ok(upper/count<.076,'upper teeth to mark '+upper/count)
    assert.ok(total/count<.07,'mean distance to mark '+total/count)
    assert.ok(peak<.37,'large jaw step '+peak)
  }
})

test('a late tap is buffered once and cannot survive a change of body or mode',()=>{
  for(const mode of ['stay','switch','peace','early']){
    const w=new World(),a=w.playerAnimal
    // Consume on every frame as the player does. A few seconds of the
    // entire herd's footsteps can fill the world's bounded event history.
    const attacks:number[]=[]
    const advance=(pressed=false)=>{
      w.tick({...neutral(),pressed})
      for(const e of w.consume())if(e.type==='lunge'&&e.source===a.id)attacks.push(e.time)
    }
    advance(true)
    while(a.action!=='none')advance()
    assert.equal(actionHint(w)[1],'Recovering')
    if(mode!=='early')while(a.cooldown>.18)advance()
    advance(true)
    assert.equal(a.queued,mode!=='early')
    if(mode==='peace'){w.peace();w.peace()}
    if(mode==='switch'){w.possess(1);w.possess(0)}
    for(let i=0;i<150;i++)advance()
    assert.equal(a.queued,false)
    assert.equal(attacks.length,mode==='stay'?2:1,mode)
  }
})

test('a switch from a grip to its victim allows an aimed horn counter from a standstill',async()=>{
  for(const delay of [9,13,16]){
    const {w,rex,b,advance}=route(189)
    for(let i=0;i<delay;i++)w.tick()
    const [hunter,prey]=await Promise.all([make('rex',rex),make('trike',b)])
    let peak=0,gap=Infinity,count=0
    const previous=new Vector3()
    for(let i=0;i<422;i++){
      if(i<285)advance(i)
      else if(i<307)w.tick({...neutral(),primary:i<297,release:i===297})
      else{
        if(i===307){
          assert.equal(b.action,'brace')
          w.possess(b.id)
        }
        w.tick({...neutral(),steer:i<354?-1:0,primary:i>=310&&i<375,pressed:i===310,release:i===375})
        if(i===308)assert.equal(b.action,'none')
        if(i===353)assert.ok(Math.abs(b.yaw)<.18)
      }
      const hit=w.consume().some(e=>e.source===rex.id&&e.type==='hit')
      if(i<275)continue
      hunter.update(w.time)
      prey.update(w.time)
      hunter.pinBite(prey,w.time)
      const head=prey.meshes.get('Head_1')!
      const tips=[589,5268].map(n=>head.localToWorld(head.getVertexPosition(n,new Vector3())))
      if(i>275)peak=Math.max(peak,tips[0].distanceTo(previous))
      previous.copy(tips[0])
      if(hit){
        count++
        const body=hunter.meshes.get('Body')!
        const v=new Vector3()
        for(let j=0;j<body.geometry.attributes.position.count;j++){
          body.localToWorld(body.getVertexPosition(j,v))
          for(const tip of tips)gap=Math.min(gap,tip.distanceTo(v))
        }
      }
    }
    assert.equal(count,1)
    assert.equal(b.wounds.length,1)
    assert.ok(peak<.25,'horn jump '+peak)
    assert.ok(gap<.103,'distance to skin '+gap)
  }
})
