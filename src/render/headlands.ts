import * as T from 'three'
import {clamp,noise,random,smooth,TAU} from '../math.ts'
import {catchment} from './watershed.ts'

// Resistant ribs on the headlands. Cleavage follows a common bedding
// plane within each outcrop. The individual blocks lose different corners
// to the surf. The centre of each block remains inside the sampled slope.
export function headlands(pixel:Uint8Array){
  const {x:x0,z:z0,width:w,height:h,spacing}=catchment
  const value=(i:number)=>(pixel[i*4]*256+pixel[i*4+1])/128-40
  const bodies:T.BufferGeometry[]=[]
  for(let bank=0;bank<4;bank++){
    const island=bank>=2,sign=bank%2?1:-1
    const u=random(1719183+bank)
    const points:number[]=[],weather:number[]=[],triangles:number[]=[]
    const first=island?421:186,last=island?696:381
    for(let j=25;j<h-25;j++){
      const z=z0+(j+.5)*spacing
      const inland=z*sign
      if(island?inland<61||inland>414:inland<244||inland>311)continue
      for(let i=Math.ceil((first-x0)/spacing);i<w-23;i++){
        const x=x0+(i+.5)*spacing,k=j*w+i
        if(x>last)break
        const y=value(k)
        if(y< -2.37||y>83)continue
        const dx=value(k-1)-value(k+1),dz=value(k-w)-value(k+w)
        const grade=Math.hypot(dx,dz)/(2*spacing)
        if(grade<.79)continue
        const vein=noise(.018*x+.019*z,.017*z-.009*x,336)
        const shelf=noise(.063*x-.029*z,.078*z+.041*x,858)
        const tide=1-smooth(5,31,y)
        const wall=smooth(-.23,.69,.74*vein+.476*shelf+.314*tide)
        const chance=smooth(.79,1.71,grade)*(.064+wall*.761+.17*(1-smooth(242,312,inland)))
        if(u()>chance*(island?.465:1))continue
        const ux=dx/(grade*2*spacing),uz=dz/(grade*2*spacing)
        const tilt=vein*.44+.113*shelf
        const slope=clamp(.24*grade+.368*wall)
        const width=1.587+1.851*u()+2.136*wall
        const radius=width*(.466+.446*u())
        const size=(2.07+width*(.84+u()*2.413))*(.786+.993*slope)
        const segments=5+Math.floor(3*u()),origin=points.length/3
        const exposed=clamp(pixel[k*4+2]/255,.357,1)
        const bed=.217+.427*u()+.143*shelf
        const twist=u()*.92,along=.376*(u()-.5)
        const lean=Math.min(.59,1/grade)*(.521-.205*tide)
        const depth=radius*clamp(.372-.169*tide+.176*vein+.213*along,.193,.84)
        for(let l=0;l<segments;l++){
          const a=twist+TAU*(l+.31*(u()-.5))/segments
          const t=Math.sin(a)*width*(.68+.54*u()),f=Math.cos(a)*radius*(.691+.619*u())
          const baseX=x+ux*f-uz*t,baseZ=z+uz*f+ux*t
          const top=size*(.277+.184*u())+t*tilt-f*.432
          const flake=.268+.413*u()
          for(let m=0;m<4;m++){
            const lip=Math.max(size*.138,top)
            const dy=m===0?-.952*size:m===1?-.253*size:m===2?lip-(.123+.179*u())*size:lip
            const inset=m===3?1-flake:.377*(u()-.5)+(m===0?.63:.042*(2-m))
            const submerge=depth+Math.max(0,dy)*lean+(m===0?.41*radius:m===1?.013*radius:0)
            const east=baseX+Math.max(dy,0)*along-inset*(baseX-x)-ux*submerge
            const north=baseZ+Math.max(dy,0)*tilt-inset*(baseZ-z)-uz*submerge
            points.push(east,y+dy,north)
            const up=m===0?.283:m===1?.545:m===2?.867:1.02
            weather.push(Math.round(255*clamp(up*exposed)),Math.round(255*clamp(bed+.212*(u()-.5))))
          }
          const a0=origin+l*4,b0=origin+((l+1)%segments)*4
          for(let m=0;m<3;m++){
            const a=a0+m,b=b0+m
            triangles.push(a,a+1,b+1,a,b+1,b)
          }
          if(l>0&&l<segments-1)triangles.push(origin,a0,b0,origin+3,b0+3,a0+3)
        }
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geo.setAttribute('weathering',new T.Uint8BufferAttribute(weather,2,true))
    geo.setIndex(triangles)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    bodies.push(geo)
  }
  return bodies
}
