import {clamp} from './math.ts'

// Directional spectrum at the mouth of the river. Wavevectors are in
// radians per metre. Opposing lines set up shorter crossing seas along
// the cliffs. Resolve the dispersion relation once for the 8 m shelf.
function train(x:number,z:number,amplitude:number,offset:number){
  const k=Math.hypot(x,z)
  return {x,z,amplitude,offset,omega:Math.sqrt(9.81*k*Math.tanh(8*k))}
}
const long=[
  train(.227,.063,.193,.916),
  train(.301,-.094,.126,5.63),
  train(.402,.148,.073,3.54)
]
const short=[
  train(.637,-.192,.048,2.38),
  train(.756,.453,.039,4.14),
  train(-.472,.332,.031,.453)
]
const lines=[...long,...short]
const lip=.273,wind=.372,chop=.41
export const offshoreLift=.056*(1+chop)+lines.reduce((n,w)=>n+w.amplitude,0)*(1+wind)*(1+.5*lip)

export function surfHeight(x:number,z:number,t:number,flood:number,ripple:number){
  if(x<=185)return ripple
  const u=clamp((x-185)/72)
  let h=0
  for(const w of lines){
    const s=Math.sin(x*w.x+z*w.z+t*w.omega+w.offset)
    // Sharper crests and a longer trough, with zero mean displacement.
    h+=w.amplitude*(s+lip*(s*s-.5))
  }
  return ripple+u*u*(3-2*u)*(h*(1+wind*clamp(flood))+chop*ripple)
}

// Generate both water normals and vertex displacements from the same
// coefficients used by the animals, rain and wading simulation.
function waves(group:typeof long,label:string){
  const v=(key:keyof (typeof long)[number])=>'vec3('+group.map(w=>w[key].toFixed(9)).join(',')+')'
  return `
    vec3 ${label}(vec2 p,float t){
      vec3 kx=${v('x')},kz=${v('z')},a=${v('amplitude')};
      vec3 phase=p.x*kx+p.y*kz+t*${v('omega')}+${v('offset')};
      vec3 s=sin(phase);
      vec3 d=a*cos(phase)*(1.+${2*lip}*s);
      return vec3(dot(a,s+${lip}*(s*s-.5)),dot(d,kx),dot(d,kz));
    }
  `
}
export const oceanSource=waves(long,'rollers')+waves(short,'backwash')+`
  vec3 ocean(vec2 p,float t,vec3 ripple){
    if(p.x<=185.)return ripple;
    float u=clamp((p.x-185.)/72.,.0,1.);
    vec3 v=(rollers(p,t)+backwash(p,t))*(1.+${wind}*clamp(moisture.z,.0,1.))+${chop}*ripple;
    return ripple+v*(u*u*(3.-2.*u))+vec3(0.,v.x*u*(1.-u)/12.,0.);
  }
`
