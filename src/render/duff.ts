import {plantUV} from './understorey-maps.ts'
import { random, TAU } from '../math.ts'
import { Branches, pigment, polar, V, type Tier, type Vec } from './botany.ts'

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
    for(let j=0;j<7;j++){
      const angle=j*2.397
      const radius=.058*(1-j/9)+.013*u()
      const p=polar(angle,.082*Math.sqrt(j),-.018)
      const tip=p.clone().add(polar(angle,.019,radius*1.991))
      if(tier===2&&j>4||tier===1&&j>5)continue
      fruit(g,p,tip,radius,tier,j,u())
    }
  }
  return g.build()
}

// Follow the section from the stem across the gills and around the
// rolled edge of the cap. Duplicate the rim only at the two UV charts.
// The irregular outline, tilt and surface normals match across it.
function fruit(g:Branches,p:Vec,tip:Vec,r:number,tier:Tier,seed:number,tone:number){
  const n=tier===0?20:tier===1?10:6
  const phi=seed*1.813,age=.5+.46*Math.cos(phi)
  const base=tip.clone().lerp(p,.51).add(polar(phi,.071*r))
  g.stalk('stem',[p,base,tip],[.238*r,.139*r,.158*r],tier===0?11:6,pigment(1.91,1.12,1.,.876),0)
  const fat=.826+.224*age
  const rise=.776+.232*(1.-age)
  const cap=pigment(1.291+.84*tone,1.128,1.08+.261*age,.766+.249*age)
  const fins=pigment(1.447,1.08,1,.85)
  // Radius, height from the collar, position on the texture.
  const profile=[
    [.123,-.039,0],[.433,-.117,.326],[.894,-.192,.891],[.984,-.186,1],
    [1,-.128,.074],[.946,.116,.274],[.769,.371,.48],
    [.572,.543,.65],[.311,.614,.802],[.123,.628,.91],[0,.62,1]
  ]
  function sample(i:number,j:number){
    const a=TAU*(j%n)/n
    const [x,y]=profile[i]
    const flute=.036*Math.sin(a*3+phi)+.016*Math.cos(a*7-phi)
    const w=x*fat*(1+flute)
    const arc=y*rise+w*(.107*Math.sin(a+phi)+flute*.918*x)
    return tip.clone().add(polar(a,w*r,arc*r))
  }
  const rings=tier===0?[0,1,2,3,4,5,6,7,8,9,10]:tier===1?[0,1,3,4,5,7,8,10]:[0,3,5,7,10]
  for(const top of [false,true]){
    const rows=rings.filter(i=>top?i>=3:i<=3)
    const from=g.positions.length/3
    for(const [row,i] of rows.entries())for(let j=0;j<=n;j++){
      const pos=sample(i,j)
      const along=sample(Math.min(10,i+1),j).sub(sample(Math.max(0,i-1),j))
      const around=sample(i,j+1).sub(sample(i,j+n-1))
      const normal=i===10?V(0,1,0):around.cross(along).normalize()
      const v=top&&i===3?0:profile[i][2]
      const [u0,v0]=plantUV(top?'cap':'gills',j/n,v)
      g.point(pos,normal,u0,v0,top?cap:fins,0,0)
      if(!row||!j)continue
      const k=from+row*(n+1)+j,l=k-n-1
      g.indices.push(l-1,l,k-1)
      if(i!==10)g.indices.push(k-1,l,k)
    }
  }
}
