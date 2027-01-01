import type {World} from './world.ts'
import type {Animal} from './animal.ts'
import {cover} from './habitat.ts'
import {angle,bearing,distance} from '../math.ts'

export function visible(w:World,observer:Animal,other:Animal) {
  const d=distance(observer,other)
  if(d>57 || (d>5 && Math.abs(angle(bearing(observer,other)-observer.yaw))>2.04))return false
  if(other.kind==='raptor'&&d>9&&other.motion<1.6&&cover(other.x,other.z)>.52)return false
  return !w.habitat.blocked(observer,observer.eye,other,other.eye*.55+other.y*.45)
}

export function perceived(w:World,a:Animal,b:Animal,d:number) {
  const smell=((a.x-b.x)*w.weather.windX+(a.z-b.z)*w.weather.windZ)/Math.max(d,.01)
  if(smell>.8 && d<(a.species.diet==='meat'?23:11)*(1-w.weather.rain*.48))return true
  const loudness=b.noise*Math.min(1.3,Math.sqrt(b.radius))*Math.max(.24,1-w.weather.rain*.56-w.weather.thunder*.71)
  if(d<3+36*loudness) return true
  return visible(w,a,b)
}
export function remember(w:World,a:Animal,b:Animal){
  a.interest=b.id
  a.memory.x=b.x
  a.memory.z=b.z
  a.seenAt=w.time
}
