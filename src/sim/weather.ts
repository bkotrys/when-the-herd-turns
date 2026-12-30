import { clamp, damp, mix, noise, smooth, TAU } from '../math.ts'

/** One shared clock drives the lighting, wind, footprints, water height and hearing. */
export class Weather {
  time=0
  windX=.88
  windZ=.25
  wind=.9
  travelX=0
  travelZ=0
  thunder=0
  boltX=0
  boltZ=-312
  rain=0
  wet=1
  storm=0
  flood=0
  flash=0
  sun=.18
  light=1
  azimuth=-.48
  day=0
  alarmAt=0
  thunderAt=0
  ash=0
  override?:number

  update(time:number,dt:number) {
    this.time=time
    const cycle=(time%990)/990
    const hour=TAU*(cycle+.014)
    this.day=Math.floor(time/990)
    this.sun=.15+.68*Math.sin(hour)
    this.light=smooth(-.21,.17,this.sun)
    this.azimuth=-.49+hour
    const front=(time+30)%359
    this.storm=this.override??smooth(125,170,front)*(1-smooth(213,268,front))
    this.rain=clamp(smooth(.4,.9,this.storm)*(.84+.21*noise(time*.074,8.4)))
    this.flood=damp(this.flood,.75*this.rain,.036,dt)
    this.wet=damp(this.wet,this.rain>.05?1:.05,this.rain>.05?.1:.005,dt)
    const theta=.25+noise(time*.014,77.1)*.84+Math.sin(time*.023)*.59
    this.windX=Math.cos(theta)
    this.windZ=Math.sin(theta)
    this.wind=(.93+noise(time*.17,.25)*.41+.14*Math.sin(time*.53))*mix(1,3.8,this.storm)
    this.travelX+=dt*this.wind*this.windX
    this.travelZ+=dt*this.wind*this.windZ
    this.thunder=Math.max(0,this.thunder-dt*.42)
    this.flash=Math.max(0,this.flash-dt*4.82)
    if(this.rain>.52 && time>this.alarmAt){
      this.flash=1
      this.boltX=237*noise(time*.453,912)
      this.boltZ=-290-51*noise(time*.72,39)
      this.alarmAt=time+16+11*(.5+.5*noise(time,127))
      this.thunderAt=time+Math.hypot(this.boltX,this.boltZ)/324
    }
    const t=time%690
    this.ash=smooth(443,472,t)*(1-smooth(515,572,t))
  }
}
