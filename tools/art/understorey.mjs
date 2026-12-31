import {clamp,hash,noise,smooth,TAU} from '../../src/math.ts'
import {panels,gutter} from '../../src/render/understorey-maps.ts'

// Solid stems and the little fungi at ground level share space with
// the reeds. Each panel wraps around an axis, with extended edges so
// bilinear sampling never sees the transparent neighbouring foliage.
export function understorey(ink){
  for(const [name,bounds] of Object.entries(panels)){
    const [x0,y0,x1,y1]=bounds
    const width=x1-x0,height=y1-y0
    const field=new Float32Array(width*height*5)
    let k=0
    for(let j=0;j<height;j++)for(let i=0;i<width;i++){
      const s=(i+.5-gutter)/(width-2*gutter)
      const u=s-Math.floor(s),v=clamp(1-(j+.5-gutter)/(height-2*gutter))
      const [r,g,b,h,rough]=sample(name,u,v)
      field[k++]=r
      field[k++]=g
      field[k++]=b
      field[k++]=h
      field[k++]=rough
    }
    const row=width*5
    k=0
    for(let j=0;j<height;j++)for(let i=0;i<width;i++){
      const dx=i>0&&i<width-1?field[k-2]-field[k+8]:0
      const dy=j>0&&j<height-1?field[k+3+row]-field[k+3-row]:0
      const scale=1/Math.hypot(dx,dy,2)
      ink(x0+i,y0+j,field[k],field[k+1],field[k+2],1,0,-1,
        dx*scale,dy*scale,clamp(field[k+4],0,255))
      k+=5
    }
  }
}

function sample(name,u,v){
  const turn=u*TAU
  // Blend the last part of each turn back into the first.
  function grain(x,y,seed=949){
    const t=smooth(.74,.999,u)
    return (1-t)*noise(u*x,v*y,seed)+t*noise((u-1)*x,v*y,seed)
  }
  const fibre=grain(84,19)
  const spot=grain(37,71,7812)
  const sand=grain(177,149,685)
  const fleck=grain(13,11,549)
  const cuticle=.071*fibre+.058*spot+.054*sand+.104*fleck
  switch(name){
    case 'culm':{
      const flute=Math.sin(turn*11+.26*fibre+.35*fleck)
      const row=v*11-.431+.031*Math.sin(turn*7)+.031*spot
      const ring=Math.abs(row-Math.round(row))
      const node=1-smooth(.026,.092,ring)
      const collar=1-smooth(.018,.056,Math.abs(ring-.071))
      const light=.97+.094*flute+.89*cuticle-.31*node+.29*collar
      const h=flute*.61+node*1.61+collar*.72+.59*fibre+.19*sand
      return [107*light+16*collar,138*light,69*light,h,155+23*fibre+24*node]
    }
    case 'cone':{
      const r=v*9,layer=Math.floor(r)
      const a=u*9+(layer%2)*.5
      const x=Math.abs(a-Math.floor(a)-.5),y=Math.abs(r-layer-.5)
      const scale=1-smooth(.301,.52,Math.hypot(x*.938,y*.93)+.041*spot)
      const lens=Math.max(0,1-2.67*(x*x+y*y))
      const light=.66+.473*scale+.159*hash(Math.floor(a)%9,layer)+cuticle
      return [143*light,111*light,51*light,1.187*scale+1.83*lens+.2*spot,198-32*scale+13*spot]
    }
    case 'stem':{
      const strands=Math.sin(turn*31+.41*fleck+.22*fibre)
      const light=.792+.24*v+.089*strands+cuticle
      return [167*light,145*light,111*light,.31*strands+.43*fibre+.13*sand,194+16*spot]
    }
    case 'gills':{
      const rays=Math.sin(turn*52+fleck*.49)
      const groove=.5+rays*.5
      const light=.726+.357*groove+cuticle
      return [182*light,141*light,103*light,.917*groove+.17*fibre,181+18*spot]
    }
    case 'cap':{
      const rim=1-smooth(.022,.174,v+.026*spot+.037*fleck)
      const rolls=grain(79,6,756)*(.84-.73*v)
      const pores=1-smooth(-.863,-.591,.639*spot+.361*sand)
      const spots=smooth(.56,.82,.81*fleck+.24*spot+.093*fibre)
      const light=1.052-.297*smooth(.0,.924,v)+.28*rim+.181*rolls+
        .32*(spots-pores)+cuticle*1.427
      const h=.468*rolls+.347*fleck+.473*spots-.416*pores+.21*fibre-.39*rim+.081*sand
      return [169*light,99*light+26*rim+13*spots,55*light+21*rim,h,103+33*fleck+27*spot+53*rim]
    }
  }
}
