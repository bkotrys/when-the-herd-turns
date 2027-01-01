import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../src/sim/world.ts'
import {neutral,type Signal} from '../src/sim/animal.ts'
import {angle,bearing,distance} from '../src/math.ts'
import {controls,advanceAction,guardPower} from '../src/sim/actions.ts'
import {canRally,exposedSide,faceLine} from '../src/sim/stand.ts'
import {quickControls} from '../src/controls/hints.ts'

function ford(){
  const w=new World()
  const [rex,a,calf,left,right]=w.animals
  const history:Signal[]=[]
  let i=0
  function to(tick:number,rally=false,turn=false,back=false){
    for(;i<tick;i++){
      const c=neutral()
      if(i>=60&&i<147){c.thrust=1;c.run=true}
      if(i===153)w.possess(a.id)
      if(i>=164){
        c.primary=true
        c.pressed=i===164
        c.call=rally&&i===179
      }
      if(turn&&i>=354&&i<920&&rex.behavior!=='evade'){
        const off=angle(bearing(a,rex)-a.yaw)
        if(Math.abs(off)>.097)c.steer=Math.sign(off)
      }
      if(back){
        c.thrust=-1
        c.primary=false
        c.release=true
      }
      w.tick(c)
      history.push(...w.consume())
    }
  }
  return {w,rex,a,calf,left,right,history,to}
}

test('a planted call draws two replies, shelters the young separately and stops a second bite',()=>{
  const {w,rex,a,calf,left,right,history,to}=ford()
  to(179)
  assert.ok(canRally(w,a)&&quickControls(w,false).some(x=>x[1]==='Rally herd'))
  const breath=a.stamina
  to(180,true)
  assert.ok(a.stamina<breath-.1)
  assert.equal(a.action,'brace')
  assert.ok(!canRally(w,a))
  assert.ok(left.stand!.heardAt>w.time&&right.stand!.heardAt>w.time)
  assert.equal(left.stand!.side,-right.stand!.side)
  assert.equal(calf.refuge,-w.animals[10].refuge)
  assert.equal(rex.repelled,undefined)
  to(504)
  assert.equal(history.filter(e=>e.source===a.id&&e.type==='call').length,1)
  const replies=history.filter(e=>e.replyTo===a.id)
  assert.equal(new Set(replies.map(e=>e.source)).size,4)
  assert.ok(replies.every((e,i)=>!i||e.time-replies[i-1].time>.47))
  assert.ok(replies.every(e=>e.time>a.ralliedAt))
  assert.equal(history.filter(e=>e.source===a.id&&e.type==='hit').length,1)
  const health=a.vitality
  to(668)
  assert.equal(rex.repelled?.leader,a.id)
  assert.ok([a,left,right].every(b=>b.action==='brace'))
  assert.ok([calf,w.animals[10]].every(b=>distance(b,a)<5&&distance(b,rex)>distance(a,rex)))
  assert.ok(distance(calf,w.animals[10])>3)
  assert.equal(a.vitality,health)
  assert.equal(guardPower(a),1)
  assert.equal(a.action,'brace')
  assert.ok(quickControls(w,false).some(x=>x[1]==='Stand down'))
  const gap=distance(a,rex)
  to(940)
  assert.ok(distance(a,rex)>gap+3)
  to(966,false,false,true)
  assert.equal(a.action,'none')
  assert.ok(a.speed<-.16)
  assert.ok(!history.some(e=>e.source===a.id&&e.type==='lunge'))
})

test('the hunter needs a view of both frills and can finish a committed bite',()=>{
  const {w,a,rex,to,left,right}=ford()
  to(601,true)
  assert.ok(rex.repelled)
  rex.repelled=undefined
  assert.ok(!faceLine(w,rex,(_w,_h,b)=>b===a))
  assert.ok(!faceLine(w,rex,(_w,_h,b)=>b!==a))
  rex.do('bite',1.22)
  assert.ok(!faceLine(w,rex,()=>true))
  rex.do('none',0)
  assert.ok(faceLine(w,rex,()=>true))
  assert.equal(rex.repelled?.leader,a.id)
  w.possess(left.id)
  assert.equal(left.stand,undefined)
  w.peace()
  assert.equal(rex.repelled,undefined)
  assert.equal(right.stand,undefined)
  assert.ok(!faceLine(w,rex,()=>true))
})

test('a checked hunter can take the exposed side, or be turned away by aiming the horns',()=>{
  const {w,a,rex,to}=ford()
  to(484)
  assert.equal(rex.behavior,'circle')
  assert.ok(rex.look>.4)
  assert.ok(exposedSide(w,a)>.27)
  assert.ok(quickControls(w,false).some(([k,text])=>k==='A'&&text==='Face left'))
  const sight=w.habitat.blocked
  w.habitat.blocked=()=>true
  assert.equal(exposedSide(w,a),0)
  w.habitat.blocked=sight
  const stop=a.vitality
  to(665)
  assert.ok(a.vitality<stop-.32)
  assert.equal(a.wounds.at(-1)?.type,'bite')
  const guarded=ford()
  guarded.to(900,false,true)
  assert.ok(guarded.rex.repelled)
  assert.ok(guarded.a.vitality>=stop)
  assert.equal(guarded.a.action,'brace')
})

test('an inherited guard can wait for release and exhaustion never forces a strike',()=>{
  for(const kind of ['trike','anky'] as const){
    const w=new World()
    w.select(kind)
    const a=w.playerAnimal
    a.do('brace',5)
    a.elapsed=4.997
    const c={...neutral(),primary:true}
    for(let i=0;i<228;i++){
      controls(w,a,c)
      advanceAction(w,a,1/60)
    }
    assert.equal(a.action,'brace')
    assert.ok(a.stamina<.85)
    controls(w,a,{...neutral(),release:true})
    assert.equal(a.action,kind==='trike'?'charge':'sweep')
    a.do('brace',5)
    a.elapsed=4.998
    a.stamina=.041
    controls(w,a,c)
    advanceAction(w,a,1/60)
    assert.equal(a.action,'none')
    assert.equal(w.events.filter(e=>e.type==='lunge').length,1)
  }
})
