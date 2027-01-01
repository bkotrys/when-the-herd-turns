import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {World} from '../src/sim/world.ts'
import {neutral,type Signal} from '../src/sim/animal.ts'
import {fatal} from '../src/sim/actions.ts'
import {biteLocation} from '../src/sim/feeding.ts'
import {guidance,quickControls} from '../src/controls/hints.ts'
import {distance} from '../src/math.ts'
import {ground} from '../src/terrain.ts'
import {make} from '../tools/gait.mjs'

// Play from spawn. aim is the same 74-pixel right drag as the release run.
function upstream(delay=0){
  const w=new World()
  const rex=w.playerAnimal,b=w.animals[4]
  const aim=rex.yaw+74*.00315
  for(let i=0;i<delay;i++)w.tick()
  const step=(i:number,turn=-1,pull=true,end=274,follow=328)=>{
    const back=pull&&i>=237&&i<277
    const down=i>=189&&i<285||i>=follow&&i<follow+6
    w.tick({...neutral(),azimuth:i<237?aim:undefined,thrust:i<237?1:back?-1:0,run:i<237,
      steer:i>=237&&i<end?turn:0,primary:down,pressed:i===189||i===follow,
      release:i===285||i===follow+6,use:i>=490})
  }
  return {w,rex,b,step}
}

test('a loaded turn buckles the shoulder and opens a second bite without dealing passive damage',()=>{
  const {w,rex,b,step}=upstream()
  for(let i=0;i<237;i++)step(i)
  assert.ok(rex.grip)
  assert.equal(rex.grip.turn,-1)
  assert.match(guidance(w,false),/Hold D/)
  assert.ok(quickControls(w,false).some(([k,label])=>k==='D'&&label==='Twist'))
  const vitality=b.vitality
  const plants:Signal[]=[]
  let torque=0,cue=0
  for(let i=237;i<366;i++){
    step(i,-1,true,274,Infinity)
    const events=w.consume()
    torque=Math.max(torque,rex.grip?.torque??0)
    if(b.stumbleAt>0){
      assert.ok(!rex.grip)
      plants.push(...events.filter(e=>e.source===b.id&&e.type==='step'&&e.material==='water'))
      if(quickControls(w,false).some(([,label])=>label==='Bite again'))cue++
    }
  }
  assert.ok(torque>.9)
  assert.equal(b.stumbleAt,rex.twistedAt)
  assert.ok(b.stumbleAt>0&&b.stumbleSide===-1)
  assert.ok(plants.some(e=>e.strength>1)&&plants.length>=2)
  assert.equal(b.wounds.length,1)
  assert.equal(b.vitality,vitality)
  assert.ok(cue>=25,'opportunity visible for '+cue+' ticks')
})

test('turning without a pull, turning the wrong way and letting go too soon leave the prey upright',()=>{
  for(const [turn,pull,end] of [[-1,false,274],[1,true,274],[0,true,274],[-1,true,252]] as const){
    const {w,rex,b,step}=upstream()
    for(let i=0;i<365;i++)step(i,turn,pull,end,Infinity)
    assert.equal(b.wounds.length,1)
    assert.equal(rex.grip,null)
    assert.ok(b.stumbleAt<0&&rex.twistedAt<0)
    assert.ok(!quickControls(w,false).some(([,label])=>label==='Bite again'))
  }
})

test('changing sides under tension clears both purchase and leverage',()=>{
  const {w,rex,b,step}=upstream()
  for(let i=0;i<264;i++)step(i)
  assert.ok(rex.grip&&rex.grip.torque>.44)
  w.possess(b.id)
  for(let i=0;i<90;i++)w.tick({...neutral(),steer:1,thrust:1})
  assert.equal(w.player,b.id)
  assert.equal(rex.grip,null)
  assert.ok(b.stumbleAt<0)
  assert.equal(b.wounds.length,1)
})

test('two contacts, one fall and one meal persist from the approach through feeding',async()=>{
  for(const [delay,follow] of [[0,328],[9,321],[22,312]]){
    const {w,rex,b,step}=upstream(delay)
    const [hunter,prey]=await Promise.all([make('rex',rex),make('trike',b)])
    const jaw=hunter.bones.get('Jaw_End')!
    const point=new Vector3(),tip=new Vector3(),before=new Vector3()
    const signals:Signal[]=[]
    const hunger=rex.hunger
    let peak=0,gap=0,shift=0,last=0,fall=0
    let press=0,grip=0,mealGap=0,mealStep=0
    const ribs=prey.meshes.get('Body')!
    const v=new Vector3()
    for(let i=0;i<698;i++){
      step(i,-1,true,274,follow)
      const events=w.consume()
      signals.push(...events.filter(e=>e.source===b.id||e.source===rex.id))
      if(i>=177&&i<450){
        prey.update(w.time)
        hunter.update(w.time)
        hunter.pinBite(prey,w.time)
        jaw.getWorldPosition(tip)
        if(i>follow)peak=Math.max(peak,tip.distanceTo(before))
        before.copy(tip)
        if(i>follow&&b.alive)shift=Math.max(shift,distance(b,{x:b.prevX,z:b.prevZ}))
        if(events.some(e=>e.source===b.id&&e.type==='hit')){
          assert.ok(rex.biteContact&&prey.skin.impacts.posedPoint(rex.biteContact,point))
          gap=Math.max(gap,point.distanceTo(tip))
        }
      }
      if(i>=460){
        prey.update(w.time)
        hunter.update(w.time)
        hunter.pinMeal(prey)
        jaw.getWorldPosition(tip)
        if(i>490)mealStep=Math.max(mealStep,tip.distanceTo(before))
        before.copy(tip)
        if(rex.action==='eat'&&rex.progress>.38&&rex.progress<.66){
          const deformation=prey.skin.impacts.pressure.displacement.length()
          if(rex.progress<.42)press=Math.max(press,deformation)
          else grip=Math.max(grip,deformation)
          let closest=Infinity
          for(let j=0;j<ribs.geometry.attributes.position.count;j+=1){
            ribs.getVertexPosition(j,v).applyMatrix4(ribs.matrixWorld)
            closest=Math.min(closest,v.distanceTo(tip))
          }
          mealGap=Math.max(mealGap,closest)
        }
      }
      if(!b.alive){
        assert.ok(!rex.grip)
        assert.ok(b.progress>=last&&b.progress<=1)
        last=b.progress
        if(!b.landed)assert.equal(biteLocation(w,rex,w.habitat.food[b.carcass]),undefined)
        if(events.some(e=>e.type==='collapse'&&e.source===b.id))fall=w.time-b.deadSince
      }
    }
    const count=(type:Signal['type'],id:number)=>signals.filter(e=>e.source===id&&e.type===type).length
    assert.equal(count('lunge',rex.id),2)
    assert.equal(count('hit',b.id),2)
    assert.equal(count('death',b.id),1)
    assert.equal(count('collapse',b.id),1)
    assert.equal(count('eat',rex.id),1)
    assert.ok(b.eaten>0&&rex.hunger<hunger)
    assert.ok(fall>.64&&fall<1.17,'impact delay '+fall)
    assert.equal(signals.find(e=>e.source===b.id&&e.type==='collapse')?.material,'water')
    assert.ok(peak<.31,'jaw step '+peak)
    assert.ok(gap<.103,'tooth to moving wound '+gap)
    assert.ok(shift<.11,'pre-contact displacement '+shift)
    assert.ok(press>.045&&grip>.06)
    assert.ok(mealGap<.107,'feeding gap '+mealGap)
    assert.ok(mealStep<.221,'feeding jaw step '+mealStep)
    assert.equal(b.wounds.length,2)
    assert.ok(prey.skin.impacts.center[2].w>0)
    assert.equal(prey.skin.impacts.pressure.pivot.w,0)
  }
})

test('a dry collapse and an airborne impact occur once at the surface',()=>{
  for(const id of [0,7]){
    const w=new World(),a=w.animals[id]
    const start=a.y
    fatal(w,a)
    const falls:Signal[]=[]
    for(let i=0;i<240;i++){
      w.tick()
      const events=w.consume().filter(e=>e.source===a.id&&e.type==='collapse')
      if(events.length){
        assert.ok(a.y<=Math.max(a.waterLine,ground(a.x,a.z))+.01)
        if(id===7)assert.ok(a.y<start-7)
        else assert.ok(a.progress>.59)
      }
      falls.push(...events)
    }
    assert.equal(falls.length,1)
    assert.equal(falls[0].material==='water',id===7)
    assert.equal(w.habitat.food[a.carcass].y,a.y+a.radius*.89)
  }
})

test('walking and sprinting out after a meal pass the trunk and resume the chosen heading',()=>{
  for(const [delay,run] of [[0,true],[9,false],[22,true]] as const){
    const {w,rex,b,step}=upstream(delay)
    for(let i=0;i<703;i++)step(i,-1,true,274,321)
    assert.ok(!b.alive&&b.landed&&b.eaten>0)
    const x=b.x,z=b.z,heading=rex.yaw
    let nearest=Infinity,slow=0,longest=0
    for(let i=0;i<(run?205:296);i++){
      w.tick({...neutral(),thrust:1,run})
      nearest=Math.min(nearest,distance(rex,b))
      slow=rex.motion<.3?slow+1:0
      longest=Math.max(longest,slow)
    }
    assert.ok(nearest>2.3,'stay clear of the trunk '+nearest)
    assert.ok(longest<24,'immobile for '+longest+' ticks')
    assert.ok(rex.z<b.z-3)
    assert.ok(Math.cos(rex.yaw-heading)>.99)
    assert.equal(b.x,x)
    assert.equal(b.z,z)
  }
})

test('steering, backing up, looking around and creeping override the turn around a body',()=>{
  for(const input of [{steer:-1},{thrust:-1},{orbit:true},{creep:true},{focus:true}]){
    const {w,rex,step}=upstream()
    for(let i=0;i<703;i++)step(i,-1,true,274,321)
    const run={...neutral(),thrust:1,run:true}
    w.tick(run)
    assert.equal(rex.detour?.id,4)
    w.tick({...run,...input})
    assert.equal(rex.detour,undefined)
  }
})

test('meals remove volume at the bitten triangle and survive a switch or a skipped render',async()=>{
  const {w,rex,b,step}=upstream()
  const [hunter,prey,remote,peer]=await Promise.all([
    make('rex',rex),make('trike',b),make('trike',b),make('trike',w.animals[1])
  ])
  const pressure=prey.skin.impacts.pressure
  const loss=pressure.loss
  const at=new Vector3()
  let gap=0,previous=0,widest=0
  for(let i=0;i<1110;i++){
    step(i)
    if(i<474)continue
    prey.update(w.time)
    hunter.update(w.time)
    hunter.pinMeal(prey)
    if(!b.portions.length){
      assert.equal(loss.count.value,0)
      continue
    }
    const cut=loss.sites[0]
    assert.ok(cut)
    const {center,normal}=cut.anchor
    loss.offset(center.x,center.y,center.z,at)
    const depth=-normal.dot(at)
    gap=Math.max(gap,Math.abs(depth-previous))
    previous=depth
    if(i===682){
      assert.equal(b.portions.length,1)
      assert.ok(depth>.192,'first portion depth '+depth)
      assert.ok(pressure.displacement.length()<.001)
      widest=1/Math.sqrt(loss.pit[0].w)
      assert.ok(widest>.46)
      const other=center.clone().addScaledVector(normal,-2)
      assert.equal(loss.offset(other.x,other.y,other.z,at).length(),0)
    }
    if(i===888){
      assert.equal(b.portions.length,2)
      assert.ok(depth>.278)
      assert.ok(1/Math.sqrt(loss.pit[0].w)>widest+.1)
    }
  }
  assert.equal(b.portions.length,3)
  assert.equal(loss.taken,3)
  assert.ok(gap<.026,'removal step '+gap)
  assert.equal(peer.skin.impacts.pressure.loss.count.value,0)
  assert.equal(w.select('brachio'),true)
  for(let i=0;i<232;i++)w.tick()
  prey.update(w.time)
  remote.update(w.time)
  assert.ok(loss.pull[0].w>.29)
  assert.equal(remote.skin.impacts.pressure.loss.taken,3)
  assert.ok(remote.skin.impacts.pressure.loss.pull[0].w>.19)
  assert.equal(b.portions.length,3)
})

test('stopping before the first clench leaves a carcass intact',()=>{
  const {w,rex,b,step}=upstream()
  for(let i=0;i<542;i++)step(i)
  assert.equal(rex.action,'eat')
  const food=w.habitat.food[b.carcass]
  assert.equal(food.initial,food.amount)
  assert.equal(b.portions.length,0)
  rex.do('none',0)
  for(let i=0;i<145;i++)w.tick()
  assert.equal(b.portions.length,0)
  assert.equal(food.initial,food.amount)
})

test('ten mouthfuls empty the adult without carving through its rigid frill',async()=>{
  const {w,rex,b,step}=upstream()
  const body=await make('trike',b)
  const loss=body.skin.impacts.pressure.loss
  for(let i=0;i<2700;i++){
    step(i)
    if(i>470&&i%6===0)body.update(w.time)
  }
  const food=w.habitat.food[b.carcass]
  assert.equal(food.initial,10)
  assert.equal(food.amount,0)
  assert.equal(b.eaten,1)
  assert.equal(b.portions.length,food.initial)
  assert.equal(loss.taken,food.initial)
  assert.equal(biteLocation(w,rex,food),undefined)
  const mesh=body.meshes.get('Body')!
  const bind=mesh.geometry.attributes.position
  const p=new Vector3(),shift=new Vector3()
  let protectedArea=0,cavity=0
  for(let i=0;i<bind.count;i++){
    const x=bind.getX(i),y=bind.getY(i),z=bind.getZ(i)
    if(loss.offset(x,y,z,shift).length()<.005)continue
    loss.deform(mesh,i,p.setScalar(0),x,y,z)
    if(loss.soft(mesh,i)===0){
      assert.equal(p.length(),0)
      protectedArea++
    }
    cavity=Math.max(cavity,p.length())
  }
  assert.ok(cavity>.343,'removed depth '+cavity)
  assert.ok(protectedArea>4,'overlapping rigid vertices '+protectedArea)
})
