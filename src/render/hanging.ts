import {random,smooth} from '../math.ts'
import {atlasTile,Branches,pigment,polar,V,type Tier} from './botany.ts'

// Clubmoss drapes over the lip of the stone. Each ribbon narrows and
// rolls along a continuous spine. Its upper nodes remain attached as
// the last tufts move in the wind.
export function hanging(tier:Tier){
  const g=new Branches()
  const near=tier===0,mid=tier===1
  const steps=near?10:mid?6:3
  const axes=near?2:1
  for(let i=0;i<14;i++){
    const u=random(7863+639*i)
    const a=2.381*i+.497*u()
    const base=polar(a,.031+.084*u(),-.073)
    const outer=polar(a,.141+.381*u(),.124+.267*u())
    outer.z+=.171
    if(near||i%3!==1&&(mid||i%2===0)){
      const tint=pigment(.734+.431*u(),.947,1,.731)
      g.frond(4,base,outer,.231+.167*u(),.143+.192*u(),.864*(u()-.5),tint,
        near?5:mid?3:2,near?.213:0,.51,.017,.041)
    }
    if(!near&&(mid?i%3===2:i%3!==0&&i!==13))continue
    // Isolate the strand generator so the same tendrils survive a cut.
    const p=random(5731+573*i)
    const left=(p()-.5)*.81,spread=.164+.284*p()
    const bare=.041+.109*p(),rise=.036+.133*p()
    const drop=.283+2.286*p()**1.93
    const width=(.089+.162*p())*(near?1:mid?1.26:1.72)
    const phase=7*p(),curve=.18*(p()-.5)
    const twist=(p()-.5)*1.651,roll=.443*(p()-.5)
    const point=(t:number)=>{
      const s=1.-(1.-t)**4
      return V(base.x+left*s+curve*t+.021*Math.sin(t*7+phase)*t,
        base.y+rise*s+.117*Math.sin(t*3.07)-drop*t*t,
        base.z+spread*s+bare*t+.031*(Math.sin(t*8+phase)-Math.sin(phase)))
    }
    const root=point(0)
    const start=g.positions.length/3,colour=.734+.427*p()
    for(let j=0;j<=steps;j++){
      const t=j/steps,pos=point(t)
      const tangent=point(t+.001).sub(point(t-.001)).normalize()
      const across=V(1,0,0).addScaledVector(tangent,-tangent.x).normalize()
      across.applyAxisAngle(tangent,roll+t*twist)
      const n=V().crossVectors(across,tangent).normalize()
      const fan=width*(.436+.657*smooth(.0,.225,t))*(1.-.938*smooth(.296,1,t))
      const tint=pigment(colour*(.49+.54*smooth(.028,.41,t)),1.12,1.204,.748)
      for(let k=0;k<=axes;k++){
        const side=k/axes-.5
        const radial=pos.clone().addScaledVector(across,side*fan)
        if(near)radial.addScaledVector(n,-.244*Math.abs(side)*fan)
        const normal=n.clone().addScaledVector(across,side*.457).normalize()
        const [u0,v0]=atlasTile(5,k/axes,t)
        g.point(radial,normal,u0,v0,tint,.0,.054*t*t,root)
        if(!k||!j)continue
        const end=start+j*(axes+1)+k,last=end-axes-1
        g.indices.push(last-1,last,end-1,end-1,last,end)
      }
    }
    // A few shorter, leafy side sprays break up the hanging silhouettes.
    if(near||mid&&i%2===0)for(let k=0;k<3;k++){
      const high=.077+k*.164+.186*p()
      const start=point(high)
      const side=k%2?-1:1
      const end=start.clone().add(V(side*(.071+.073*p()),-.091-.218*p(),.113*p()))
      const first=g.positions.length
      g.frond(k===2?5:4,start,end,.074+.051*p(),.043,side*.36,pigment(.961,1.13,1.18,.79),
        near?3:1,.0,.413,0,.026)
      for(let j=first;j<g.positions.length;j+=3){
        g.arms[j]=g.positions[j]-root.x
        g.arms[j+1]=g.positions[j+1]-root.y
        g.arms[j+2]=g.positions[j+2]-root.z
        g.motion[j/3*2+1]+=.054*high*high
      }
    }
  }
  return g.build()
}
