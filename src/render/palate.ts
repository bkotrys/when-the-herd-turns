import * as T from 'three'
import {smooth,TAU} from '../math.ts'
import type {Surface} from './anatomical-surface.ts'

// Landmarks on the lower dental arcade in the open bind pose. The tongue
// is attached along its length. Its base and tip stay inside the tooth rows.
function bed(z:number){
  const u=z-3.59
  return 4.731-.547*u-.054*u*u
}
function vault(z:number){
  const u=z-3.57
  return 4.801-.116*u-.077*u*u
}

// Negative UV intervals separate these continuous surfaces from eyelids,
// upper and lower lips, and enamel in the shared soft tissue material.
export function palate(s:Surface){
  const head=s.joint('Head'),jaw=s.joint('Jaw')
  const colour=new T.Color('#51292a')
  s.patch(44,23,(_i,_j,u,v)=>{
    const z=3.468+.848*u
    const a=4.18*(v-.5)
    const w=.135-.064*smooth(.398,.98,u)-.04*smooth(.893,1,u)
    const x=w*Math.sin(a)
    const span=smooth(0,.224,u)*(1-smooth(.805,1,u))
    const fold=.0047*Math.sin(56*u-3.1*Math.abs(a)+Math.sin(a*4.9))
    const mid=Math.exp(-24*a*a)
    const y=bed(z)+.014+fold-.008*mid-(.123-.052*u)*(1-Math.cos(a))
      -.052*(1-smooth(.031,.166,u))-.045*smooth(.884,1,u)
    const p=new T.Vector3(x,y,z)
    const open=p.clone()
    open.y+=span*(.053-.009*mid+.011*Math.sin(u*11+.28))*Math.max(0,Math.cos(a))
    open.x+=.004*span*Math.max(0,Math.cos(a))
    s.point(p,colour,-5-u,v,jaw,0,0,undefined,open)
  },true)
  // Soft palate with transverse folds and an open channel in the middle.
  s.patch(44,18,(_i,_j,u,v)=>{
    const z=3.486+1.061*u,k=2*v-1
    const x=(.214-.118*smooth(.36,1,u))*k
    const ripple=.012*Math.sin(u*72+2.9*Math.abs(k)+.51*Math.sin(16*u))
    const root=smooth(0,.16,u)*(1-smooth(.84,1,u))
    const y=vault(z)+.051*k*k+.013-root*(.037+ripple-.011*Math.exp(-62*k*k))
    s.point(new T.Vector3(x,y,z),colour,-7-u,v,head)
  })
  // The gum rises toward each tooth socket. Follow the measured taper of
  // both rows and round back into the existing jaw at either end.
  for(const side of [-1,1])for(const lower of [false,true]){
    s.patch(56,10,(_i,_j,u,v)=>{
      const z=lower?3.533+.788*u:3.481+.986*u
      const axis=lower?.18-.077*u:.224-.05*u-.056*smooth(.8,1,u)
      const angle=(v-.5)*Math.PI*1.35
      const edge=lower?.027:.036
      const wave=Math.cos((u*(lower?9.6:11.2)+.18*Math.sin(u*9))*TAU)
      const width=edge*(.91+.097*wave)
      const x=side*(axis+width*Math.sin(angle))
      const outside=(1-smooth(0,.071,u))+smooth(.864,1,u)
      let y=(lower?bed(z)-.075+.029*u:vault(z)+.034)
      y+=(lower?1:-1)*(.027*Math.cos(angle)+wave*.007-(lower?.034:.069)*outside)
      s.point(new T.Vector3(x,y,z),colour,-9-u,v,lower?jaw:head)
    },(side>0)===lower)
  }
  // Fine wet threads at the hinged end, tapered under tension. Each end
  // is wholly attached to one gum. They shorten as the mouth closes.
  for(const [x,z,width,drift] of [[.157,3.737,.00265,.009],[-.141,3.867,.00219,-.009],[.117,3.958,.00169,.007]]){
    s.patch(14,6,(_i,_j,u,v)=>{
      const f=4*u*(1-u),phi=v*TAU
      const r=width*(.76+2.57*(1-f)**4)
      const along=z+.008*f-.041*u+.012*Math.sin(5.1*u)*f
      const y=T.MathUtils.lerp(vault(z),bed(z)-.047,u)
      const p=new T.Vector3(x+drift*f+r*Math.cos(phi),y,along+r*Math.sin(phi))
      const open=p.clone()
      open.x-=r*.35*f*Math.cos(phi)
      open.z-=.026*f+r*.35*f*Math.sin(phi)
      s.point(p,colour,-11-u,v,head,jaw,u,undefined,open)
    })
  }
}

export const mucosa=`
  if(zone>1.5&&vMembrane.x< -4.5){
    float cell=-vMembrane.x;
    float t=fract(cell);
    float v=vMembrane.y;
    float central=abs(v-.5);
    float ridge=band(38.*(central+.009*speck));
    float bands=sin(t*82.+4.*central+1.43*sin(t*9.));
    float pit=clamp(.721+.57*speck+.61*seam+.114*bands,.13,1.31);
    float edge=smoothstep(.03,.76,t);
    vec3 gum=mix(vec3(.033,.006,.008),vec3(.121,.035,.03),edge);
    if(cell<6.5){
      gum=mix(vec3(.076,.014,.013),vec3(.186,.059,.054),t);
      gum*=1.-.478*ridge;
      gum*=1.-.38*smoothstep(.19,.331,central);
    }else if(cell<8.5){
      gum*=.63+.149*bands;
    }
    if(cell>10.5){
      gum=vec3(.211,.143,.092)*(.68+.32*grain);
    }
    diffuseColor.rgb=gum*pit;
    height=.164*speck+.222*seam-.144*ridge;
    organic=0.;
    reliefMix=0.;
    friction=cell>10.5?-.44:-.245+.048*speck;
  }
`
