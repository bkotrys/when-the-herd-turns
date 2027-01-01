import type { PerspectiveCamera } from 'three'
import { Vector3 } from 'three'
import { clamp, damp, mix, random, smooth } from '../math.ts'
import type { Animal, Aim, Signal } from '../sim/animal.ts'
import type { World } from '../sim/world.ts'
import type { Kind } from '../sim/species.ts'
import { cover } from '../sim/habitat.ts'
import { protection } from '../sim/seasons.ts'
import { fallsX, ground, riverZ, surface } from '../terrain.ts'
import { rate, samples, type Timbre } from './synthesis.ts'

type Bed={gain:GainNode,pan:StereoPannerNode,filter:BiquadFilterNode,source:AudioBufferSourceNode}
type Layer='shore'|'trees'|'wind'|'rain'|'falls'
type Voice={
  node:Bed
  at:Aim
  carrier?:Animal
  held?:Animal
  tension?:boolean
  chewing?:Animal
  water:boolean
  priority:number
  audible:number
  level:number
  range:number
  until:number
  when:number
  block:number
  check:number
}
type Source=Timbre|'calls'|'pressure'|'jaws'|'herd'
// Start on the rising breath. The nasal peak should coincide with
// the crest of the display, before the lifted forefoot hits the river.
const challenges=[[.229,.874],[1.527,.988],[2.93,1.01]]
// Sample starts and lengths in the contact recording. There is a little
// silence ahead of each transient to leave room for the gain envelope.
const contact={
  clamp:[0,.388],snap:[.5,.43],stretch:[1,2.576],
  tear:[3.75,.496],chew:[4.5,.58],grind:[5.25,.737],horn:[6.25,.679]
}
// Onsets and natural tails in the isolated animal recording, in seconds.
const efforts={
  inhale:[.241,1.08],strain:[2.336,2.03],startle:[5.173,1.196],
  bellow:[7.409,1.72],push:[9.976,1.1],recoil:[12.42,2.893]
}
const cries:Record<Kind,[number,number,number,number]>={
  rex:[.262,1.96,.79,.64],trike:[3.86,1.62,.92,.72],raptor:[7.46,.92,1.28,.39],
  brachio:[10.58,3.10,.88,.57],ptera:[15.11,1.44,.95,.45],
  anky:[3.86,1.62,.65,.56],para:[10.58,3.10,1.13,.57],stego:[10.58,2.54,.742,.53],spino:[.262,1.96,.97,.66]
}
const look=new Vector3()
const approach=(p:AudioParam,target:number,now:number,seconds=.081)=>p.setTargetAtTime(target,now,seconds)

/** Fixed world-space sound sources, with slower terrain checks than panning.
 * The ear travels with the camera during a handoff. No audio affects simulation. */
export class ValleyAudio {
  private ctx?:AudioContext
  private silent?:AudioContext
  private master!:GainNode
  private bus!:GainNode
  private far!:GainNode
  private port?:MediaStreamAudioDestinationNode
  private sounds=new Map<string,AudioBuffer>()
  private beds:Partial<Record<Layer,Bed>>={}
  private voices:Voice[]=[]
  private ear=new Vector3()
  private forward=new Vector3()
  private rng=random(8901)
  private lastUpdate=-100
  private submerged=0
  private focus=0
  private attention=0
  private muted=false
  private nextRustle=0
  private nextInsect=0
  private nextDrop=0
  private nextPulse=0
  private nextSniff=0
  private nextSense=0
  private nextWash=0
  private nextGust=0
  private started=false

  constructor(){
    // Opening the physical device can block the main thread for several
    // frames. Do that while loading, before the first live input. No nodes,
    // network audio or audible signal exist until the player wakes the mix.
    if(typeof AudioContext!=='undefined'){
      try{
        const c=this.silent=new AudioContext({latencyHint:'interactive'})
        if(c.state==='running')void c.suspend().catch(()=>{})
      }catch{ /* Some platforms require a gesture even for construction. */ }
    }
    if(typeof Worker==='undefined')return
    // Keep the first use of a call or a splash out of the render budget.
    // If a gesture arrives early or the worker cannot start, sample()
    // can still produce any missing buffer synchronously.
    try{
      const worker=new Worker(new URL('./samples-worker.ts',import.meta.url),{type:'module'})
      worker.onmessage=({data})=>{
        if(!data)worker.terminate()
        else if(!this.sounds.has(data.key))this.buffer(data.key,data.data)
      }
      worker.onerror=()=>worker.terminate()
    }catch{ /* Worker creation can be restricted by site policy. */ }
  }

  get state(){return this.ctx?.state}

  // Only requested by a local recording tool. Normal play needs no capture sink.
  get output(){
    if(!this.ctx)return
    if(!this.port){
      this.port=this.ctx.createMediaStreamDestination()
      this.master.connect(this.port)
    }
    return this.port
  }

  wake(){
    if(this.ctx){
      if(this.ctx.state==='suspended')void this.ctx.resume()
      return
    }
    if(this.started||typeof AudioContext==='undefined')return
    this.started=true
    let c:AudioContext
    try{
      c=this.silent??new AudioContext({latencyHint:'interactive'})
    }catch{
      this.started=false
      return
    }
    this.ctx=c
    this.silent=undefined
    this.bus=c.createGain()
    this.bus.gain.value=1.38
    this.master=c.createGain()
    this.master.gain.value=0
    const compressor=c.createDynamicsCompressor()
    compressor.threshold.value=-10
    compressor.knee.value=9
    compressor.ratio.value=5
    compressor.attack.value=.005
    compressor.release.value=.28
    this.bus.connect(compressor).connect(this.master).connect(c.destination)
    // Two distant soft reflections from the cliffs. Only far voices use these.
    this.far=c.createGain()
    this.far.gain.value=.18
    for(const [t,hz,pan,level] of [[.157,1750,-.52,.68],[.314,1110,.77,.44]]){
      const delay=c.createDelay(.5),tone=c.createBiquadFilter(),stereo=c.createStereoPanner(),gain=c.createGain()
      delay.delayTime.value=t
      tone.frequency.value=hz
      stereo.pan.value=pan
      gain.gain.value=level
      this.far.connect(delay).connect(tone).connect(stereo).connect(gain).connect(this.bus)
    }
    this.mute(this.muted)
    for(const key of ['forest','shallows','calls','pressure','jaws','herd'] as const)this.load(c,key)
    void c.resume()
  }

  private async load(c:AudioContext,name:string){
    try{
      const data=await fetch(import.meta.env.BASE_URL+'audio/'+name+'.ogg')
      if(!data.ok)throw Error(data.statusText)
      const buffer=await c.decodeAudioData(await data.arrayBuffer())
      this.sounds.set(name,buffer)
      if(name==='forest')this.loop('trees',buffer,.974)
      if(name==='shallows'){
        this.loop('shore',buffer,.916)
        this.loop('falls',buffer,.68)
      }
    }catch(error){console.warn('Missing audio',name,error)}
  }
  mute(value:boolean){
    this.muted=value
    if(this.ctx)approach(this.master.gain,value?0:.92,this.ctx.currentTime,.028)
  }
  pause(value:boolean){
    if(!this.ctx)return
    if(value)void this.ctx.suspend()
    else void this.ctx.resume()
  }

  private buffer(key:string,data:Float32Array){
    const sound=new AudioBuffer({numberOfChannels:1,length:data.length,sampleRate:rate})
    sound.getChannelData(0).set(data)
    this.sounds.set(key,sound)
    return sound
  }
  private sample(name:Timbre,variant=0){
    const key=name+variant
    return this.sounds.get(key)??this.buffer(key,samples(name,variant))
  }
  private channel(buffer:AudioBuffer,rate:number){
    const c=this.ctx!
    const source=c.createBufferSource(),gain=c.createGain(),pan=c.createStereoPanner(),filter=c.createBiquadFilter()
    source.buffer=buffer
    source.playbackRate.value=rate
    gain.gain.value=0
    filter.type='lowpass'
    filter.Q.value=-.8
    filter.frequency.value=15800
    source.connect(filter).connect(pan).connect(gain).connect(this.bus)
    return {gain,pan,filter,source}
  }
  private loop(layer:Layer,buffer:AudioBuffer,rate:number){
    const bed=this.beds[layer]=this.channel(buffer,rate)
    bed.source.loop=true
    bed.source.start(0,this.rng()*buffer.duration)
  }
  private ambience(layer:Layer,volume:number,direction:number,frequency:number){
    const b=this.beds[layer]
    if(!b)return
    const t=this.ctx!.currentTime
    const level=volume*(1-.46*this.focus)*(1-this.attention*(layer==='shore'||layer==='falls'?.49:.26))
    approach(b.gain.gain,level,t,.31)
    approach(b.pan.pan,clamp(direction,-1,1),t,.18)
    approach(b.filter.frequency,mix(frequency,380,this.submerged),t,.18)
  }
  private orient(v:Voice,w:World,now:number,first=false){
    const fixed=v.at
    let x=fixed.x,y=fixed.y,z=fixed.z
    if(v.carrier){
      const a=v.carrier
      const f=a.size*a.species.skull
      x=a.x+Math.sin(a.yaw)*f
      y=a.eye
      z=a.z+Math.cos(a.yaw)*f
    }
    const ear=this.ear,direction=this.forward
    const dx=x-ear.x,dz=z-ear.z,d=Math.hypot(dx,y-ear.y,dz)
    const pan=(-direction.z*dx+direction.x*dz)/Math.max(2.7,d)
    const behind=smooth(.08,-.89,(dx*direction.x+dz*direction.z)/Math.max(.1,d))
    if(now>=v.check){
      v.block=d>6&&w.habitat.blocked(ear,ear.y,{x,z},y+.37)?1:0
      v.check=now+.26+this.rng()*.16
    }
    const clarity=1-v.block*.7
    const reach=1/(1+(d/v.range)**1.92)
    const strain=v.held?.grip
    const tension=strain?(v.tension?.084+strain.pull*(.68+.46*strain.torque):.703+.54*strain.pull):1
    const level=v.level*reach*(.45+.55*clarity)*(v.water?1-.56*this.attention:1)*tension
    v.audible=level*v.priority
    const cutoff=mix(clamp(16700*clarity*clarity/(1+d*.043+1.6*behind),520,17800),480,this.submerged)
    const dt=first?.002:.042
    approach(v.node.gain.gain,level,now,dt)
    approach(v.node.pan.pan,clamp(.93*pan,-1,1),now,dt)
    approach(v.node.filter.frequency,cutoff,now,dt)
  }
  // A herd crossing can fill the whole pool with splashes before the
  // nearest bite even reaches the mixer. Keep the audible foreground,
  // easing the quietest tail out instead of cutting a sample mid-wave.
  private admit(priority:number,now:number){
    if(this.voices.length<52)return true
    let lowest=-1
    for(let i=0;i<this.voices.length;i++){
      const v=this.voices[i]
      const end=clamp((v.until-now)/.25)
      const score=v.audible*(.09+.91*end)
      if(score>=priority)continue
      lowest=i
      priority=score
    }
    if(lowest<0)return false
    const [v]=this.voices.splice(lowest,1)
    if(v.until<=now)v.node.gain.disconnect()
    else{
      approach(v.node.gain.gain,0,now,.012)
      v.node.source.onended=()=>v.node.gain.disconnect()
      v.node.source.stop(now+.065)
    }
    return true
  }
  private play(w:World,name:Source,at:Aim,gain:number,rate:number,range:number,
    delay=0,carrier?:Animal,skip=0,length=0){
    if(!this.ctx||this.muted||gain<=.0001)return
    const d=this.ear.distanceTo(look.set(at.x,at.y,at.z))
    if(d>range*3.65+3)return
    const c=this.ctx
    const recorded=name==='pressure'||name==='calls'||name==='jaws'||name==='herd'
    if(recorded&&!this.sounds.has(name))return
    const priority=recorded||name==='hit'||name==='bite'?2.9:carrier?1.48:1
    const loudness=priority*gain/(1+(d/range)**1.92)
    if((d>9&&loudness<.011)||!this.admit(loudness,c.currentTime))return
    const buffer=recorded?this.sounds.get(name):this.sample(name,Math.floor(this.rng()*3))
    if(!buffer)return
    const pitch=clamp(rate*(.96+.08*this.rng()),.44,2.31)
    const node=this.channel(buffer,pitch)
    const now=c.currentTime
    const when=now+delay+Math.max(0,d-5)*.00285
    const until=when+(length||buffer.duration)/pitch
    const water=name==='water'||name==='bubbles'
    const v:Voice={node,at:{x:at.x,y:at.y,z:at.z},carrier,water,level:gain,priority,audible:0,range,when,until,block:0,check:0}
    if(range>20)node.gain.connect(this.far)
    this.orient(v,w,now,true)
    if(length){
      // Some warning calls use just the attack of a longer call. A short
      // envelope before the spatial nodes keeps either cut from clicking.
      const envelope=c.createGain()
      envelope.gain.setValueAtTime(0,when)
      envelope.gain.linearRampToValueAtTime(1,when+.009)
      envelope.gain.setValueAtTime(1,until-Math.min(.081,.21*(until-when)))
      envelope.gain.linearRampToValueAtTime(0,until)
      node.source.disconnect()
      node.source.connect(envelope).connect(node.filter)
      node.source.start(when,skip,length)
    }else node.source.start(when)
    this.voices.push(v)
    return v
  }
  private effort(w:World,a:Animal,e:Signal,key:keyof typeof efforts,gain:number,pitch:number,delay=0){
    const [start,len]=efforts[key]
    return this.play(w,'pressure',e,gain,pitch*(.942+.112*a.hue)/Math.sqrt(a.size),23,delay,a,start,len)
  }

  private foley(w:World,e:Signal,key:keyof typeof contact,gain:number,pitch:number,delay=0){
    const [start,len]=contact[key]
    return this.play(w,'jaws',e,gain,pitch,18,delay,undefined,start,len)
  }

  private event(w:World,e:Signal){
    if(e.source===-2&&e.type==='rustle'){
      this.play(w,'rustle',e,e.strength*(.237+.411*this.focus),1.69,6.1)
      this.play(w,'leaf',e,e.strength*(.184+.231*this.focus),1.81,5.6,.062)
      return
    }
    if(e.type==='rise'){
      if(e.strength>.053)this.play(w,'water',e,.226*e.strength,1.76,9)
      return
    }
    const a=w.animals[e.source]
    if(!a)return
    const my=!w.observer&&a.id===w.player
    const small=clamp((a.mass/3100)**.22,.25,1.38)
    const speed=clamp((3370/a.mass)**.113,.7,1.75)
    const power=e.strength*(my?1.09:1)
    const range=(my?15:7.8)*(.44+.6*small)
    if(e.type==='hit'||e.type==='lunge'||e.type==='call'||e.type==='alarm'&&e.attacker!==undefined){
      const close=1-smooth(5,19,Math.hypot(this.ear.x-e.x,this.ear.y-e.y,this.ear.z-e.z))
      this.attention=Math.max(this.attention,close*(e.type==='hit'||e.type==='alarm'?1:e.type==='lunge'?.81:.59))
    }
    switch(e.type){
      case 'collapse':{
        const wet=e.material==='water'
        const level=Math.min(.91,.53*power)*small
        this.play(w,'pulse',e,level*.48,speed*.73,24)
        this.play(w,wet?'mud':e.material??'mud',e,level*.66,speed*.73,18,.018)
        if(wet){
          this.play(w,'water',e,level*.71,speed*.657,26)
          this.play(w,'water',e,level*.48,speed*.872,22,.114)
          this.play(w,'bubbles',e,level*.34,speed,18,.248)
        }else this.play(w,'rustle',e,level*.38,speed*.72,12,.12)
        break
      }
      case 'breath':{
        const rate=clamp((a.species.voice/59)**.53,.61,1.73)/Math.sqrt(Math.max(.36,a.size))
        this.play(w,'breath',e,e.strength*(my?1:.42*small),rate*(.88+.34*a.pant),my?14:4,0,a)
        break
      }
      case 'step':{
        const level=(.132+power*.28)*small*(my?.91:.94+this.focus*.72)
        const water=e.material==='water'
        this.play(w,e.material??'mud',e,level*(water?my?.58:.426:1),speed,range)
        if(a.mass>1900)this.play(w,'pulse',e,level*.27,speed*.87,range*1.41,.016)
        if(water)this.play(w,'bubbles',e,.057*power,speed*1.35,range,.17)
        break
      }
      case 'call':case 'alarm':case 'death':case 'lunge':{
        if(a.kind==='trike'&&this.sounds.has('herd')&&(e.type==='call'||e.type==='alarm')){
          const pitch=(.91+a.hue*.144)/Math.sqrt(a.size)*(a.calf?.739:1)
          if(e.attacker!==undefined){
            const [start,len]=challenges[(a.id+Math.floor(w.time*.37))%3]
            this.play(w,'herd',e,.545,pitch,37,0,a,start,len)
            this.play(w,'breath',e,.17,pitch*.869,17,.178,a)
          }else if(a.calf){
            const safe=e.replyTo!==undefined
            this.play(w,'herd',e,safe?.299:.382,pitch,safe?36:31,0,a,safe?5.75:6.875,safe?1.035:1.336)
          }else if(e.type==='call'){
            this.play(w,'herd',e,.464,pitch*.923,43,0,a,8.25,2.172)
            this.play(w,'breath',e,.207,pitch*.9,21,.14,a)
          }else{
            const reply=e.replyTo!==undefined
            this.play(w,'herd',e,reply?.413:.395,pitch,reply?32:21,0,a,reply?4.5:4,reply?1.19:.421)
          }
          break
        }
        if(e.type==='lunge'&&this.sounds.has('pressure')&&(a.kind==='rex'||a.kind==='trike')){
          if(a.kind==='rex')this.effort(w,a,e,'inhale',.53,.931)
          else this.effort(w,a,e,'push',.307,.74)
          this.play(w,'breath',e,.119*small,speed*1.46,range,.03,a)
          break
        }
        if(a.kind==='para'&&e.type==='call'){
          const wide=e.strength>1
          const pitch=(.931+a.hue*.173)/Math.sqrt(a.size)
          this.play(w,wide?'crest':'contact',e,wide?.552:e.strength<1?.31:.384,pitch,wide?61:39,0,a)
          if(wide)this.play(w,'calls',e,.118,pitch*1.09,32,.069,a,10.58,2.81)
          this.play(w,'breath',e,.159,1.29,12,0,a)
          break
        }
        const [start,len,rate,amp]=cries[a.kind]
        const scale=rate/Math.sqrt(a.size)*(.92+a.hue*.16)
        const loud=e.type==='call'||e.type==='death'
        const level=amp*(e.type==='death'?.58:loud?1:e.type==='alarm'?.823*e.strength:.32)
        const span=loud?len:Math.min(len,.44)
        const own=a.kind==='anky'?'chuff':a.kind==='stego'?'rattle':a.kind==='spino'?'snarl':null
        if(own&&loud)this.play(w,own,e,level*.763,(.901+.179*a.hue)/Math.sqrt(a.size),33,0,a)
        this.play(w,'calls',e,level*(own&&loud?.579:1),scale*(e.type==='death'?.69:1),loud?37:16,0,a,start,span)
        if(a.kind==='rex'&&loud)this.play(w,'call',e,.29,scale,32,.08,a)
        if(e.type==='lunge')this.play(w,'breath',e,.15*small,speed*1.46,range,.03,a)
        break
      }
      case 'hit':{
        const tooth=e.injury==='bite',horn=e.injury==='horn'
        const foley=this.sounds.has('jaws')
        const thud=foley&&tooth?.087:foley&&horn?.218:horn?.45:.31
        this.play(w,'hit',e,thud*power,speed*(horn?.81:.932),21)
        if(tooth){
          const hunter=e.attacker===undefined?undefined:w.animals[e.attacker]
          if(foley)this.foley(w,e,hunter?.grip?'clamp':'snap',.468*power,speed*.838)
          else this.play(w,'bite',e,.349*power,speed*.87,17,.019)
          if(hunter?.grip){
            const voice=this.effort(w,hunter,e,'strain',.315,1.176,.261)
            if(voice)voice.held=hunter
            const creak=this.foley(w,e,'stretch',.558*power,1.37*speed,.064)
            if(creak){creak.held=hunter;creak.tension=true}
          }
        }
        if(horn){
          if(foley)this.foley(w,e,'horn',.481*power,speed*.76)
          this.play(w,'twig',e,(foley?.132:.272)*power,speed*.817,19,.012)
        }
        if(e.injury==='rake')this.play(w,'rustle',e,.33*power,speed*.91,13,.017)
        if(a.mass>1500)this.play(w,'pulse',e,.19*power,speed*.78,16,.028)
        if(a.alive){
          const [start,,rate,amp]=cries[a.kind]
          this.play(w,'breath',e,.162*power,speed*1.53,12,.044,a)
          const vocal=this.sounds.has('pressure')
          if(vocal&&a.kind==='trike'){
            const cry=power>.95&&!a.calf
            this.effort(w,a,e,cry?'bellow':'startle',.399+.196*power,cry?1.048:.96,.046)
          }else if(vocal&&a.kind==='rex'){
            this.effort(w,a,e,'recoil',.363+.193*power,.682,.086)
          }else this.play(w,'calls',e,amp*(.24+.29*power),rate*1.26/Math.sqrt(a.size),23,.087,a,start+.11,.394)
        }
        break
      }
      case 'eat':
        if(a.species.diet==='fish'){
          this.play(w,'gulp',e,.278,speed,13,0,a)
          this.play(w,'bubbles',e,.067,speed*.814,9)
          this.play(w,'breath',e,.108,speed*1.03,11,.17,a)
          break
        }
        if(a.species.diet==='meat'&&this.sounds.has('jaws')){
          // The first closing stroke triggers consumption. Two smaller
          // bites follow it before the head rises. Cancel the remaining
          // sounds if a step or another animal interrupts the meal.
          const cuts=['tear','chew','grind'] as const
          for(let i=0;i<cuts.length;i++){
            const offset=[0,.091,.198][i]*a.duration
            const voice=this.foley(w,e,cuts[i],[.33,.266,.212][i],speed*(1.12-.065*i),offset)
            if(voice)voice.chewing=a
          }
          break
        }
        this.play(w,a.species.diet==='meat'?'bite':'nibble',e,.39,speed*.92,14)
        this.play(w,'nibble',e,.28,speed,11,.59)
        if(a.kind==='brachio')this.play(w,'twig',e,.37,.73,16,.21)
        break
      case 'drink':case 'fish':
        this.play(w,'bubbles',e,.225,speed,13)
        this.play(w,'drip',e,.11,speed*.78,11,.61)
        break
      case 'wing':this.play(w,'wings',e,power*.3,.84,11);break
      case 'stroke':
        // The planted step already carries the weight of the animal.
        // Only a swimming tail stroke needs a separate sound.
        if(e.foot==null&&power>.27)this.play(w,'water',e,.101*power,.892+.114*power,9)
        break
      case 'splash':this.play(w,'water',e,.32*power,1.22,13);break
      case 'twig':case 'rustle':this.play(w,e.type,e,.18*power,speed,9);break
      case 'thunder':this.play(w,'thunder',e,.78,.85,430);break
      case 'sniff':this.play(w,'sniff',e,.16,speed,12,0,a);break
    }
  }

  private background(w:World,t:number,dt:number){
    const a=w.playerAnimal,ear=this.ear,dir=this.forward
    const {x,z}=ear
    const y=ground(x,z)
    const h=Math.max(0,ear.y-y)
    const v=w.weather
    const water=surface(x,z,w.time,v.flood)
    const shore=riverZ(x)
    const river=Math.max(.97-smooth(5,38,Math.abs(shore-z)),smooth(168,222,x),smooth(.8,-.4,y))
    const damped=smooth(52,1,h)
    const pan=Math.sign(shore-z)*dir.x*smooth(0,10,Math.abs(shore-z))
    const wind=-dir.z*v.windX+dir.x*v.windZ
    const dFalls=Math.hypot(fallsX-x,riverZ(fallsX)-z)
    this.submerged=damp(this.submerged,smooth(.01,-.19,ear.y-water),15,dt)
    this.focus=w.observer?0:a.focus
    const overhead=!w.observer&&a.air
    const low=1-smooth(.6,6.2,h)
    const density=cover(x,z)
    const shield=v.rain>.01?protection(w,ear):0
    if(!this.beds.wind)this.loop('wind',this.sample('wind'),.76)
    if(v.rain>0&&!this.beds.rain)this.loop('rain',this.sample('rain'),1.03)
    this.ambience('shore',river*damped*.138,pan*.45,4700+damped*6400)
    this.ambience('trees',(.35+.37*density+.14*low)*damped*(1-.76*v.rain),-.15*wind,5900+low*7300)
    const slip=overhead?clamp(Math.hypot(a.speed,a.vertical)*.072):0
    const rising=overhead?smooth(.66,3.28,a.lift):0
    this.ambience('wind',.029*v.wind+.109*slip+.062*rising,wind*.42-.23*rising*a.bank,840+v.wind*670+2120*slip+1210*rising)
    this.ambience('rain',v.rain*(.29-.06*density)*(1-.461*shield),wind*.17,9200-3640*shield)
    this.ambience('falls',.29/(1+(dFalls/30)**2),dir.z*(x-fallsX)/Math.max(1,dFalls),2700)
    const point=(width:number)=>{
      const x=ear.x+width*(this.rng()-.5),z=ear.z+width*(this.rng()-.5)
      return {x,z,y:ground(x,z)+.48}
    }
    if(t>this.nextInsect){
      const p=point(39)
      const danger=w.animals.some(b=>b.alive&&b.species.diet==='meat'&&Math.hypot(b.x-p.x,b.z-p.z)<7+b.motion)
      if(!danger&&v.rain<.35&&p.y>.43)this.play(w,'insect',p,.048,.63+.61*this.rng(),10)
      this.nextInsect=t+.18+this.rng()*(1.71+v.light)
    }
    if(t>this.nextDrop){
      const p=point(21)
      if(v.wet>.3&&p.y>.11)this.play(w,'drip',p,.082,.65+.73*this.rng(),9)
      this.nextDrop=t+.354+1.54*this.rng()
    }
    if(t>this.nextGust){
      this.play(w,'gust',point(34),v.wind*.053,.71+.53*this.rng(),14)
      this.nextGust=t+2.6+this.rng()*5
    }
    if(w.observer||!a.alive)return
    const rate=clamp((a.species.voice/59)**.53,.61,1.73)/Math.sqrt(a.size)
    if(t>this.nextRustle){
      if(a.motion>.27&&a.y>.27&&!a.air)this.play(w,'rustle',a,.04+.15*cover(a.x,a.z),rate,10)
      this.nextRustle=t+.21+1.03*this.rng()
    }
    if(t>this.nextSniff&&this.focus>.44){
      this.play(w,'sniff',a,a.kind==='para'||a.species.diet==='fish'?.069:.17,rate,13,0,a)
      this.nextSniff=t+2.85
    }
    if(t>this.nextSense&&this.focus>.7&&a.scentTarget){
      this.play(w,a.species.diet==='fish'?'bubbles':'rustle',a.scentTarget,a.kind==='para'?.109:a.species.diet==='fish'?.126:.27,1.113,25)
      this.nextSense=t+1.29+this.rng()
    }
    if(t>this.nextPulse&&a.vitality<.28){
      this.play(w,'pulse',ear,.155,rate*1.2,15)
      this.nextPulse=t+.76
    }
    if(t>this.nextWash&&a.swim>.5&&a.motion>.27){
      this.play(w,'water',a,.245,.83*rate,11)
      this.nextWash=t+.54
    }
  }

  update(w:World,cam:PerspectiveCamera,events:Signal[]){
    if(!this.ctx||this.ctx.state==='closed')return
    const t=this.ctx.currentTime
    this.ear.copy(cam.position)
    cam.getWorldDirection(this.forward)
    for(const e of events)this.event(w,e)
    const dt=t-this.lastUpdate
    if(dt<.031)return
    this.lastUpdate=t
    this.attention*=Math.exp(-1.43*Math.min(dt,.1))
    for(let i=this.voices.length-1;i>=0;i--){
      const v=this.voices[i]
      if(v.held&&!v.held.grip||v.chewing&&v.chewing.action!=='eat'){
        v.level=0
        v.until=Math.min(v.until,t+.21)
        v.held=undefined
        v.chewing=undefined
      }
      if(t>v.until+.1){
        v.node.gain.disconnect()
        v.node.source.disconnect()
        this.voices.splice(i,1)
      }else this.orient(v,w,t)
    }
    this.background(w,t,dt)
  }
}
