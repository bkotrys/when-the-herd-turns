import { random, TAU } from '../math.ts'
import { Branches, atlasTile, pigment, polar, V, type Tier } from './botany.ts'

/** Geometry in the lowest 30 cm, visible between the taller shoots. The
 * drooping ends of the leaves are nearly stationary under the branches. */
export type LowPlant='scale'|'litter'|'sprout'|'caps'
export function tinyPlant(type:LowPlant,tier:Tier){
  const u=random({scale:458,litter:9101,sprout:1342,caps:7501}[type])
  const g=new Branches()
  const near=tier===0
  if(type==='scale'){
    // New green shoots emerge from a flat rosette of finger-like stems.
    for(let i=0;i<18;i++){
      const dir=i*2.381
      const outer=i<12
      const p=polar(dir,u()*.078,-.027)
      const q=polar(dir,.17+.247*u(),.067+u()*(outer?.117:.263))
      const width=.126+u()*.172
      const color=outer?pigment(.86+.24*u(),1.42,.951,.67):pigment(1.34+.316*u(),.882,1.197,.74)
      if(!near&&(i%3===2||tier===2&&i%3!==1))continue
      g.frond(i%3===0?4:5,p,q,width*(near?1:tier===1?1.128:1.56),.053,dir*.681,color,near?2:1,0,.33,.041,.016)
    }
  }else if(type==='litter'){
    for(let i=0;i<14;i++){
      const a=i*2.372,d=Math.sqrt(u())*.341
      const bearing=TAU*u()
      const p=polar(a,d,.019+u()*.021)
      const size=.064+.153*u()
      const tip=p.clone().add(polar(bearing,size,-.015+.025*u()))
      const curl=.009+.061*u()**1.8
      const tint=pigment(.64+u()*1.16,2.127+u()*.692,.642+.336*u(),.422)
      const angle=(u()-.5)*.728
      if(!near&&(i%3===1||tier===2&&i%3===2))continue
      const texture=i===0?1:i===6?4:i%3===1?9:6
      const width=size*(texture<5?.818:.517)*(near?1:tier===1?1.13:1.47)
      g.frond(texture,p,tip,width,curl,angle,tint,near?3:2,near?.156:0,.53,.003,.001,i%2===0)
    }
  }else if(type==='sprout'){
    for(let k=0;k<4;k++){
      const base=polar(k*2.37,.174*Math.sqrt(k),-.023)
      const count=k===0?10:7
      for(let j=0;j<count;j++){
        const angle=j*2.513+k*1.942+u()*.47
        const rise=j/count
        const radius=(.162+.119*u())*(1.-rise*.481)
        const height=(.038+.211*rise+.036*u())*(k===0?1:.73)
        const tip=polar(angle,radius,height).add(base)
        const curl=.043+.014*u()
        const variation=.241+u()*.994
        const leaf=pigment(.881+rise*.66,.93+.233*variation,1.12,.82+.265*variation)
        if(!near&&(j%3===2||tier===2&&j%3===1))continue
        g.frond(j%4===0?9:6,base,tip,radius*(near?.612:tier===1?.781:.943),curl,.53*Math.sin(angle),
          leaf,near?3:1,.17,.479,.03,.021,j%2===0)
      }
    }
  }else{
    // Round, stipitate fruiting bodies with an undercut rim. The colour of
    // the gills comes from the same material as the stem under a different tint.
    const [tu,tv]=atlasTile(7,.5,.5)
    for(let j=0;j<7;j++){
      const angle=j*2.397
      const radius=.058*(1-j/9)+.013*u()
      const p=polar(angle,.082*Math.sqrt(j),-.018)
      const tip=p.clone().add(polar(angle,.019,radius*1.991))
      if(tier===2&&j>4||tier===1&&j>5)continue
      const stalk=pigment(2.412,1.89,1.261,1.963)
      const hat=pigment(1.83,2.22+u()*.486,.812,.529)
      const sides=near?8:tier===1?5:4
      g.limb([p,tip],[radius*.253,radius*.151],sides,stalk,0)
      const rim=tip.clone().add(V(0,-radius*.117,0))
      g.limb([tip,rim],[radius*.14,radius],sides,stalk,0)
      g.limb([rim,tip.clone().add(V(0,radius*.326,0)),tip.clone().add(V(0,radius*.511,0))],
        [radius,radius*.67,.001],sides,hat,0)
    }
    for(let i=0;i<g.texcoords.length;i+=2){
      g.texcoords[i]=tu
      g.texcoords[i+1]=tv
    }
  }
  return g.build()
}
