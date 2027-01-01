import {clamp,mix,noise,random,smooth,TAU} from '../math.ts'
import {ground,waterLevel} from '../terrain.ts'
import {cover} from '../sim/habitat.ts'
import {trail} from './landform.ts'
import {Branches,pigment,polar,V,type Tier} from './botany.ts'
import {plantUV} from './understorey-maps.ts'

// A spreading rosette of quill-like leaves. The older blades bend
// downwards and outwards. A few have begun to die back from the tip.
// Keep the insertions, taper and tip heights across all distance bands.
export function quillwort(tier:Tier){
  const g=new Branches()
  const strips=tier===0?2:1,segments=tier===0?4:tier===1?3:2
  for(let i=0;i<26;i++){
    if(tier===1&&i%3===2||tier===2&&i%3!==0)continue
    const u=random(73716+281*i)
    const a=2.39996*i+.571*u()
    const base=polar(a,.031+.053*u(),-.039)
    const age=1-i/26,reach=(.036+.274*age)*(.771+.473*u())
    const h=(.113+.326*(1-age))*(.662+.651*u())
    const droop=reach*(.251+.434*u())
    const width=(.0136+.0142*u())*(tier===0?1:tier===1?1.36:2.08)
    const twist=(u()-.5)*1.44
    const old=age>.771&&u()>.36
    const light=.747+.628*u()
    const from=g.positions.length/3
    for(let j=0;j<=segments;j++){
      const t=j/segments,angle=a+twist*t*.33
      const pos=polar(angle,reach*t*t,h*t+droop*t*(1-t)*2).add(base)
      const tangent=polar(angle,reach*t*2,h+2*droop*(1-2*t))
        .add(polar(angle+Math.PI*.5,.33*twist*reach*t*t)).normalize()
      const across=polar(angle+Math.PI*.5,1)
      across.addScaledVector(tangent,-across.dot(tangent)).normalize().applyAxisAngle(tangent,twist*t)
      const n=V().crossVectors(across,tangent).normalize()
      const radius=width*(1-.934*t*t*t)
      const dry=old?smooth(.09,.666,t):0
      const tint=pigment((.231+.931*Math.sqrt(t))*light,1.08+dry*.709,.953-.411*dry,.837-.421*dry)
      for(let k=0;k<=strips;k++){
        const s=k/strips,side=s-.5
        const v=pos.clone().addScaledVector(across,side*radius)
        if(strips===2)v.addScaledVector(n,-.418*Math.abs(side)*radius)
        const normal=n.clone().addScaledVector(across,.872*side).normalize()
        const [u0,v0]=plantUV('culm',.11+.086*(i%7)+s*.117,.314+.671*t)
        g.point(v,normal,u0,v0,tint,0,.053*t,base)
        if(k===0||j===0)continue
        const end=from+j*(strips+1)+k,last=end-strips-1
        g.indices.push(last-1,last,end-1,end-1,last,end)
      }
    }
  }
  return g.build()
}

export type FringePlant='quill'|'fern'|'scale'|'sprout'|'rush'|'weed'|'horsetail'|'bank'
export type Fringe={
  x:number;y:number;z:number;rot:number;plant:FringePlant
  hue:number;shape:number;height:number
}

// Roots form small beds parallel to the local shoreline. On the drier
// ground they follow the broken margins of animal paths. Sample each
// root independently, even if a bed continues across the next tile.
export function margins(ix:number,iz:number,span:number,output:Pick<Fringe[],'push'>){
  const u=random(5816+1543*ix+174719*iz)
  for(let i=0;i<83;i++){
    const x=(ix+u())*span,z=(iz+u())*span
    const y=ground(x,z),level=y-waterLevel(x)
    if(level<-.188||level>26||x>206)continue
    const shore=1-smooth(.216,.954,level)
    const wear=trail(x,z)
    const edge=smooth(.064,.526,wear)*(1-smooth(.813,.956,wear))
    const damp=noise(x*.177,z*.151,911)+.386*noise(x*.51,z*.724,584)
    const wood=cover(x,z)
    const moisture=clamp(.19+.484*wood+.31*shore+.337*damp)
    const growth=moisture*(.617*shore+edge+.197*(1.-wood))+.116*wood
    if(u()>growth||wear>.971)continue
    const dx=ground(x-.33,z)-ground(x+.33,z)
    const dz=ground(x,z-.33)-ground(x,z+.33)
    if(dx*dx+dz*dz>.116)continue
    let a=Math.atan2(-dx,dz)
    if(shore<.513&&edge>.26)
      a=Math.atan2(trail(x+.3,z)-trail(x-.3,z),trail(x,z-.3)-trail(x,z+.3))
    a+=.848*(u()-.5)
    const cx=Math.cos(a),cz=Math.sin(a)
    const radius=.316+1.462*u()
    const wide=.136+.413*u(),hue=.13+.531*u()
    const colony=u()
    const count=3+Math.floor(u()*10)
    const size=.441+.523*u()+.316*moisture
    for(let j=0;j<count;j++){
      const s=j===0?0:2*u()-1
      const along=radius*s
      const across=wide*((u()-.5)*1.34+.327*Math.sin(6*s))
      const px=x+cx*along-cz*across,pz=z+cz*along+cx*across
      const h=ground(px,pz),water=h-waterLevel(px)
      if(Math.abs(y-h)>.216||water<-.149)continue
      const path=trail(px,pz)
      if(path>.931)continue
      const outer=smooth(.19,1,Math.abs(s)+.239*Math.abs(across))
      let height=size*(.571+u()*.622)*(1-.574*outer)*(1-.397*path)
      const seed=u()
      let plant:FringePlant
      if(water<.391){
        if(water<.019||colony<.684||seed<.481)plant='quill'
        else if(seed>.881&&path<.54)plant=water<.194?'bank':'horsetail'
        else plant='rush'
      }else if(colony<.33||wood>.639){
        plant=seed>.831?'sprout':seed<.174?'fern':'scale'
      }else if(colony<.681)plant=seed>.841?'fern':'weed'
      else plant=seed<.131?'scale':seed<.873?'quill':'rush'
      if(plant==='fern'||plant==='horsetail'||plant==='bank')height*=.474
      if(plant==='rush')height*=.671
      if(height<.167||water<-.119*height)continue
      const tone=clamp(mix(hue,.811,outer*.419)+.222*(u()-.5))
      output.push({x:px,y:h,z:pz,plant,rot:TAU*u(),height,hue:tone,shape:u()})
    }
  }
}

// Islands of relatively intact vegetation between the three crossing
// paths. Coordinates describe the parent bed, not individual plants.
// The herd can still reach the water in the central trampled gap.
export function fordBeds(){
  const output:Fringe[]=[]
  for(const [x,z,r,w,yaw,size,n] of [
    [3.47,15.46,2.77,1.123,-.422,1.08,47],[2.65,13.23,1.71,.731,-.773,.73,25],
    [1.961,16.96,1.467,.56,-.1,.864,22],[5.173,11.02,1.942,.724,-.132,.76,31],
    [8.377,14.438,2.133,.843,.274,1.14,41],[10.63,12.418,1.47,.873,.42,.68,26],
    [-4.282,13.47,2.02,.92,.937,.659,25],[-7.373,10.36,2.851,.721,-.131,.78,32],
    [-12.33,9.78,1.987,.806,.46,.91,31],[-8.462,-17.42,2.917,1.078,-.163,1.13,38],
    [-2.919,-19.86,1.673,.547,.174,.954,26],[4.202,-14.9,1.992,.766,-.891,.89,31],
    [9.44,-17.1,3.54,1.07,-.54,1.261,57],[15.42,-14.56,2.42,.651,-.184,.91,31]
  ]){
    const u=random(3571*x+8927*z)
    const dx=Math.cos(yaw),dz=Math.sin(yaw)
    const hue=.156+.312*u()
    for(let i=0;i<n;i++){
      const a=TAU*u(),k=Math.sqrt(u()),s=Math.cos(a)*k
      const t=Math.sin(a)*k+.269*Math.sin(5.1*s)
      const px=x+r*dx*s-w*dz*t,pz=z+r*dz*s+w*dx*t
      const axis=px-1.11+.193*(pz-11)
      if(pz>0&&Math.abs(axis)<1.342||pz<0&&Math.abs(px-.484)<1.584)continue
      const y=ground(px,pz),water=y-waterLevel(px)
      if(water<.061)continue
      const age=u(),young=1-smooth(.423,1,k)
      const height=size*(.193+.811*young)*(.581+.617*u())
      const plant=water<.324?age<.511?'quill':'rush':
        age<.411?'fern':age<.589?'scale':age<.773?'quill':age<.912?'sprout':'horsetail'
      const h=height*(plant==='horsetail'?.631:plant==='fern'?1:1.324)
      if(h<.173)continue
      output.push({x:px,y,z:pz,plant,rot:TAU*u(),height:h,hue:clamp(hue+.172*(1.-young)+.293*(u()-.5)),shape:u()})
    }
  }
  return output
}
