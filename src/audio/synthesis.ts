import { clamp, random, smooth, TAU } from '../math.ts'

/** Small deterministic pressure transients for footsteps, water and weather.
 * Each is built once and transposed for mass and effort at playback. */
export const timbres=['wind','mud','stone','leaf','water','breath','crest','contact','chuff','rattle','snarl',
  'wings','nibble','bubbles','insect','rustle','pulse','gust','call','sniff','drip','gulp','twig','hit','bite','rain','thunder','wood'] as const
export type Timbre=typeof timbres[number]
export const rate=24000

class Layer {
  samples:Float32Array
  rng:()=>number
  constructor(seconds:number,seed:number){
    this.samples=new Float32Array(Math.ceil(seconds*rate))
    this.rng=random(seed)
  }
  /** One short pressure wave with exponential frequency and energy decay. */
  knock(start:number,hz:number,low:number,decay:number,volume:number){
    const first=Math.floor(start*rate)
    const n=Math.min(this.samples.length-first,Math.ceil(decay*rate*7))
    let phase=0,amp=volume
    const fall=Math.exp(-1/(rate*decay))
    let hzChange=hz-low
    for(let i=0;i<n;i++){
      phase+=(low+hzChange)*TAU/rate
      hzChange*=fall*fall
      this.samples[first+i]+=Math.sin(phase)*amp*Math.min(1,i*.018)
      amp*=fall
    }
  }
  /** A filtered turbulent burst. Low and high are the two corner frequencies. */
  air(start:number,seconds:number,volume:number,low:number,high:number,attack=.14,slope=2){
    let h=0,l=0
    const a=1-Math.exp(-TAU*low/rate),b=1-Math.exp(-TAU*high/rate)
    const first=Math.floor(start*rate),length=Math.ceil(seconds*rate)
    const count=Math.min(length,this.samples.length-first)
    for(let i=0;i<count;i++){
      const n=this.rng()*2-1
      l+=a*(n-l)
      h+=b*(n-h)
      const t=i/length
      const env=t<attack?t/attack:((1-t)/(1-attack))**slope
      this.samples[first+i]+=(h-l)*volume*env
    }
  }
  grains(n:number,start:number,width:number,lo:number,hi:number,volume:number,life:number){
    for(let i=0;i<n;i++){
      const t=this.rng()**1.4
      const f=lo+(hi-lo)*this.rng()
      const v=volume*(1-t*.84)*(.25+.75*this.rng())
      this.knock(start+t*width,f*1.35,f,life*(.5+this.rng()),v)
    }
  }
  stream(wet:boolean){
    let low=0,h=0,edge=0
    const n=this.samples.length
    for(let i=0;i<n;i++){
      const v=2*this.rng()-1
      low+=.005*(v-low)
      h+=.071*(v-h)
      edge+=.44*(v-edge)
      this.samples[i]=wet?(edge-h)*.51+(v-edge)*.12:h-low+.042*edge
    }
    if(wet) for(let j=0;j<390;j++){
      const at=this.rng()*(n/rate-.09)
      this.air(at,.024+.045*this.rng(),.13+.14*this.rng(),1320,5530,.058)
    }
    // Fade the last few milliseconds to the same zero crossing as the first.
    for(let i=0;i<80;i++){
      this.samples[i]*=i/80
      this.samples[n-1-i]*=i/80
    }
  }
  normalise(level:number){
    let top=.001
    for(const n of this.samples)top=Math.max(Math.abs(n),top)
    const gain=level/top
    for(let i=0;i<this.samples.length;i++)this.samples[i]*=gain
    return this.samples
  }
}

/** A rounded hoof compresses material, a smaller impact follows, then grains
 * return. In the water the pressure drop excites many short bubble resonances. */
function impact(layer:Layer,name:Timbre){
  const wet=name==='water'||name==='mud'
  const stone=name==='stone'
  layer.knock(.004,stone?131:96,stone?63:42,.079,wet?.79:.96)
  layer.knock(.029,69,34,.105,.42)
  layer.air(.002,.31,2.38,29,stone?436:223,.089,2.4)
  layer.air(.012,.19,1.08,161,620,.21)
  if(name==='water'){
    layer.air(.018,.63,.94,520,4870,.059,3)
    layer.air(.05,.81,.62,251,2054,.18)
    layer.air(.27,.64,.27,1324,5317,.24,2.19)
    layer.grains(56,.035,.68,390,3160,.31,.013)
    layer.grains(19,.14,.51,98,472,.29,.012)
  }else if(name==='mud'){
    layer.air(.043,.23,.7,450,1760,.11)
    layer.air(.121,.34,.45,324,1480,.41)
    layer.grains(37,.05,.28,290,1820,.134,.009)
    layer.grains(6,.13,.19,129,495,.18,.013)
  }else {
    layer.grains(stone?31:17,.031,.24,stone?518:210,stone?3780:1280,.24,.007)
    for(let n=0;n<11;n++)layer.air(.01+layer.rng()*.218,.06+layer.rng()*.15,
      stone?.27:.45,993,stone?4700:6600,.075)
  }
}

// A noisy valve drives two air paths. Delay and damping control the
// resonant peaks. Lengths and vocal gestures here are artistic choices.
function voice(layer:Layer,type:'crest'|'contact'|'chuff'|'rattle'|'snarl'){
  const long=type==='crest',resonant=long||type==='contact'
  const short=type==='chuff',rasp=type==='snarl'
  const origin=layer.rng()
  const main=resonant?Math.floor(248+origin*12):short?172:rasp?119:184
  const side=Math.round(main*(resonant?.436:short?.736:rasp?.58:.684))
  const passage=new Float32Array(main),throat=new Float32Array(side)
  let a=0,b=0,rough=0,tremble=0,phase=0,pressure=0,noise=0,larynx=0,low=0
  const n=layer.samples.length
  for(let i=0;i<n;i++){
    const u=i/n,t=i/rate
    const air=2*layer.rng()-1
    noise+=.491*(air-noise)
    rough+=.094*(air-rough)
    tremble+=.0047*(air-tremble)
    const pattern=resonant?1-.476*Math.exp(-52*(u-.516)**2)-.112*Math.sin(16.6*t+.42*origin):1
    const breath=smooth(.008,.139,u)*(1-smooth(.553,.961,u))*pattern
    const pull=smooth(.029,.236,u)*(1-smooth(.471,.817,u))
    const strain=Math.sin(t*23.88+origin*6+.68*Math.sin(t*7.31))
    let hz=(resonant?62+42*pull+6*strain*(1-pull)-14*smooth(.28,.616,u)+10*Math.sin(11.9*u+origin):short?47+17*breath:rasp?39+31*pull:59+26*pull)
    hz*=1+.34*tremble+rough*(resonant?.09:.311)+.026*strain
    phase+=TAU*hz/rate
    const valve=Math.max(0,Math.sin(phase)+.23*Math.sin(2*phase))
    const split=Math.sin(phase*.501+2.8*tremble)
    const grain=(resonant?.228:short?.513:rasp?.36:.247)*split
    const buzz=valve*(.86+.125*strain+grain+.41*rough)
    pressure+=.071*(buzz-pressure)
    const source=(buzz-pressure+rough*(resonant?.472:.615)+noise*(rasp?.216:.057))*breath
    a+=.371*(passage[i%main]-a)
    b+=.512*(throat[i%side]-b)
    passage[i%main]=Math.tanh(source*.706+a*(resonant?.929:.747))
    throat[i%side]=Math.tanh(.53*source-b*.763)
    larynx+=.042*(source-larynx)
    low+=.032*(split*breath-low)
    const rumble=short?.68:rasp?.52:resonant?.126:.27
    const result=a+.41*b+.44*larynx+rumble*low+source*.192
    layer.samples[i]=result*(1-smooth(.955,1,u))
  }
  if(resonant){
    layer.air(.002,n/rate*.32,.61,133,2613,.343,1.08)
    layer.air(n/rate*.385,n/rate*.59,.52,127,1841,.372,2.1)
  }
  layer.air(.015,n/rate*.41,.24,212,1592,.41,1.53)
  layer.air(n/rate*.455,n/rate*.522,.541,127,807,.51,1.931)
}

const duration:Partial<Record<Timbre,number>>={
  crest:2.86,contact:1.55,chuff:1.84,rattle:2.32,snarl:2.23,
  wind:3.71,rain:5.09,thunder:5.4,breath:1.55,call:2.4,water:1.05,wings:.76,gust:2.85
}

export function samples(name:Timbre,variant:number){
  const layer=new Layer(duration[name]??.84,14989+name.length*4385+variant*1453)
  const r=layer.rng
  switch(name){
    case 'wind':case 'rain':layer.stream(name==='rain');break
    case 'crest':case 'contact':case 'snarl':case 'chuff':case 'rattle':
      voice(layer,name)
      break
    case 'stone':case 'mud':case 'leaf':case 'water':impact(layer,name);break
    case 'wood':
      layer.knock(.004,164+30*r(),65,.067,.9)
      layer.knock(.013,314,178,.047,.42)
      layer.air(.004,.24,1.7,108,563,.087,2.1)
      layer.air(.031,.28,.84,379,1420,.31,2.6)
      layer.grains(15,.028,.25,411,2640,.212,.013)
      break
    case 'hit':
      layer.knock(.007,193,49,.127,1)
      layer.air(.004,.45,3.8,46,630,.035,3)
      layer.air(.024,.23,1.26,341,1458,.097,3)
      layer.knock(.055,140,38,.103,.58)
      layer.grains(11,.019,.106,332,1358,.32,.017)
      break
    case 'twig':
      layer.knock(.002,924,470,.033,.42)
      layer.air(.003,.128,1.52,293,3601,.045)
      layer.grains(23,.011,.28,431,3821,.26,.007)
      layer.air(.092,.42,.3,431,3431)
      break
    case 'bubbles':case 'drip':{
      const brief=name==='drip'
      // Softly damped air pockets, each with its own lifetime. A large
      // linear pitch sweep here can sound like an identical bird on every sip.
      for(let j=0;j<(brief?6:111);j++){
        const p=r()**1.84
        const hz=(brief?815:253)+r()**1.9*(brief?1682:2928)
        const gain=(1-p*.754)*(.088+.16*r())
        layer.knock(.002+p*(brief?.081:.579),hz*(.87+.09*r()),hz,
          (.004+.011*r())*clamp(940/hz,.42,1.121),gain)
      }
      layer.air(.003,brief?.112:.653,.451,460,5940,.061)
      if(!brief){
        layer.air(.071,.737,1.06,82,1064,.14)
        layer.air(.032,.38,.57,1040,3816,.318)
      }
      break
    }
    case 'gulp':{
      layer.knock(.031,85,54,.054,.31)
      layer.air(.002,.368,1.412,59,456,.124)
      layer.air(.168,.554,1.559,84,441,.244)
      layer.air(.152,.364,.326,446,2210,.208)
      layer.grains(24,.07,.29,121,468,.217,.015)
      layer.knock(.137,195,100,.037,.24)
      layer.knock(.218,84,61,.067,.241)
      break
    }
    case 'insect':
      for(let k=0;k<4;k++){
        layer.knock(.049*k+0.001,5320,4920,.018,.56)
        layer.knock(.049*k+0.002,3950,3800,.025,.32)
        layer.air(.049*k,.04,.5,3865,5343)
      }
      break
    case 'rustle':case 'nibble':
      for(let k=0;k<16;k++)layer.air(r()*.47,.041+r()*.3,.16+r()*.31,990,4500+r()*3300,.16)
      layer.air(.015,.64,.47,340,1850,.29)
      if(name==='nibble'){
        layer.grains(22,.003,.29,166,1908,.19,.008)
        layer.knock(.082,263,72,.067,.36)
        layer.air(.21,.29,.47,292,1842,.095)
      }
      break
    case 'bite':
      layer.air(.003,.13,1.27,123,3400,.031)
      layer.air(.015,.27,2.38,95,840,.079)
      layer.knock(.015,174,55,.094,1)
      layer.grains(18,.014,.19,296,2240,.21,.012)
      break
    case 'breath':case 'sniff':{
      const t=name==='sniff'?.36:1.12
      layer.air(.002,t,.97,138,941,.43,1.42)
      layer.air(.056,t*.78,.38,1208,3055,.28)
      layer.air(.041,t*1.14,1.89,92,251,.31,1.22)
      if(name==='breath'){
        layer.air(.34,.98,.44,271,797,.12)
        for(let i=0;i<32;i++)layer.knock(.22+i*.021,96,59,.023,.088*Math.sin(i/32*Math.PI))
      }
      break
    }
    case 'wings':
      layer.air(.001,.49,2.8,49,286,.3,1.82)
      layer.air(.029,.45,.82,140,1092,.34)
      layer.air(.051,.28,.18,1378,5152,.31)
      layer.knock(.133,120,59,.043,.31)
      break
    case 'pulse':
      layer.knock(.007,108,38,.081,.88)
      layer.knock(.149,85,41,.062,.5)
      break
    case 'gust':layer.air(.001,2.77,1.1,207,1447,.43);break
    case 'call':{
      // Subharmonic reinforcement of a large animal's vibrating throat.
      let phase=0,grit=0
      for(let i=0;i<layer.samples.length;i++){
        const t=i/rate
        const env=clamp(t/.23)*clamp((2.29-t)/1.07)
        grit=.962*grit+(r()-.5)*.084
        phase+=TAU*(44+14*Math.sin(t*2.9)+3*Math.sin(13*t)+29*grit)/rate
        const pulse=Math.sin(phase)+.63*Math.sin(2.07*phase+grit)+.3*Math.sin(3*phase+4*grit)
        layer.samples[i]=Math.tanh(pulse*1.14+grit)*env*(.81+.19*Math.sin(t*44.7))
      }
      layer.air(.16,1.6,1.9,103,718,.31,1.02)
      break
    }
    case 'thunder':
      layer.air(.01,2.47,6.1,26,238,.025,1.75)
      layer.air(.002,.59,1.21,225,2221,.063,3)
      for(let i=0;i<8;i++){
        const t=r()*2.68
        layer.air(t,1.45+r()*1.34,5.4*(1-t/3),18,137,.108,1.99)
        layer.knock(t,85,28,.274,.51)
      }
      break
  }
  return layer.normalise(.88)
}
