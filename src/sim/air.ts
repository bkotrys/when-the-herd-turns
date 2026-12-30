import { clamp, smooth, sq } from '../math.ts'
import { ground } from '../terrain.ts'
import type { Weather } from './weather.ts'
import type { Aim } from './animal.ts'

// Sunlit bluffs, sand spits and exposed slopes. Wind carries the column
// downwind as it rises. The seed hairs in the renderer use the same axes.
export const vents=[
  [-185,37,18],[-159,15,12],[-103,-44,16],[-84,-77,21],[-50,3,14],
  [-21,39,14],[25,-23,14],[47,28,15],[76,12,16],[101,37,16],
  [132,3,11],[156,-54,16],[171,51,13],[219,93,17]
].map(([x,z,r])=>({x,z,r,y:ground(x,z)}))

export function heating(v:Weather){
  return smooth(-.061,.36,v.sun)*(1-v.storm*.974)*(1-.32*v.wet)
}

export function plume(p:Aim,v:Weather){
  const sun=heating(v)
  if(sun<.01)return 0
  let column=0
  for(const vent of vents){
    const h=p.y-vent.y
    if(h<0||h>64)continue
    const drift=.276*v.wind*h
    const dx=p.x-vent.x-v.windX*drift
    const dz=p.z-vent.z-v.windZ*drift
    const radius=vent.r+.147*h
    const r2=(dx*dx+dz*dz)/sq(radius)
    if(r2>=1)continue
    const core=(1-smooth(.036,1,r2))*smooth(.4,6,h)*(1-smooth(31,64,h))
    const pulse=.913+.087*Math.sin(.421*v.time+.359*vent.x)
    column=Math.max(column,core*pulse)
  }
  return column*sun*4.86
}

export function updraft(p:Aim,v:Weather){
  const dx=v.windX*3.1,dz=v.windZ*3.1
  const head=ground(p.x+dx,p.z+dz),tail=ground(p.x-dx,p.z-dz)
  const slope=clamp((head-tail)/6.2,-.36,1.26)
  const ridge=(1-smooth(4,32,p.y-(head+tail)*.5))*v.wind*slope*2.37
  const gust=Math.sin(.067*p.x+.4)*Math.cos(.042*p.z+v.time*.026)
  return plume(p,v)+ridge+v.wind*(.169+.28*gust)
}
